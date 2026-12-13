// Resolve a kit reel spec against the saved narration timeline: cues → frames, plus validation the director can repair from.
import { reelBeat, reelSpec, type ReelBeat, type ReelSpec, type SceneSpec } from './reel-spec.js';
import { titleMetrics } from './title-metrics.js';

/** words = what captions show (the script as written); altWords = the same words as spoken, when they line up 1:1. */
export interface NarrationSegment { start: number; duration: number; words: string[]; wordFrames: number[]; altWords?: string[] }
export interface ResolvedShot { from: number; duration: number; scenes: [number, number]; scene: SceneSpec & Record<string, any> }
export interface ResolvedReel {
  header: ReelSpec['header'];
  assets: ReelSpec['assets'];
  chapters?: { labels: string[]; until?: number; marks: Array<{ index: number; at: number }> };
  shots: ResolvedShot[];
  total: number;
  /** Non-blocking notes for the director (long headings that had to shrink or wrap). */
  warnings: string[];
}

const timeKeys = new Set(['at', 'until', 'doneAt', 'highlightAt', 'zoomAt', 'shake', 'lockAt', 'strikeAt', 'endAt', 'lineAt',
  'followAt', 'holdUntil', 'rainAt']);
const normalize = (word: string) => word.toLowerCase().replace(/[.,!?;:"'()।॥]/gu, '');

export class KitCueError extends Error {
  constructor(readonly issues: string[]) { super(`Reel spec has ${issues.length} problem(s):\n- ${issues.join('\n- ')}`); }
}

/** Absolute frame for a cue string. */
export function cueFrame(value: string, segments: NarrationSegment[]): number {
  const match = /^(\d+)(?::(.+?)(?:#(\d+))?|@(\d+))([+-]\d+)?$/u.exec(value.trim());
  if (!match) throw new Error(`"${value}" is not a cue.`);
  const [, sceneText, phrase, occurrenceText, wordText, offsetText] = match;
  const scene = Number(sceneText);
  const segment = segments[scene];
  if (!segment) throw new Error(`"${value}": scene ${scene} does not exist (0–${segments.length - 1}).`);
  let word: number;
  if (wordText !== undefined) {
    word = Number(wordText);
    if (word >= segment.words.length) throw new Error(`"${value}": scene ${scene} has only ${segment.words.length} words.`);
  } else {
    const wanted = phrase.split(/\s+/u).map(normalize).filter(Boolean);
    const search = (list: string[]) => {
      const words = list.map(normalize);
      const found: number[] = [];
      for (let i = 0; i + wanted.length <= words.length; i++) {
        if (wanted.every((w, k) => words[i + k] === w)) found.push(i);
      }
      return found;
    };
    // A phrase may be copied from the written script or from the spoken form (e.g. ऑफलाइन vs offline).
    let hits = search(segment.words);
    if (!hits.length && segment.altWords) hits = search(segment.altWords);
    const occurrence = Number(occurrenceText ?? 1);
    if (!hits[occurrence - 1]) {
      throw new Error(`"${value}": phrase not found in scene ${scene}. Words are: ${segment.words.map((w, i) => `${i}:${w}`).join(' ')}`);
    }
    word = hits[occurrence - 1];
  }
  return segment.start + segment.wordFrames[word] + Number(offsetText ?? 0);
}

function resolveTimes(value: unknown, base: number, segments: NarrationSegment[], issues: string[], where: string, limit = Infinity): unknown {
  if (Array.isArray(value)) return value.map((item, i) => resolveTimes(item, base, segments, issues, `${where}[${i}]`, limit));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (timeKeys.has(key) && typeof item === 'string') {
      try {
        let local = cueFrame(item, segments) - base;
        // Small overshoots (an offset past the last word, a word just before a cut) are clamped, not rejected.
        if (local < 0 && local >= -30) local = 0;
        if (local >= limit && local < limit + 60 && key !== 'until' && key !== 'holdUntil') local = Math.max(0, limit - 2);
        if (key !== 'until' && key !== 'holdUntil' && (local < 0 || local >= limit)) {
          issues.push(`${where}.${key}: cue "${item}" falls outside this shot (it must be a word inside the shot's own narration scenes, after the shot starts).`);
        }
        return [key, local];
      } catch (error) {
        issues.push(`${where}.${key}: ${(error as Error).message}`);
        return [key, 0];
      }
    }
    return [key, resolveTimes(item, base, segments, issues, `${where}.${key}`, limit)];
  }));
}

function checkReferences(scene: SceneSpec, where: string, issues: string[], assets: Set<string>) {
  if (scene.kind === 'story') {
    if (!assets.has(scene.image)) issues.push(`${where}.image: unknown asset "${scene.image}".`);
    scene.poses?.forEach((pose, i) => { if (!assets.has(pose.image)) issues.push(`${where}.poses[${i}].image: unknown asset "${pose.image}".`); });
  }
  if (scene.kind === 'chart') {
    scene.series.forEach((series, i) => {
      if (series.values.length !== scene.labels.length) issues.push(`${where}.series[${i}].values: ${series.values.length} values but ${scene.labels.length} labels; give one value per label.`);
    });
    scene.marks?.forEach((mark, i) => {
      if (mark.index >= scene.labels.length) issues.push(`${where}.marks[${i}].index: ${mark.index} is past the last label (${scene.labels.length - 1}).`);
      if ((mark.series ?? 0) >= scene.series.length) issues.push(`${where}.marks[${i}].series: there is no series ${mark.series}.`);
    });
  }
  if (scene.kind !== 'flow') return;
  scene.nodes.forEach((node, i) => {
    if (node.look && node.kind !== 'store') issues.push(`${where}.nodes[${i}].look: only "store" nodes have a look; remove it or make the node kind "store".`);
  });
  const ids = new Set(scene.nodes.map(node => node.id));
  const cells = new Set<string>();
  for (const node of scene.nodes) {
    const cell = `${node.col},${node.row}`;
    if (cells.has(cell)) issues.push(`${where}: two nodes share col ${node.col}, row ${node.row}.`);
    cells.add(cell);
    if (scene.lists?.length && node.col === 1) issues.push(`${where}: node "${node.id}" is in col 1, but lists use the right column.`);
  }
  const need = (id: string, field: string) => { if (!ids.has(id)) issues.push(`${where}.${field}: unknown node "${id}".`); };
  scene.links.forEach((link, i) => { need(link.from, `links[${i}].from`); need(link.to, `links[${i}].to`); });
  scene.events.forEach((event, i) => {
    if ('node' in event) need(event.node, `events[${i}].node`);
    if (event.type === 'packet' || event.type === 'break') {
      need(event.from, `events[${i}].from`); need(event.to, `events[${i}].to`);
      if (!scene.links.some(l => (l.from === event.from && l.to === event.to) || (l.from === event.to && l.to === event.from))) {
        issues.push(`events[${i}] in ${where}: no link between "${event.from}" and "${event.to}".`);
      }
    }
  });
}

/** Fix cosmetic slips (long header text, asset ids with underscores/capitals) instead of failing the whole plan. */
export function normalizeSpec(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input;
  const spec = structuredClone(input) as any;
  const cut = (value: unknown, max: number) => {
    const text = String(value ?? '').trim();
    if (text.length <= max) return text;
    const head = text.slice(0, max);
    return head.lastIndexOf(' ') > max * 0.5 ? head.slice(0, head.lastIndexOf(' ')) : head;
  };
  if (spec.header && typeof spec.header === 'object') {
    for (const [key, max] of [['series', 24], ['topic', 20], ['brand', 24]] as const) if (spec.header[key]) spec.header[key] = cut(spec.header[key], max);
  }
  const renamed = new Map<string, string>();
  for (const asset of Array.isArray(spec.assets) ? spec.assets : []) {
    if (typeof asset?.id !== 'string') continue;
    const id = asset.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'story';
    if (id !== asset.id) { renamed.set(asset.id, id); asset.id = id; }
  }
  // Story chips show one at a time, so extra ones are only trimmed, never an error.
  for (const beat of Array.isArray(spec.beats) ? spec.beats : []) {
    for (const shot of Array.isArray(beat?.shots) ? beat.shots : []) {
      if (Array.isArray(shot?.scene?.focusChip) && shot.scene.focusChip.length > 8) shot.scene.focusChip = shot.scene.focusChip.slice(0, 8);
    }
  }
  if (renamed.size) {
    for (const beat of Array.isArray(spec.beats) ? spec.beats : []) {
      for (const shot of Array.isArray(beat?.shots) ? beat.shots : []) {
        if (shot?.scene?.kind === 'story' && renamed.has(shot.scene.image)) shot.scene.image = renamed.get(shot.scene.image);
      }
    }
  }
  return spec;
}

export function resolveReel(rawInput: unknown, segments: NarrationSegment[]): ResolvedReel {
  const input = normalizeSpec(rawInput);
  const parsed = reelSpec.safeParse(input);
  if (!parsed.success) {
    throw new KitCueError(parsed.error.issues.map(issue => `${issue.path.join('.') || 'spec'}: ${issue.message}`));
  }
  const spec = parsed.data;
  const issues: string[] = [];
  JSON.stringify(spec.beats, function (key, value) {
    if (typeof value === 'string' && /≤|<max|max \d+ chars?|<[a-z ]+>/i.test(value)) issues.push(`Placeholder text "${value}" in "${key}": replace it with real content from the script.`);
    return value;
  });
  let expected = 0;
  spec.beats.forEach((beat, i) => {
    const [first, last] = beat.scenes;
    if (first !== expected) issues.push(`beats[${i}] starts at scene ${first}; scene ${expected} must come next (cover every scene once, in order).`);
    if (last < first) issues.push(`beats[${i}]: last scene is before first scene.`);
    if (last >= segments.length) issues.push(`beats[${i}]: scene ${last} does not exist.`);
    expected = last + 1;
  });
  if (expected !== segments.length) issues.push(`Beats end at scene ${expected - 1}; the narration has scenes up to ${segments.length - 1}.`);
  const assetIds = new Set(spec.assets.map(asset => asset.id));
  spec.assets.forEach((asset, i) => {
    if (!asset.reference) return;
    if (asset.reference === asset.id) issues.push(`assets[${i}].reference: an image cannot be drawn from itself.`);
    else if (!assetIds.has(asset.reference)) issues.push(`assets[${i}].reference: unknown asset "${asset.reference}".`);
    else if (asset.role === 'character' && spec.assets.find(other => other.id === asset.reference)?.role !== 'character') {
      issues.push(`assets[${i}].reference: a character sheet can only be drawn from another character sheet.`);
    }
  });
  spec.beats.forEach((beat, i) => beat.shots.forEach((shot, k) => {
    checkReferences(shot.scene, `beats[${i}].shots[${k}].scene`, issues, assetIds);
    if (k === 0 && shot.at) issues.push(`beats[${i}].shots[0]: the first shot starts with the beat; remove "at".`);
    if (k > 0 && !shot.at) issues.push(`beats[${i}].shots[${k}]: a later shot needs "at" (the cue where it cuts in).`);
  }));

  const shots = spec.beats.flatMap((beat, i): ResolvedShot[] => {
    const beatFrom = segments[beat.scenes[0]].start;
    const lastSegment = segments[beat.scenes[1]];
    const beatEnd = lastSegment.start + lastSegment.duration;
    const starts = beat.shots.map((shot, k) => {
      if (!shot.at) return beatFrom;
      try { return cueFrame(shot.at, segments); } catch (error) { issues.push(`beats[${i}].shots[${k}].at: ${(error as Error).message}`); return beatFrom; }
    });
    starts.forEach((start, k) => {
      if (k && (start <= starts[k - 1] || start >= beatEnd)) issues.push(`beats[${i}].shots[${k}].at must fall inside the beat, after the previous shot.`);
    });
    return beat.shots.map((shot, k) => {
      const from = starts[k];
      const duration = (starts[k + 1] ?? beatEnd) - from;
      const scene = resolveTimes(shot.scene, from, segments, issues, `beats[${i}].shots[${k}].scene`, duration) as ResolvedShot['scene'];
      return { from, duration, scenes: beat.scenes, scene };
    });
  });
  const chapters = spec.chapters && {
    labels: spec.chapters.labels,
    until: spec.chapters.until ? (resolveTimes({ at: spec.chapters.until }, 0, segments, issues, 'chapters.until') as { at: number }).at : undefined,
    marks: spec.chapters.marks.map((mark, i) => ({ index: mark.index,
      at: (resolveTimes({ at: mark.at }, 0, segments, issues, `chapters.marks[${i}]`) as { at: number }).at })),
  };
  if (issues.length) throw new KitCueError(issues);
  placeBridge(shots);
  addCameraCuts(shots);
  const last = segments[segments.length - 1];
  const warnings: string[] = [];
  shots.forEach((shot, index) => {
    const scene = shot.scene as any;
    const titles: Array<{ text: string; kicker?: string }> = [scene.title, ...(scene.titles ?? []), scene.takeaways?.title]
      .filter(title => title && typeof title.text === 'string');
    for (const title of titles) {
      const { lines, fontSize } = titleMetrics(title.text, title.kicker);
      if (lines > 1 || fontSize < 50) warnings.push(`Shot ${index + 1} (${scene.kind}): heading "${title.text}" is long (${lines > 1 ? 'wraps to 2 lines' : 'shrunk to fit'}). Under ~26 characters reads best.`);
    }
  });
  return { header: spec.header, assets: spec.assets, chapters, shots, total: last.start + last.duration, warnings };
}

/** Narration segments from a saved pipeline session (spoken words + word frames). */
export function segmentsFromSession(session: {
  timeline: { segments: Array<{ startFrame: number; durationInFrames: number; wordFrames?: number[] }> };
  audioResult?: { clips?: Array<{ spokenText?: string }> };
  storyboard: { scenes: Array<{ narration: string; caption?: string }> };
}): NarrationSegment[] {
  return session.timeline.segments.map((segment, index) => {
    const wordFrames = segment.wordFrames ?? [];
    const split = (text?: string) => (text ?? '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/u).filter(Boolean);
    // The word timings were aligned to either the spoken text or the storyboard narration; use whichever matches.
    // Prefer the script as written for captions (keeps "FASTag" even when the voice was told to say "फास्टैग").
    const candidates = [split(session.storyboard.scenes[index]?.narration), split(session.audioResult?.clips?.[index]?.spokenText)]
      .filter(candidate => candidate.length && candidate.length === wordFrames.length);
    const [timed, spoken] = candidates;
    if (!timed) throw new Error(`Scene ${index}: the saved word timings do not match the narration. Regenerate the voiceover.`);
    // The scene's Roman caption, word for word with the narration, is what people read; the Devanagari stays for matching cues.
    const caption = split(session.storyboard.scenes[index]?.caption);
    if (caption.length === wordFrames.length) return { start: segment.startFrame, duration: segment.durationInFrames, words: caption, wordFrames, altWords: timed };
    return { start: segment.startFrame, duration: segment.durationInFrames, words: timed, wordFrames, altWords: spoken };
  });
}

/** Validate one beat on its own (used by the automatic director to repair beat by beat). */
export function validateBeat(input: unknown, assetIds: string[], segments: NarrationSegment[], expected: [number, number]): { beat?: ReelBeat; issues: string[] } {
  const parsed = reelBeat.safeParse(input);
  if (!parsed.success) return { issues: parsed.error.issues.map(issue => `${issue.path.join('.') || 'beat'}: ${issue.message}`) };
  const beat = parsed.data;
  const issues: string[] = [];
  if (beat.scenes[0] !== expected[0] || beat.scenes[1] !== expected[1]) issues.push(`scenes must be [${expected[0]}, ${expected[1]}].`);
  const fake = { version: 'kit/1', header: { series: 'x', topic: 'x', brand: 'x' }, assets: assetIds.map(id => ({ id })), beats: [beat] };
  try {
    resolveReel({ ...fake, beats: [...Array.from({ length: expected[0] }, (_, i) => ({ scenes: [i, i], shots: [{ scene: { kind: 'cta', line: 'x', followAt: `${i}@0` } }] })), beat,
      ...Array.from({ length: segments.length - expected[1] - 1 }, (_, k) => { const i = expected[1] + 1 + k; return { scenes: [i, i], shots: [{ scene: { kind: 'cta', line: 'x', followAt: `${i}@0` } }] }; })] },
    segments.map((segment, index) => index >= expected[0] && index <= expected[1] ? segment : { ...segment, words: ['x'], wordFrames: [0] }));
  } catch (error) {
    if (error instanceof KitCueError) issues.push(...error.issues.map(issue => issue.replace(/^beats\[\d+\]/, 'beat')));
    else issues.push((error as Error).message);
  }
  return { beat, issues };
}

/** Frames the bridge object stays up before the cut: long enough to read, short enough not to stall the reel. */
export const bridgeHold = { min: 75, max: 240 } as const;

/**
 * The bridge only works on the story shot that hands over to the explanation. Wherever the director put it, it moves to
 * that shot, rises between 2.5 and 8 seconds before the cut, and its result appears once the object is up.
 * Times are local frames of the shot (already resolved).
 */
export function placeBridge(shots: ResolvedShot[]) {
  const scenes = shots.map(shot => shot.scene as any);
  const source = scenes.findIndex(scene => scene.kind === 'story' && scene.bridge);
  if (source < 0) return;
  const bridge = scenes[source].bridge;
  for (const scene of scenes) if (scene.kind === 'story') delete scene.bridge;
  const handover = shots.findIndex((shot, i) => shot.scene.kind === 'story' && shots[i + 1] && !['story', 'cta'].includes(shots[i + 1].scene.kind));
  if (handover < 0) return;
  const { duration } = shots[handover];
  if (duration < bridgeHold.min + 10) return;
  // A bridge that came from another shot carries that shot's times: it rises a comfortable 3.5 s before the cut.
  if (source !== handover) {
    bridge.at = duration - 105;
    if (bridge.done) bridge.done.at = bridge.at + 40;
  }
  bridge.at = Math.min(duration - bridgeHold.min, Math.max(duration - bridgeHold.max, 0, bridge.at));
  if (bridge.done) bridge.done.at = Math.min(duration - 28, Math.max(bridge.at + 18, bridge.done.at));
  // A zero amount ("₹0") is a slot the script had no value for; the screen reads better without it.
  if (bridge.value && /^[₹$]?\s*0+([.,]0+)?$/.test(String(bridge.value).trim())) delete bridge.value;
  scenes[handover].bridge = bridge;
}

/** Longest a story framing stays on screen before the camera cuts to a new framing of the same picture (4 s). */
export const longestFraming = 120;
const nextFrame = { wide: 'medium', medium: 'close', close: 'medium' } as const;

/**
 * Story shots never sit on one framing for long: a span over 4 s is split with a clean camera cut on the same picture
 * (wide → medium → close). Free, and it keeps the hook moving whatever the director planned. The payoff stays calm.
 */
export function addCameraCuts(shots: ResolvedShot[]) {
  for (const shot of shots) {
    const scene = shot.scene as any;
    if (scene.kind !== 'story' || scene.takeaways) continue;
    const end = scene.bridge ? scene.bridge.at : shot.duration;
    const poses: any[] = [{ image: scene.image, at: 0, frame: scene.frame ?? 'wide', focus: scene.focus }, ...(scene.poses ?? []).map((pose: any) => ({ frame: 'wide', ...pose }))]
      .sort((a, b) => a.at - b.at);
    const added: any[] = [];
    poses.forEach((pose, i) => {
      const until = Math.min(end, poses[i + 1]?.at ?? end);
      const pieces = Math.ceil((until - pose.at) / longestFraming);
      let frame = pose.frame as keyof typeof nextFrame;
      for (let k = 1; k < pieces; k++) {
        frame = nextFrame[frame];
        added.push({ image: pose.image, at: Math.round(pose.at + (until - pose.at) * k / pieces), frame, focus: pose.focus ?? scene.focus,
          move: k % 2 ? 'pan-left' : 'push' });
      }
    });
    if (added.length) scene.poses = [...(scene.poses ?? []), ...added].sort((a, b) => a.at - b.at);
  }
}
