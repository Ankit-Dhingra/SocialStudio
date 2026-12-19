// Visual director for the scene kit: copy-paste prompts (manual / ChatGPT) and the automatic director (OpenAI, with Groq fallback).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { OpenAIProvider, OpenAIRateLimitError, OpenAIRequestError, type OpenAIReasoningEffort } from '../ai-script/openai-provider.js';
import { GroqProvider, GroqRateLimitError } from '../ai-script/groq-provider.js';
import { stripNulls, type JsonSchemaSpec } from '../ai-script/schemas.js';
import { beatSchemaFor, outlineSchema } from './schemas.js';
import type { ScriptSession } from '../ai-script/master-script-service.js';
import { fullGuide, guideCues, guideImages, guideImagesTwo, guideIntroFor, guideOutput, guideStructure, guideVocabulary, kindGuides } from './guide.js';
import { genreGuide, genreOf } from './genres.js';
import { qualityExampleFor } from './quality-examples.js';
import { brandName } from '../ai-script/script-prompts.js';
import { segmentsFromSession, validateBeat, type NarrationSegment } from './resolve.js';
import { nodeKinds, reelBeat, reelSpec, storeLooks, type ReelBeat, type ReelSpec } from './reel-spec.js';
import { manualImagePrompt } from './style.js';
import { iconSet, isKnownIcon, listedIcon } from './icons.js';
import { toHinglish } from '../video/hinglish-text.js';

// Names models often invent, mapped to real Lucide icons.
/** Smallest item counts that still tell a story; applied to new plans only, so reels saved earlier keep rendering. */
const minimumItems: Partial<Record<string, { field: string; min: number; hint: string }>> = {
  timeline: { field: 'items', min: 3, hint: 'a timeline needs at least 3 dated points; add one from the narration or use another scene kind' },
  flow: { field: 'nodes', min: 2, hint: 'a flow needs at least 2 nodes and a link between them' },
  list: { field: 'items', min: 2, hint: 'a list shot needs at least 2 items — do not split a short list into 1-item shots' },
  cards: { field: 'items', min: 2, hint: 'a cards shot needs at least 2 cards — keep them in one shot' },
  calc: { field: 'steps', min: 2, hint: 'a calc shot needs at least 2 steps' },
};
const genericHeadingPattern = /^(possible\s+(design|system|flow|approach|solution)|example\s+design|the\s+system|overview)$/i;
const lazyRecordValues = new Set(['count', 'check', 'value', 'status', 'data', 'info', 'item', 'detail', 'available', 'yes', 'no']);
const normText = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
const trimTrailingPunct = (obj: any, key: string) => {
  if (typeof obj?.[key] === 'string') {
    const cleaned = obj[key].trim().replace(/[;,]+$/g, '').trim();
    if (cleaned && cleaned !== obj[key]) obj[key] = cleaned;
  }
};

/** Strips stray trailing semicolons/commas from display text so titles and verdicts look crisp. */
export function cleanDisplayPunctuation(raw: any) {
  for (const shot of raw?.shots ?? []) {
    const scene = shot?.scene;
    if (!scene) continue;
    trimTrailingPunct(scene.title, 'text');
    trimTrailingPunct(scene.verdict, 'text');
    trimTrailingPunct(scene.note, 'text');
    for (const t of scene.titles ?? []) trimTrailingPunct(t, 'text');
  }
  return raw;
}

const cueKeyNames = new Set(['at', 'until', 'doneAt', 'highlightAt', 'zoomAt', 'shake', 'lockAt', 'strikeAt', 'endAt', 'lineAt', 'followAt', 'rainAt']);
function countTimedCues(value: unknown): number {
  let count = 0;
  JSON.stringify(value, (key, item) => {
    if (cueKeyNames.has(key) && typeof item === 'string' && item.trim()) count += 1;
    return item;
  });
  return count;
}
function beatShotSeconds(beat: ReelBeat, segments: NarrationSegment[] | undefined): number[] {
  if (!segments?.length) return beat.shots.map(() => 0);
  const [first, last] = beat.scenes;
  const startSeg = segments[first];
  const endSeg = segments[last];
  if (!startSeg || !endSeg) return beat.shots.map(() => 0);
  const beatStart = startSeg.start;
  const beatEnd = endSeg.start + endSeg.duration;
  const frameFor = (cueText: string | undefined, fallback: number) => {
    if (!cueText) return fallback;
    const m = /^(\d+)@(\d+)/.exec(cueText.trim());
    if (!m) return fallback;
    const seg = segments[Number(m[1])];
    const wf = seg?.wordFrames[Number(m[2])];
    return wf !== undefined ? seg.start + wf : fallback;
  };
  const starts = beat.shots.map((shot, i) => i === 0 ? beatStart : frameFor(shot.at, Math.round(beatStart + ((beatEnd - beatStart) * i) / beat.shots.length)));
  return starts.map((s, i) => Math.max(0, ((i + 1 < starts.length ? starts[i + 1] : beatEnd) - s) / 30));
}

/** Rules a plan must meet beyond the format: problems the viewer would see. Each issue goes back to the model to fix. */
export function qualityIssues(beat: ReelBeat, segments?: NarrationSegment[]): string[] {
  const issues: string[] = [];
  const durations = beatShotSeconds(beat, segments);
  beat.shots.forEach((shot, i) => {
    const scene = shot.scene as any;
    const rule = minimumItems[scene.kind];
    if (rule && (scene[rule.field]?.length ?? 0) < rule.min) issues.push(`shots.${i}.scene.${rule.field}: ${rule.hint}.`);

    const titles = [...(scene.title?.text ? [scene.title.text] : []), ...((scene.titles ?? []).map((t: any) => t?.text).filter(Boolean))];
    for (const text of titles) {
      if (genericHeadingPattern.test(String(text).trim())) {
        issues.push(`shots.${i}.scene.title: "${text}" is too generic — write what THIS specific step does (never repeat "Possible design").`);
      }
    }

    if (scene.kind === 'compare') {
      for (const side of ['left', 'right'] as const) {
        const label = normText(scene[side]?.label);
        const value = normText(scene[side]?.value);
        if (value && label && (label === value || (value.length >= 4 && label.includes(value)))) {
          issues.push(`shots.${i}.scene.${side}.value: "${scene[side].value}" just repeats the label "${scene[side].label}" — write a concrete state, difference, or number from the narration.`);
        }
      }
    }

    if (scene.kind === 'record') {
      for (const [j, field] of (scene.fields ?? []).entries()) {
        const val = normText(field?.value);
        if (lazyRecordValues.has(val)) {
          issues.push(`shots.${i}.scene.fields[${j}].value: "${field.value}" is a vague placeholder — write a concrete short value, condition, or state from the narration.`);
        }
      }
    }

    const durSec = durations[i] ?? 0;
    if (segments && scene.kind !== 'story' && scene.kind !== 'cta' && durSec > 9) {
      const cues = countTimedCues(scene);
      if (durSec / Math.max(1, cues) > 4) {
        issues.push(`shots.${i} (${scene.kind}): stays on screen for ${durSec.toFixed(1)}s with only ${cues} timed teaching cue(s) — either split this beat into 2–3 focused shots (with "at": "S@N") or add meaningful word-timed steps/states/packets/highlights/title swaps grounded in the narration (never filler motion).`);
      }
    }
  });
  return issues;
}

/** A shot written flat ({ kind, title, … } with no "scene"): move its fields into the scene it was meant to be. */
export function wrapFlatShots(beat: any): any {
  if (!Array.isArray(beat?.shots)) return beat;
  beat.shots = beat.shots.map((shot: any) => {
    if (!shot || typeof shot !== 'object' || shot.scene !== undefined || typeof shot.kind !== 'string') return shot;
    const { at, ...scene } = shot;
    return at === undefined ? { scene } : { at, scene };
  });
  return beat;
}

/**
 * Keeps icons to the fixed list. A name off the list is matched against the list itself (spacing, case, aliases); when
 * nothing on the list matches, the icon is left out and the box shows its usual symbol. Emoji (phone steps) stay as written.
 */
export function fixIcons(value: any): any {
  if (Array.isArray(value)) return value.map(fixIcons);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
    if (key !== 'icon' || typeof item !== 'string') return [[key, fixIcons(item)]];
    // Accept any valid Lucide icon name (1,500+ icons) in kebab-case, or emoji; normalize aliases/casing via listedIcon.
    if (isKnownIcon(item) || !/^[\x20-\x7e]+$/.test(item)) return [[key, item.trim().toLowerCase().replace(/\s+/g, '-')]];
    const kebab = item.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (kebab && isKnownIcon(kebab)) return [[key, kebab]];
    const listed = listedIcon(item);
    return listed ? [[key, listed]] : [];
  }));
}

const echoWords = new Set<string>([...storeLooks, ...nodeKinds, 'icon', 'box', 'node', 'shape', 'logo']);
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/**
 * Drops a small line under a label (sub, or a card's note) that only repeats something already on screen: the label
 * itself, its icon or shape, the box kind, or any icon name ("Server", "database", "cylinder"). Those read as filler.
 */
export function dropEchoLabels(value: any): any {
  if (Array.isArray(value)) return value.map(dropEchoLabels);
  if (!value || typeof value !== 'object') return value;
  const out: any = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, dropEchoLabels(item)]));
  for (const [main, small] of [['label', 'sub'], ['title', 'note'], ['text', 'sub']] as const) {
    if (typeof out[main] !== 'string' || typeof out[small] !== 'string') continue;
    const text = plain(out[small]);
    const echoes = [plain(out[main]), out.icon, out.look, out.kind].filter(Boolean).map(word => plain(String(word)));
    if (!text || echoes.includes(text) || echoWords.has(text) || isKnownIcon(text.replace(/ /g, '-'))) delete out[small];
  }
  // Only store nodes have a look: a store look with no kind means a store; on any other kind the look is dropped.
  if (typeof out.label === 'string' && out.look !== undefined && out.kind !== 'store') {
    if (out.kind === undefined && (storeLooks as readonly string[]).includes(out.look)) out.kind = 'store';
    else if (out.kind === undefined || (nodeKinds as readonly string[]).includes(out.kind)) delete out.look;
  }
  return out;
}

/** Cues like "12@38" on a 38-word scene point one word past the end: move them to the last word. */
export function clampCues(value: any, segments: NarrationSegment[]): any {
  if (Array.isArray(value)) return value.map(item => clampCues(item, segments));
  if (typeof value === 'string') {
    const match = /^(\d+)@(\d+)([+-]\d+)?$/.exec(value.trim());
    const words = match ? segments[Number(match[1])]?.words.length : undefined;
    return match && words && Number(match[2]) >= words ? `${match[1]}@${words - 1}${match[3] ?? ''}` : value;
  }
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clampCues(item, segments)]));
}

/** A beat with several shots needs a cut word for each later shot; missing ones are spread evenly over the beat's words. */
export function fillShotCuts(beat: any, segments: NarrationSegment[]) {
  if (!Array.isArray(beat?.shots) || beat.shots.length < 2 || !Array.isArray(beat.scenes)) return beat;
  const words = segments.slice(beat.scenes[0], beat.scenes[1] + 1).flatMap((segment, k) => segment.words.map((_, i) => `${beat.scenes[0] + k}@${i}`));
  beat.shots.forEach((shot: any, i: number) => {
    if (i > 0 && !shot.at && words.length) shot.at = words[Math.min(words.length - 1, Math.floor(words.length * i / beat.shots.length))];
  });
  return beat;
}

/** Devanagari in on-screen text becomes everyday Hinglish ("दूध vs शहद" → "doodh vs shahad"); ids and cues have none. */
export function romanizeScreenText<T>(value: T): T {
  if (typeof value === 'string') return (/\p{Script=Devanagari}/u.test(value) ? toHinglish(value) : value) as T;
  if (Array.isArray(value)) return value.map(romanizeScreenText) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, romanizeScreenText(item)])) as T;
}

/**
 * A heading written in Devanagari that is a single word comes out as one sound-spelled word ("नीली" → "nili"), which reads
 * as nonsense on screen. Those go back to the model to rewrite as a short Roman Hinglish phrase.
 */
export function devanagariHeadingIssues(raw: any): string[] {
  const issues: string[] = [];
  const visit = (value: any, path: string) => {
    if (Array.isArray(value)) return value.forEach((item, i) => visit(item, `${path}.${i}`));
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      const heading = (key === 'title' || key === 'titles') ? item : undefined;
      for (const title of Array.isArray(heading) ? heading : heading ? [heading] : []) {
        const text = typeof title === 'string' ? title : (title as any)?.text;
        if (typeof text === 'string' && /\p{Script=Devanagari}/u.test(text) && text.trim().split(/\s+/).length < 2) {
          issues.push(`${path}.${key}: heading "${text}" must be a short Roman Hinglish phrase of 2–6 words, not one Devanagari word.`);
        }
      }
      visit(item, `${path}.${key}`);
    }
  };
  visit(raw, 'beat');
  return issues;
}

/** Story images the plan made but no scene shows become extra poses of the hook, cut at even points of its narration. */
export function useSparePoses(spec: ReelSpec, segments: NarrationSegment[]) {
  const shown = new Set<string>();
  const scenes = spec.beats.flatMap(beat => beat.shots.map(shot => shot.scene));
  for (const scene of scenes) if (scene.kind === 'story') { shown.add(scene.image); scene.poses?.forEach(pose => shown.add(pose.image)); }
  const hookBeat = spec.beats[0];
  const hook = hookBeat?.shots[0]?.scene;
  const sheet = hook?.kind === 'story' ? spec.assets.find(asset => asset.id === hook.image)?.reference : undefined;
  // Only story images of the same people (same character sheet) can become poses; a stray "cta-logo" asset cannot.
  const spare = spec.assets.filter(asset => asset.role !== 'character' && !shown.has(asset.id) && asset.reference === sheet).map(asset => asset.id);
  if (!spare.length || hook?.kind !== 'story' || (hook.poses?.length ?? 0) >= 2) return spec;
  const scene = hookBeat.scenes[0];
  const count = segments[scene]?.words.length ?? 0;
  const add = spare.slice(0, 2 - (hook.poses?.length ?? 0));
  const moves = ['pan-left', 'push'] as const;
  hook.poses = [...(hook.poses ?? []), ...add.map((image, i) => ({ image, at: `${scene}@${Math.max(1, Math.floor(count * (i + 1) / (add.length + 1)))}`, move: moves[i % 2] }))];
  return spec;
}

const exampleFile = new URL('./examples/whatsapp-offline.reel.json', import.meta.url);
export function exampleSpec(): string {
  const example = JSON.parse(fs.readFileSync(exampleFile, 'utf8'));
  for (const asset of example.assets) delete asset.file;
  return JSON.stringify(example, null, 1);
}

/** The job: everything about this reel the director needs, with numbered spoken words for cues. */
// Fixed headings the custom-script parser gives every scene (custom-script-parser.ts). They say nothing about this reel,
// and in other genres they push the model into tech words ("NAIVE vs BOTTLENECK" in a honey reel), so they are not passed on.
const templateHeadings = new Set(['RACE CONDITION DETECTED', 'NAIVE VS BOTTLENECK', 'ENGINEERED ARCHITECTURE', 'CORE IMPLEMENTATION',
  'PHASED STATE TIMELINE', 'DISTRIBUTED ARCHITECTURE', 'CORE ARCHITECTURAL TAKEAWAY', 'INTERVIEW CHEAT-SHEET']);

export function directorJob(session: ScriptSession, segments = segmentsFromSession(session as any)) {
  const scenes = session.storyboard.scenes.map((scene, index) => {
    const segment = segments[index];
    const idea = scene.onScreenText && !templateHeadings.has(scene.onScreenText.trim().toUpperCase()) ? ` · on-screen idea: ${scene.onScreenText}` : '';
    return [
      `SCENE ${index} · ${(segment.duration / 30).toFixed(1)}s${idea}`,
      `words: ${segment.words.map((word, i) => `${i}:${word}`).join(' ')}`,
    ].join('\n');
  });
  return [
    `GENRE: ${genreOf(session.genre).label}`,
    ...(session.language === 'english' ? ['LANGUAGE: English. This reel is narrated in English: write every heading, label, chip and line on screen in plain, short English (no Hinglish, no Devanagari). Where the guide says "Roman Hinglish", use English instead.'] : []),
    `TITLE: ${session.storyboard.title || session.topic}`,
    `TOPIC: ${session.topic}${session.angle ? `\nANGLE: ${session.angle}` : ''}`,
    `NARRATION SCENES (${segments.length}, indexes 0–${segments.length - 1}). Cue = "scene@wordIndex".`,
    ...scenes,
  ].join('\n\n');
}

const task = 'Write the complete reel spec for this narration, following the Visual Director guide. Return only the JSON in one ```json code block.';

export function manualDirectorPrompt(session: ScriptSession, options: { withGuide: boolean }) {
  const parts = options.withGuide
    ? [fullGuide(session.genre), '## Complete example (a different topic; copy the quality, not the content)\n```json\n' + exampleSpec() + '\n```', '---', '# THIS REEL', directorJob(session), task]
    : ['Use the "Behind The Tech — Visual Director" guide and the example reel from this project\'s sources. This reel\'s genre overrides the guide\'s tech defaults:',
      genreGuide(session.genre), kindGuides.chart, kindGuides.compare, kindGuides.stat, kindGuides.timeline, kindGuides.diagram, kindGuides.list, kindGuides.calc, '# THIS REEL', directorJob(session), task];
  return parts.join('\n\n');
}

export function repairPrompt(issues: string[]) {
  return [
    'The reel spec you returned failed validation. Fix every problem below and return the COMPLETE corrected JSON (one ```json block, no prose).',
    'Keep everything that was not mentioned unchanged. Prefer "scene@wordIndex" cues from the numbered word lists.',
    '',
    ...issues.map(issue => `- ${issue}`),
  ].join('\n');
}

export function assetPrompts(spec: Pick<ReelSpec, 'assets'>, theme?: string) {
  return spec.assets.map((asset, index) => ({ id: asset.id, scene: asset.prompt ?? '', prompt: manualImagePrompt(asset.prompt ?? asset.id, { reference: index > 0 && asset.role !== 'character', theme, role: asset.role }) }));
}

/** Files for a ChatGPT Project's sources, so every reel gets the same rules and style. */
export function sourcePack(scriptPrompt: string) {
  return [
    { name: '01-script-master-prompt.md', type: 'text/markdown', body: scriptPrompt },
    { name: '02-visual-director-guide.md', type: 'text/markdown', body: fullGuide() },
    { name: '03-example-reel.json', type: 'application/json', body: exampleSpec() },
    { name: '04-image-style.md', type: 'text/markdown', body: `# Image style for story images\n\n${manualImagePrompt('<scene from the reel spec assets[].prompt>')}\n` },
    { name: 'README.md', type: 'text/markdown', body: `# Behind The Tech ChatGPT Project\n\nAdd these files to the Project's sources.\n\n1. Script: send "TOPIC: … / ANGLE: …" — the master prompt returns the 7-key JSON. Paste it into DYC Studio (Paste Script).\n2. Visuals: in DYC Studio Stage 3 → Manual, click "Copy director prompt (short)". Paste the returned JSON back.\n3. Images: for each image card, click "Copy image prompt", generate in ChatGPT, download, upload to the card, then click on the key prop to set the focus.\n` },
  ];
}

// ------------------------------------------------------------------ automatic director
export type Provider = { name: string; json(prompt: string, system: string, maxTokens: number, onWait?: (ms: number) => void, responseJsonSchema?: JsonSchemaSpec): Promise<string> };

const hasGroqKey = () => Boolean((process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || '').split(',').some(key => key.trim()));
const reasoningEffort = (): OpenAIReasoningEffort => {
  const raw = (process.env.BEAT_REASONING_EFFORT || 'low').trim().toLowerCase();
  return raw === 'none' || raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'xhigh' || raw === 'max' ? raw : 'low';
};
const defaultDirectorChoice = () => {
  const configured = (process.env.REEL_KIT_DIRECTOR_PROVIDER || process.env.REEL_DIRECTOR_PROVIDER || '').trim().toLowerCase();
  if (configured === 'openai' || configured === 'groq') return configured;
  return (process.env.OPENAI_API_KEY || '').trim() ? 'openai' : 'groq';
};

/** Optional second provider for scenes the main one keeps failing (defaults to Groq when OpenAI is primary). */
function backupProvider(primaryName?: string): Provider | undefined {
  const configured = (process.env.REEL_KIT_DIRECTOR_BACKUP_PROVIDER || '').trim().toLowerCase();
  const choice = configured === 'openai' || configured === 'groq'
    ? configured
    : primaryName?.startsWith('openai:') && hasGroqKey() ? 'groq' : '';
  if (!choice) return undefined;
  try { return provider(choice, process.env.REEL_KIT_DIRECTOR_BACKUP_MODEL); } catch (error) {
    console.warn(`[Director] Backup provider "${choice}" is not usable: ${(error as Error).message}`);
    return undefined;
  }
}

function provider(override?: string, modelOverride?: string, effortOverride?: OpenAIReasoningEffort): Provider {
  const choice = (override || defaultDirectorChoice()).toLowerCase();
  if (choice === 'openai') {
    const key = (process.env.OPENAI_API_KEY || '').trim();
    if (!key) throw new Error('Set OPENAI_API_KEY for the OpenAI visual director.');
    const model = modelOverride || (override ? undefined : process.env.OUTLINE_MODEL) || 'gpt-6.1-terra';
    const openai = new OpenAIProvider(key, model);
    return {
      name: `openai:${openai.modelName}`,
      json: (prompt, system, maxTokens, onWait, responseJsonSchema) => openai.generateJSON(prompt, system, {
        maxOutputTokens: maxTokens,
        timeoutMs: 180_000,
        reasoningEffort: effortOverride,
        onWait,
        ...(responseJsonSchema ? { responseJsonSchema } : {}),
      }),
    };
  }
  const keys = (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || '').split(',').map(key => key.trim()).filter(Boolean);
  if (!keys.length) throw new Error('Set GROQ_API_KEY for the automatic visual director, or use Manual.');
  const groq = new GroqProvider(keys, modelOverride || (override ? undefined : process.env.REEL_KIT_DIRECTOR_MODEL) || 'openai/gpt-oss-120b');
  return {
    name: `groq:${groq.modelName}`,
    json: async (prompt, system, maxTokens, onWait) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await groq.generateJSON(prompt, system, 180_000, undefined, { jsonObjectMode: true, maxCompletionTokens: maxTokens, reasoningEffort: 'low' });
        } catch (error) {
          if (!(error instanceof GroqRateLimitError) || attempt >= 5) throw error;
          const wait = Math.min(65_000, Math.max(5_000, error.retryAfterMs ?? 20_000));
          onWait?.(wait);
          await sleep(wait);
        }
      }
    },
  };
}

const parse = (text: string) => JSON.parse(text.replace(/^[^{]*/, '').replace(/[^}]*$/, ''));

/** Fix common semantic slips: unknown story image, col-1 nodes next to ledgers. */
function autoFixReferences(raw: any, assetIds: string[]) {
  for (const shot of raw?.shots ?? []) {
    const scene = shot?.scene;
    if (scene?.kind === 'story' && !assetIds.includes(scene.image)) scene.image = assetIds[0];
    if (scene?.kind === 'flow' && scene.lists?.length && Array.isArray(scene.nodes)) {
      const used = new Set(scene.nodes.filter((n: any) => n.col === 0).map((n: any) => n.row));
      for (const node of scene.nodes.filter((n: any) => n.col === 1)) {
        const free = [0, 1, 2].find(row => !used.has(row));
        if (free === undefined) { delete scene.lists; break; }
        node.col = 0; node.row = free; used.add(free);
      }
    }
  }
  return raw;
}

const optionalOverlays = new Set(['title', 'people', 'counter', 'notifications', 'question', 'card', 'takeaways', 'side', 'alert', 'result', 'counter',
  'timeline', 'note', 'gauge', 'teaser', 'ticker', 'lists', 'flip', 'focusChip', 'notes', 'remaining']);
/** Trim over-long text and drop empty or incomplete optional bits so a good beat is not thrown away for a cosmetic limit. */
export function autoFit(raw: any) {
  for (let round = 0; round < 6; round++) {
    const result = reelBeat.safeParse(raw);
    if (result.success) return raw;
    let changed = false;
    for (const issue of result.error.issues as any[]) {
      const path = issue.path as Array<string | number>;
      // An optional overlay with missing/invalid parts: drop the whole overlay.
      const overlayIndex = path.map((key, i) => typeof key === 'string' && optionalOverlays.has(key) ? i : -1).reduce((a, b) => Math.max(a, b), -1);
      const holder = path.slice(0, -1).reduce((node: any, key) => node?.[key], raw);
      // A cue written as "until" where only "at" is allowed: use it as the start cue.
      if (issue.code === 'invalid_type' && path.at(-1) === 'at' && holder && holder.at === undefined && typeof holder.until === 'string') {
        holder.at = holder.until; delete holder.until; changed = true; continue;
      }
      // Keys the schema does not know (a stray "until" on a state event): drop them rather than the whole beat.
      if (issue.code === 'unrecognized_keys') {
        const owner = path.reduce((node: any, key) => node?.[key], raw);
        if (owner && typeof owner === 'object') { for (const key of issue.keys ?? []) delete owner[key]; changed = true; continue; }
      }
      if (issue.code === 'invalid_type' && overlayIndex >= 0) {
        const owner = path.slice(0, overlayIndex).reduce((node: any, key) => node?.[key], raw);
        if (owner && owner[path[overlayIndex]] !== undefined) { delete owner[path[overlayIndex]]; changed = true; continue; }
      }
    }
    if (changed) continue;
    const fitted = fitLimits(raw, result.error.issues as any[]);
    if (!fitted) return raw;
  }
  return raw;
}
function fitLimits(raw: any, issues: any[]) {
  let changed = false;
  for (const issue of issues) {
    const path = issue.path as Array<string | number>;
    const parent = path.slice(0, -1).reduce((node: any, key) => node?.[key], raw);
    const key = path.at(-1)!;
    if (!parent) continue;
    if (issue.code === 'too_big' && issue.origin === 'string' && typeof parent[key] === 'string') {
      const original = parent[key];
      const cut = original.slice(0, issue.maximum);
      const lastSpace = cut.lastIndexOf(' ');
      const cleanly = original.length > issue.maximum && lastSpace > issue.maximum * 0.35
        ? cut.slice(0, lastSpace)
        : cut;
      parent[key] = cleanly.replace(/[\s+\-&—/,:;]+$/g, '').trim() || cut.trim();
      changed = true;
    } else if (issue.code === 'too_big' && issue.origin === 'array' && Array.isArray(parent[key])) {
      parent[key] = parent[key].slice(0, issue.maximum);
      changed = true;
    } else if (issue.code === 'too_small' && issue.origin === 'string') {
      delete parent[key];
      changed = true;
    } else if (issue.code === 'too_small' && issue.origin === 'array' && path.length >= 2) {
      const owner = path.slice(0, -2).reduce((node: any, k) => node?.[k], raw);
      const ownerKey = path.at(-2)!;
      if (owner && typeof ownerKey === 'string' && !['shots', 'items', 'nodes', 'events'].includes(ownerKey)) { delete owner[ownerKey]; changed = true; }
    }
  }
  return changed;
}

export type DirectorProgress = { message: string; completed: number; total: number };
export type StoryPictureMode = 'classic' | 'two';
export type DirectorMode = 'single' | 'split';
export const storyPictureMode = (): StoryPictureMode =>
  process.env.STORY_PICTURES?.trim().toLowerCase() === 'two' ? 'two' : 'classic';
export const directorMode = (): DirectorMode =>
  process.env.DIRECTOR_MODE?.trim().toLowerCase() === 'split' ? 'split' : 'single';

type Outline = { header: ReelSpec['header']; assets: Array<{ id: string; prompt: string; role?: 'character' | 'scene'; reference?: string; place?: 'new' }>; chapters?: { labels: string[] };
  beats: Array<{ scenes: [number, number]; kind: string; intent: string }> };

const kindCapabilities: Record<string, string> = {
  story: 'AI illustration + timed overlays: title, focusChip (status above prop), people (avatars), counter, notifications (with logo), card (highlightAt), question, shake, zoomAt, fx (steam/rain/snow/dust/sparkle/fireflies), move/poses/frame; payoff uses grade "warm" + concise takeaways (2–4)',
  phone: 'iPhone mockup — USE whenever the script mentions a phone screen, app, bill, fare, order, balance, receipt, or message: screen "steps" (counter/items/result), "chat" (highlightAt/flip), or "summary" (heroValue + optional change flip, itemized rows with strikeAt, status pill); optional side (gauges, alert), notes, rainAt, brand logo. Skip only when the script has no phone/app/bill moment.',
  cards: '2–4 numbered principle/step cards with icon, note, and doneAt checkmarks',
  flow: 'nodes (person/service/store/device + real logo + icon) + links (twoWay) + store look (cylinder/jar/piggy/wallet/bank/vault/book/beaker/globe/box) + frame "phone" (optional) + ticker (clock/value chip) + lists (status table) + events (packet count/fail/lock, state, count, badge, tag, break, note)',
  record: 'one object/entry card with logo, 1–5 fields (lockAt, strikeAt), optional timeline bar and note',
  window: 'big dataset slice (e.g. X of Y visible) with optional load gauge and problem teaser',
  chart: 'animated line or bar chart (1–2 series, unit/suffix, callout marks, note)',
  compare: 'A vs B with big values, optional proportional amount bars, icons/logos, and verdict',
  stat: 'one huge count-up number (prefix/suffix/decimals) + 1–3 context lines',
  timeline: '3–5 dated/ordered events along a growing line with icons and sub-labels',
  diagram: 'one center concept (icon/logo) surrounded by 2–6 labelled radiating parts + note',
  list: '2–6 ranked (numbered: true) or icon checklist rows with optional right-side value badges, logo, highlightAt pulse, and note',
  calc: '2–5 step-by-step math or logic breakdown rows (+, -, ×, ÷, →) ending in a bold highlighted result box + note',
  cta: 'closing follow screen (studio fills kicker and line; only set lineAt and followAt)',
};

const outlineSystem = (genre?: string, mode: StoryPictureMode = storyPictureMode()) => [guideIntroFor(genre), guideStructure, '## Scene kinds & animated capabilities (pick what genuinely fits THIS script — never force unused widgets)',
  Object.entries(kindGuides).map(([kind, text]) => `- ${kind}: ${kindCapabilities[kind] ?? text.split('\n')[0].replace(/^### kind "[^"]+" — /, '')}`).join('\n'),
  mode === 'two' ? guideImagesTwo : guideImages,
  `## Your task now: the OUTLINE only
Return JSON: { "header": {"series","topic","brand"},
${mode === 'two'
  ? '"assets": [ {"id":"story","prompt":"<fixed person descriptions + wide establishing scene>"}, {"id":"story-2","reference":"story","prompt":"<same person descriptions + key moment action>"} ], // optionally "place":"new" on story-2 if somewhere else or years later'
  : '"assets": [ {"id":"rahul-sheet","role":"character","prompt":"<character bible>"}, {"id":"hook-wide","reference":"rahul-sheet","prompt":"<bible + scene + wide shot>"}, {"id":"hook-phone","reference":"rahul-sheet","prompt":"<bible + close-up>"} ... max 8 ],'}
"chapters": {"labels":["<2–4 short English section labels, ≤14 chars each>"]}, // shown as the animated top strip during the explanation
"beats": [ { "scenes": [first,last], "kind": "${Object.keys(kindGuides).join('|')}", "intent": "2–4 sentences: what is on screen, which names/values/logos/widgets/events are used, which spoken words trigger each change" } ] }
Beats cover every narration scene once, in order. Group 2–3 connected narration scenes into ONE beat ONLY for an evolving "flow" mechanism (with changing titles and progressive state/packet/count/break steps that teach every 2–3 seconds). Keep punchy visual cards ("compare", "stat", "record", "window", "cards", "list", "calc", "diagram", "timeline", "phone") to 1 narration scene — or explicitly plan 2–3 focused shots cutting on spoken words so no single slide sits idle for more than ~8 seconds (never ask to split a "list", "cards", or "calc" into 1-item shots — each shot needs at least 2 items).
First beat = story hook (kind story, choreograph 4–6 timed overlays that match what the narration says — e.g. title, focusChip, question, plus people/counter/notifications/card/fx when supported), last = cta, the one before = story payoff (kind story, same image, warm). In between, choose the best scene kinds for THIS script (the genre's natural favourites first: ${genreOf(genre).scenes.join(', ')}) and vary them: no two beats in a row of the same kind unless the idea continues.
Write each intent richly and concretely: name real apps/brands for "logo" ONLY on graphic scenes ("phone", "cards", "flow", "diagram", "list", "compare", "record" — "story" shows logos only inside notifications), specify the crisp English on-screen labels/numbers/values grounded in the script, name the animated events/widgets that genuinely clarify each spoken point (state changes, packets, counts, breaks, badges, tags, ticker, lists, gauges, marks, flips, calc steps, ranked badges, fx), and say which spoken words trigger each change (never filler motion).`].join('\n\n');

// Shared rules come before the beat-specific kind guide so OpenAI's prefix cache matches across beats (same prompt content, better order).
export function beatSystem(kind: string, genre?: string, mode: StoryPictureMode = storyPictureMode()) {
  const framingNote = mode === 'two' && kind === 'story'
    ? '\n\nCamera framing (two-picture mode): use only the 2 story images ("story" and "story-2"). Set "frame": "wide" | "medium" | "close" on the scene and poses, cutting on spoken words so no single framing is held longer than 4 seconds. On a closing payoff beat, keep it calm (at most 2 pose cuts, never bouncing back and forth).'
    : '';
  return [
    guideIntroFor(genre),
    guideCues,
    guideVocabulary,
    'Values written like "≤26" in the reference are LENGTH LIMITS. Never output "≤…" — write crisp, short English text grounded in the script (keep Hinglish for voiceover and captions).',
    'Purposeful visual teaching (not filler motion): every animation must clarify the exact words being spoken right now — a state shift, packet, count, break, badge, tag, ticker, title swap, gauge, flip, strike/lock, callout mark, or clean shot cut roughly every 2–3 seconds of narration. Do NOT leave a finished slide sitting idle while the narration introduces new ideas; advance to the next state or cut to a new shot. Never invent unsupported numbers and never add random motion just for movement.',
    (kindGuides[kind] ?? '') + framingNote,
    qualityExampleFor(kind, genre),
    `## Your task now: ONE beat
Return JSON: { "scenes": [first,last], "shots": [ { "scene": { "kind": "${kind}", ... } } ] }. Use 1 shot for a tight single idea (~4–8s); split into 2–3 shots (cutting with "at": "S@N") when the beat covers distinct sub-points or runs past ~9s. Every cue must use the numbered words of THIS beat's scenes only.`,
  ].filter(Boolean).join('\n\n');
}

/**
 * Small slips in the outline's scene ranges are repaired instead of failing the outline: a scene left out joins the beat
 * before (or after) it when that beat stays at 3 scenes or fewer, and overlaps are trimmed. A real hole is sent back.
 */
export function repairOutlineBeats(beats: Outline['beats'], sceneCount: number): Outline['beats'] {
  const out: Outline['beats'] = [];
  for (const beat of beats) {
    // Models sometimes write a one-scene beat as 7 or [7]; it means [7, 7].
    const scenes = beat.scenes as unknown;
    if (typeof scenes === 'number' || typeof scenes === 'string') beat.scenes = [Number(scenes), Number(scenes)];
    else if (Array.isArray(scenes)) beat.scenes = [Number(scenes[0]), Number(scenes[scenes.length > 1 ? 1 : 0])];
    if (!Array.isArray(beat.scenes) || !beat.scenes.every(Number.isInteger)) throw new Error(`beat ${JSON.stringify(beat.scenes)}: "scenes" must be [first, last] scene numbers.`);
    if (!kindGuides[beat.kind]) throw new Error(`beat ${JSON.stringify(beat.scenes)}: kind "${beat.kind}" is not a scene kind; use one of ${Object.keys(kindGuides).join(', ')}.`);
  }
  // Counted from 1 (first beat starts at 1, last ends at the scene count): shift everything down by one.
  if (beats.length && beats[0].scenes[0] === 1 && Math.max(...beats.map(beat => beat.scenes[1])) === sceneCount) {
    for (const beat of beats) beat.scenes = [beat.scenes[0] - 1, beat.scenes[1] - 1];
  }
  let next = 0;
  for (const beat of beats) {
    if (beat.scenes[0] > sceneCount - 1) continue;
    beat.scenes[1] = Math.min(beat.scenes[1], sceneCount - 1);
    if (beat.scenes[0] < next) beat.scenes[0] = next;
    if (beat.scenes[1] < beat.scenes[0]) continue;
    if (beat.scenes[0] > next) {
      const prev = out.at(-1);
      if (prev && beat.scenes[0] - 1 - prev.scenes[0] <= 2) prev.scenes[1] = beat.scenes[0] - 1;
      else if (beat.scenes[1] - next <= 2) beat.scenes[0] = next;
      else throw new Error(`scene${beat.scenes[0] - next > 1 ? `s ${next}–${beat.scenes[0] - 1} are` : ` ${next} is`} not covered by any beat; every scene from 0 to ${sceneCount - 1} needs exactly one beat.`);
    }
    out.push(beat);
    next = beat.scenes[1] + 1;
  }
  const last = out.at(-1);
  if (last && next < sceneCount && sceneCount - 1 - last.scenes[0] <= 2) { last.scenes[1] = sceneCount - 1; next = sceneCount; }
  if (next !== sceneCount) throw new Error(`beats must cover every scene up to ${sceneCount - 1} (they stop at ${next - 1}).`);
  // The reel opens on the story hook and closes on the follow line (the script's last scene is always the CTA).
  if (out[0].kind !== 'story') { out[0].kind = 'story'; out[0].intent = `Story hook. ${out[0].intent ?? ''}`.trim(); }
  const end = out.at(-1)!;
  if (end.kind !== 'cta' && out.length > 1) {
    if (end.scenes[0] < end.scenes[1]) {
      end.scenes = [end.scenes[0], end.scenes[1] - 1];
      out.push({ scenes: [sceneCount - 1, sceneCount - 1], kind: 'cta', intent: 'Closing: follow the channel.' });
    } else end.kind = 'cta';
  }
  return out;
}

/** True only when retrying OpenAI cannot help (quota, auth, rate limit exhausted, timeout, outage, bad model/schema). Excludes 422 (cut-off/refusal). */
function isProviderOutageError(error: unknown): boolean {
  if (error instanceof OpenAIRateLimitError) return true;
  if (error instanceof OpenAIRequestError) {
    return error.status !== 422;
  }
  return false;
}

function feedbackForError(error: unknown, kind: 'outline' | 'beat'): string {
  if (isProviderOutageError(error)) return '';
  if (error instanceof OpenAIRequestError && error.status === 422) {
    return /refused/i.test(error.message)
      ? ''
      : `Your previous ${kind} was cut off before finishing. Return a shorter, complete JSON object.`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** Plans the outline (beats, kinds, story images) and normalises the fields the beats depend on. Falls back to backup on failure. */
async function planOutline(ai: Provider, backup: Provider | undefined, session: ScriptSession, segments: NarrationSegment[], job: string, onProgress: (p: DirectorProgress) => void, mode: StoryPictureMode = storyPictureMode()): Promise<{ outline: Outline; usedBackup: boolean }> {
  onProgress({ message: `Planning the reel outline (${ai.name})…`, completed: 0, total: 1 });
  let outline: Outline | undefined;
  let usedBackup = false;
  let outlineError = '';
  let promptFix = '';
  const rounds: Array<[Provider, number]> = backup ? [[ai, 3], [backup, 2]] : [[ai, 3]];
  for (let roundIndex = 0; roundIndex < rounds.length && !outline; roundIndex++) {
    const [client, tries] = rounds[roundIndex];
    if (roundIndex > 0) {
      usedBackup = true;
      promptFix = '';
      console.warn(`[Director] Outline primary (${ai.name}) failed (${outlineError}); falling back to ${client.name}...`);
      onProgress({ message: `Planning the reel outline (${client.name})…`, completed: 0, total: 1 });
    }
    for (let attempt = 0; attempt < tries && !outline; attempt++) {
      try {
        const candidate = stripNulls(parse(await client.json(`${job}${promptFix ? `\n\nFix: ${promptFix}` : ''}`, outlineSystem(session.genre, mode), 4000, undefined, outlineSchema))) as Outline;
        candidate.beats = repairOutlineBeats(candidate.beats ?? [], segments.length);
        const beats = candidate.beats;
        const tooLong = beats.find(beat => beat.scenes[1] - beat.scenes[0] > 2);
        if (tooLong) throw new Error(`beat ${JSON.stringify(tooLong.scenes)} covers more than 3 scenes; split it (one idea per beat).`);
        if (beats[0].kind !== 'story') throw new Error('the first beat must be the story hook (kind "story").');
        if (beats.at(-1)!.kind !== 'cta') throw new Error('the last beat must be kind "cta" (it covers the CTA scene).');
        // The payoff is the beat before the CTA; if the model made it a data scene, it becomes the story payoff instead of failing the outline.
        if (beats.length > 3 && beats.at(-2)!.kind !== 'story') {
          const payoff = beats.at(-2)!;
          payoff.intent = `Story payoff (hook image, warm grade, takeaways from these words). ${payoff.intent ?? ''}`;
          payoff.kind = 'story';
        }
        if (!candidate.assets?.some(asset => asset.role !== 'character')) throw new Error('add at least one story image asset (not only character sheets).');
        outline = candidate;
      } catch (error) {
        outlineError = (error as Error).message;
        const outage = isProviderOutageError(error);
        promptFix = feedbackForError(error, 'outline');
        if (error instanceof OpenAIRequestError && error.status === 400) {
          console.error(`[Director] Outline schema/request rejected by OpenAI (400): ${outlineError}`);
        } else {
          console.warn(`[Director] Outline try ${attempt + 1} (${client.name}) failed: ${outlineError}`);
        }
        // Switch immediately to backup only when retrying the primary provider cannot help (quota, auth, outage, etc.).
        if (roundIndex === 0 && backup && outage) break;
      }
    }
  }
  if (!outline) throw new Error(`The visual director could not plan an outline: ${outlineError}`);
  // Normalise outline fields the beats depend on (header limits, file-safe asset ids, usable prompts).
  const cut = (value: unknown, max: number, fallback: string) => {
    const text = String(value ?? '').trim() || fallback;
    return text.length <= max ? text : (text.slice(0, max).lastIndexOf(' ') > max * 0.5 ? text.slice(0, text.slice(0, max).lastIndexOf(' ')) : text.slice(0, max));
  };
  outline.header = { series: cut(outline.header?.series, 24, genreOf(session.genre).series), topic: cut(outline.header?.topic, 20, cut(session.topic, 20, 'Tech')), brand: brandName(session.brand) };
  const safeId = (value: unknown) => String(value ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (mode === 'two') {
    const storyAssets = outline.assets.filter(asset => asset.role !== 'character').slice(0, 2);
    const chosen = storyAssets.length ? storyAssets : outline.assets.slice(0, 2);
    outline.assets = chosen.map((asset, index) => {
      const id = safeId(asset.id) || (index === 0 ? 'story' : 'story-2');
      const prompt = cut(asset.prompt, 1200, `A real-life Indian scene that shows: ${session.storyboard.title}`).padEnd(20, '.');
      if (index === 0) return { id, prompt };
      const firstId = safeId(chosen[0].id) || 'story';
      return { id: id === firstId ? `${id}-2`.slice(0, 40) : id, prompt, reference: firstId, ...(asset.place === 'new' ? { place: 'new' as const } : {}) };
    });
  } else {
    outline.assets = outline.assets.slice(0, 8).map((asset, index) => ({
      id: safeId(asset.id) || `story-${index + 1}`,
      prompt: cut(asset.prompt, 1200, `A real-life Indian scene that shows: ${session.storyboard.title}`).padEnd(20, '.'),
      ...(asset.role === 'character' ? { role: 'character' as const } : {}),
      ...(asset.reference ? { reference: safeId(asset.reference) } : {}),
      ...(asset.place === 'new' ? { place: 'new' as const } : {}),
    }));
    // A pose may only point at a sheet that exists; otherwise it is drawn without one.
    const sheetIds = new Set(outline.assets.filter(asset => asset.role === 'character').map(asset => asset.id));
    for (const asset of outline.assets) if (asset.reference && !sheetIds.has(asset.reference)) delete asset.reference;
  }
  return { outline, usedBackup };
}

/** A partly planned reel: kept when some scenes fail, so Try again plans only the missing ones. */
export type PlanDraft = { key: string; outline: Outline; beats: Array<ReelBeat | null> };
/** Some scenes could not be planned even after retries; the draft keeps everything that was. */
export class PlanIncomplete extends Error {
  constructor(public draft: PlanDraft, public failed: number) {
    super(`${failed} of ${draft.beats.length} scenes could not be planned.`);
  }
}
/** Ties a draft to the voice it was planned for: a new voice or genre means a fresh plan. */
export function planDraftKey(session: ScriptSession, segments = segmentsFromSession(session as any)) {
  return createHash('sha256').update(JSON.stringify([session.genre ?? '', segments.map(segment => segment.words)])).digest('hex').slice(0, 24);
}
/** Kinds that have a real-content fallback (the story image, the closing line); every other kind is retried, never filled with filler. */
const contentFallbackKinds = new Set(['story', 'cta']);

export type DirectorOptions = {
  /** A plan that stopped part-way: only its missing scenes are planned. */
  draft?: PlanDraft;
  /** Called after each finished scene with the plan so far, so a stopped job can carry on from there. */
  onDraft?: (draft: PlanDraft) => void | Promise<void>;
  /** Stop starting new scenes after this time (ms since epoch); unfinished scenes stay missing in the draft. */
  deadline?: number;
  /** Stop retrying one scene after this long; it stays missing and Try again plans it. */
  sceneBudgetMs?: number;
  /** Scenes planned at the same time (they don't depend on each other's output). */
  parallel?: number;
  /** Test seam: AI clients to use instead of the configured providers. */
  clients?: { ai: Provider; backup?: Provider };
  /** Override STORY_PICTURES env (classic or two) for testing/benchmarking. */
  storyPictures?: StoryPictureMode;
  /** Override DIRECTOR_MODE env (single or split) for testing/benchmarking. */
  directorMode?: DirectorMode;
};

/** Full single-shot system prompt for planning the entire reel in one cohesive pass (all 5 genres, zero topic hardcoding). */
export function singleShotSystem(genre?: string, storyPictures: StoryPictureMode = storyPictureMode()) {
  const imagesGuide = storyPictures === 'two' ? guideImagesTwo : guideImages;
  const directorTaste = [
    '## Director Taste & Quality Bar (ALL genres)',
    '- Plan the ENTIRE reel as one cohesive story arc from hook to payoff — avoid repeating static slide-like shots (`compare`, `list`) back-to-back when a richer visual works (`phone` `summary`/`steps`/`chat`, `record`, `calc`, `diagram`, `timeline`, `chart`, or an evolving `flow`).',
    '- **When to use `phone`:** whenever the narration explicitly mentions the viewer seeing a **phone screen, app bill, fare, order, balance, receipt, or chat**, DO show it inside a `phone` (`summary` / `chat` / `steps`). Skip `phone` only when the script has no phone/app/bill moment.',
    '- **Opening `story` hook energy:** when the narration involves an **app, order, bill, payment, phone alert, or message**, actively dramatize the opening image with believable UI storytelling props grounded in the scenario (`card` receipt/alert with optional `time`, OR a short `notifications` stack + `remaining`/`counter`/`people` when quantity matters), contrasting `accent` color on `title`/`question`, tonal `✕ / ● / ✓` `focusChip` state shifts, and `shake` on overload/twist. When the narration is **science, history, or everyday facts with NO app/payment/message moment**, never invent fake phone alerts — use crisp `title` + `accent`, tonal `focusChip` state shifts, `question`, moving `fx`, and dynamic camera framing cuts.',
    '- **`flow` choreography:** use the full renderer toolkit whenever the mechanism supports it — `twoWay` links, live `count` draining/filling stores, `break` for offline/stale/failed paths, `badge` for rules/states, `ticker` for time/clock/rate progression, `tag` for payloads/entities, and real brand `logo`s.',
    '- **Exact visual continuity:** keep all on-screen labels/headings/values in crisp **English only** (even for Hinglish narration), include `chapters` (2–4 short labels, aim ≤14 chars, hidden during `story` shots), and keep every `list`, `cards`, and `calc` shot at ≥2 items.',
    '- **No robotic disclaimer stamps on video:** NEVER put words like `Illustrative`, `Illustrative example`, `Simplified`, `Simplified model`, `Example values`, or `Not real formula` in headings, pills, nodes, status chips, or bottom notes — keep the visuals clean and confident (disclaimers belong in the Instagram caption).',
    '- **Strict anti-clone rule:** the reference JSON below is a DIFFERENT topic and a **quality/choreography bar ONLY**. NEVER copy its topic, character names (pick a fresh Indian name suited to this story), numbers, chat messages, `phone` screens, or `cylinder` stores unless THIS narration genuinely calls for them.',
    '- **Exact version:** set `"version": "kit/1"`.',
    storyPictures === 'two'
      ? '- **Exact assets:** include EXACTLY 2 assets (`"story"` and `"story-2"` with `"reference": "story"`), and reuse `"story"` (warm grade) for the payoff.'
      : '- **Assets:** start with character sheets for recurring people, then poses referencing those sheets.',
  ].join('\n');
  return [
    guideIntroFor(genre),
    guideCues,
    guideStructure,
    '## Scene kinds',
    ...Object.values(kindGuides),
    guideVocabulary,
    imagesGuide,
    guideOutput,
    directorTaste,
    '## Complete reference reel (DIFFERENT topic — match choreography quality & story flow, DO NOT clone content)\n```json\n' + exampleSpec() + '\n```',
  ].join('\n\n');
}

function finalizeSpec(spec: ReelSpec, segments: NarrationSegment[], genre?: string): ReelSpec {
  for (const beat of spec.beats) for (const shot of beat.shots) {
    if (shot.scene.kind === 'cta') Object.assign(shot.scene, { kicker: genreOf(genre).ctaKicker, line: genreOf(genre).ctaLineEnglish });
  }
  const chapters = buildChapters(spec.chapters?.labels, spec.beats);
  return useSparePoses({ ...spec, ...(chapters ? { chapters } : { chapters: undefined }) }, segments);
}

export function cleanSingleShotRaw(raw: any, segments: NarrationSegment[], storyPictures: StoryPictureMode, genre?: string) {
  if (!raw || typeof raw !== 'object') return raw;
  const out = { ...raw, version: 'kit/1' };
  if (Array.isArray(out.assets)) {
    if (storyPictures === 'two') {
      const sceneAssets = out.assets.filter((a: any) => a && a.role !== 'character').slice(0, 2);
      out.assets = sceneAssets.map((a: any, i: number) => ({
        id: i === 0 ? 'story' : 'story-2',
        prompt: String(a.prompt ?? '').trim(),
        ...(i === 1 ? { reference: 'story' } : {}),
        ...(i === 1 && a.place === 'new' ? { place: 'new' } : {}),
      }));
    }
  }
  const assetIds = Array.isArray(out.assets) ? out.assets.filter((a: any) => a?.role !== 'character' && a?.id).map((a: any) => a.id) : [];
  if (Array.isArray(out.beats)) {
    out.beats = out.beats.map((b: any) => {
      if (!b || typeof b !== 'object') return b;
      const pre = wrapFlatShots({ ...b });
      if (Array.isArray(pre.shots)) {
        // Deterministically repair harmless structural slips before validation/autoFit so we never pay an AI retry for them.
        if (pre.shots.length > 3) pre.shots = pre.shots.slice(0, 3);
        if (pre.shots[0] && pre.shots[0].at !== undefined) delete pre.shots[0].at;
        for (const sh of pre.shots) {
          const sc = sh?.scene;
          if (!sc || typeof sc !== 'object') continue;
          if (sc.kind === 'story' && sc.card && (typeof sc.card.time !== 'string' || !sc.card.time.trim())) {
            delete sc.card.time;
          }
          if (sc.kind === 'flow' && Array.isArray(sc.titles) && sc.titles.length > 4) {
            // Keep first, last, and two evenly spaced middle title swaps.
            const last = sc.titles.length - 1;
            sc.titles = [sc.titles[0], sc.titles[Math.floor(last / 3)], sc.titles[Math.floor((last * 2) / 3)], sc.titles[last]];
          }
          if (sc.kind === 'cta') {
            sc.kicker = genreOf(genre).ctaKicker;
            sc.line = genreOf(genre).ctaLineEnglish;
          }
        }
      }
      const cleaned = autoFit(autoFixReferences(clampCues(fillShotCuts(romanizeScreenText(dropEchoLabels(fixIcons(cleanDisplayPunctuation(pre)))), segments), segments), assetIds));
      if (Array.isArray(cleaned?.shots) && cleaned.shots[0] && cleaned.shots[0].at !== undefined) {
        delete cleaned.shots[0].at;
      }
      return cleaned;
    });
  }
  if (out.chapters?.labels && Array.isArray(out.chapters.labels)) {
    out.chapters.labels = out.chapters.labels.map((l: any) => String(l ?? '').trim().slice(0, 18).trim()).filter(Boolean).slice(0, 4);
    if (out.chapters.labels.length < 2) delete out.chapters;
  }
  return out;
}

type SingleShotOutcome =
  | { status: 'ok'; spec: ReelSpec; model: string; issues: string[] }
  | { status: 'partial'; draft: PlanDraft; issues: string[] }
  | { status: 'failed' };

/**
 * Cost-capped single-shot planner: 1 whole-reel call on gpt-6-luna (medium by default),
 * followed by at most 1 whole-reel repair OR up to 2 targeted strict-schema beat repairs (hard cap: 3 calls total).
 * Never discards valid beats: if 1–2 beats still fail, returns a partial PlanDraft so split mode re-plans ONLY those beats.
 */
async function runSingleShotDirector(session: ScriptSession, segments: NarrationSegment[], job: string, key: string, onProgress: (p: DirectorProgress) => void, options: DirectorOptions, storyPictures: StoryPictureMode): Promise<SingleShotOutcome> {
  const singleModel = process.env.SINGLE_DIRECTOR_MODEL || process.env.BEAT_MODEL || 'gpt-6-luna';
  const rawEffort = (process.env.SINGLE_DIRECTOR_EFFORT || 'medium').trim().toLowerCase();
  const singleEffort: OpenAIReasoningEffort = rawEffort === 'none' || rawEffort === 'low' || rawEffort === 'medium' || rawEffort === 'high' || rawEffort === 'xhigh' || rawEffort === 'max' ? rawEffort : 'medium';
  const client = options.clients?.ai ?? provider('openai', singleModel, singleEffort);
  const sys = singleShotSystem(session.genre, storyPictures);
  const prompt = [
    '# THIS REEL',
    `GENRE: ${session.genre ?? 'tech'}`,
    `LANGUAGE: ${session.language ?? 'hinglish'} (narration language; all on-screen text MUST be crisp English)`,
    job,
    'Write the complete "kit/1" reel spec JSON for this narration. Return ONLY one JSON object.',
  ].join('\n\n');
  const issues: string[] = [];
  const onWait = (ms: number) => onProgress({ message: `Waiting for the AI service (busy), about ${Math.ceil(ms / 1000)} s…`, completed: 0, total: 1 });
  const validateWhole = (candidate: any) => {
    const parsed = reelSpec.safeParse(candidate);
    if (!parsed.success) {
      const badBeats = new Set<number>();
      const msgs = parsed.error.issues.slice(0, 20).map(issue => {
        if (issue.path[0] === 'beats' && typeof issue.path[1] === 'number') badBeats.add(issue.path[1]);
        return `${issue.path.join('.') || 'spec'}: ${issue.message}`;
      });
      return { ok: false, msgs, badBeats, spec: undefined as ReelSpec | undefined };
    }
    const assetIds = parsed.data.assets.filter(a => a.role !== 'character').map(a => a.id);
    const badBeats = new Set<number>();
    const msgs: string[] = [];
    let expected = 0;
    parsed.data.beats.forEach((beat, idx) => {
      if (beat.scenes[0] !== expected || beat.scenes[1] < beat.scenes[0]) {
        badBeats.add(idx);
        msgs.push(`beats[${idx}].scenes: expected [${expected}, ...], got [${beat.scenes.join(', ')}]`);
      }
      expected = beat.scenes[1] + 1;
      const res = validateBeat(beat, assetIds, segments, beat.scenes);
      if (res.issues.length) {
        badBeats.add(idx);
        msgs.push(...res.issues.map(m => `beats[${idx}].${m}`));
      }
    });
    if (expected !== segments.length) {
      msgs.push(`beats: must cover scenes 0..${segments.length - 1}, ended at ${expected - 1}.`);
    }
    return { ok: msgs.length === 0, msgs, badBeats, spec: parsed.data };
  };

  onProgress({ message: 'Directing the full reel…', completed: 0, total: 1 });
  let obj: any;
  try {
    obj = cleanSingleShotRaw(parse(await client.json(prompt, sys, 28000, onWait)), segments, storyPictures, session.genre);
  } catch (error) {
    console.warn(`[Director] Single-shot failed (${(error as Error).message}); falling back to split mode.`);
    return { status: 'failed' };
  }

  let check = validateWhole(obj);
  if (!check.ok) {
    // Hard retry cap: at most 1 whole-reel repair OR up to 2 targeted strict-schema beat repairs (max 3 total calls).
    if (check.badBeats.size >= 1 && check.badBeats.size <= 2 && Array.isArray(obj?.beats) && Array.isArray(obj?.assets) && check.msgs.every(m => m.startsWith('beats[') || m.startsWith('beats.'))) {
      const assetIds = obj.assets.filter((a: any) => a?.role !== 'character' && a?.id).map((a: any) => a.id);
      for (const idx of check.badBeats) {
        const badBeat = obj.beats[idx];
        const kind = badBeat?.shots?.[0]?.scene?.kind;
        if (!badBeat || !Array.isArray(badBeat.scenes) || typeof kind !== 'string') continue;
        const beatScenes = badBeat.scenes as [number, number];
        const sceneIndexes = Array.from({ length: beatScenes[1] - beatScenes[0] + 1 }, (_, k) => beatScenes[0] + k);
        const beatMsg = [
          `REEL: ${session.topic} · story images: ${assetIds.join(', ')}`,
          `THIS BEAT (#${idx}): scenes [${beatScenes.join(', ')}], kind "${kind}".`,
          ...sceneIndexes.map(sc => `SCENE ${sc} words: ${segments[sc]?.words.map((w, wi) => `${wi}:${w}`).join(' ') ?? ''}`),
          `Fix every issue below and return the corrected beat JSON:\n- ${check.msgs.filter(m => m.startsWith(`beats[${idx}]`) || m.startsWith(`beats.${idx}`)).slice(0, 10).join('\n- ')}`,
        ].join('\n\n');
        try {
          const fixedRaw = stripNulls(parse(await client.json(beatMsg, beatSystem(kind, session.genre, storyPictures), 6000, onWait, beatSchemaFor(kind))));
          obj.beats[idx] = cleanSingleShotRaw({ version: 'kit/1', assets: obj.assets, beats: [{ ...fixedRaw, scenes: beatScenes }] }, segments, storyPictures, session.genre).beats[0];
          issues.push(`Beat ${idx} repaired with 1 targeted strict call.`);
        } catch (error) {
          console.warn(`[Director] Single-shot beat ${idx} repair failed: ${(error as Error).message}`);
        }
      }
      check = validateWhole(obj);
    } else {
      try {
        const fixPrompt = [prompt, '## PREVIOUS DRAFT', JSON.stringify(obj), repairPrompt(check.msgs)].join('\n\n');
        obj = cleanSingleShotRaw(parse(await client.json(fixPrompt, sys, 28000, onWait)), segments, storyPictures, session.genre);
        issues.push('Full plan repaired once.');
        check = validateWhole(obj);
      } catch (error) {
        console.warn(`[Director] Single-shot repair failed: ${(error as Error).message}`);
      }
    }
  }

  if (check.ok && check.spec) {
    onProgress({ message: 'Visual plan ready.', completed: 1, total: 1 });
    return { status: 'ok', spec: finalizeSpec(check.spec, segments, session.genre), model: client.name, issues };
  }

  // Zero-waste partial fallback: keep EVERY valid beat from single-shot so split mode re-plans ONLY the missing beat(s).
  const validDraft = buildPartialDraft(obj, key, segments, session.genre);
  if (validDraft) {
    const missing = validDraft.beats.filter(b => !b).length;
    console.warn(`[Director] Single-shot keeping ${validDraft.beats.length - missing}/${validDraft.beats.length} valid beats; split mode will repair only ${missing} beat(s).`);
    return { status: 'partial', draft: validDraft, issues };
  }
  console.warn(`[Director] Single-shot still invalid after retry cap (${check.msgs.slice(0, 3).join(' | ')}); falling back to split mode.`);
  return { status: 'failed' };
}

function buildPartialDraft(obj: any, key: string, segments: NarrationSegment[], genre?: string): PlanDraft | null {
  if (!obj || typeof obj !== 'object' || !obj.header || !Array.isArray(obj.assets) || !obj.assets.length || !Array.isArray(obj.beats) || !obj.beats.length) return null;
  const header = {
    series: String(obj.header.series ?? genreOf(genre).series).trim().slice(0, 28) || genreOf(genre).series,
    topic: String(obj.header.topic ?? '').trim().slice(0, 20) || 'Reel',
    brand: String(obj.header.brand ?? '').trim().slice(0, 28) || 'DYC Studio',
  };
  const assetIds = obj.assets.filter((a: any) => a?.role !== 'character' && typeof a?.id === 'string').map((a: any) => a.id);
  if (!assetIds.length) return null;
  let expected = 0;
  const outlineBeats: Outline['beats'] = [];
  const keptBeats: Array<ReelBeat | null> = [];
  for (const rawBeat of obj.beats) {
    if (!rawBeat || !Array.isArray(rawBeat.scenes) || rawBeat.scenes.length !== 2) return null;
    const [first, last] = rawBeat.scenes.map(Number);
    if (!Number.isInteger(first) || !Number.isInteger(last) || first !== expected || last < first || last >= segments.length) return null;
    expected = last + 1;
    const kind = String(rawBeat.shots?.[0]?.scene?.kind ?? 'cards');
    const intent = String(rawBeat.shots?.[0]?.scene?.title?.text ?? rawBeat.shots?.[0]?.scene?.titles?.[0]?.text ?? `Explain scenes ${first}–${last}`).trim().slice(0, 120);
    outlineBeats.push({ scenes: [first, last], kind, intent });
    const parsedBeat = reelBeat.safeParse(rawBeat);
    if (parsedBeat.success) {
      const checked = validateBeat(parsedBeat.data, assetIds, segments, [first, last]);
      keptBeats.push(checked.beat && !checked.issues.length ? checked.beat : null);
    } else {
      keptBeats.push(null);
    }
  }
  if (expected !== segments.length || keptBeats.every(b => b === null)) return null;
  return {
    key,
    outline: { header, assets: obj.assets, ...(obj.chapters?.labels ? { chapters: obj.chapters } : {}), beats: outlineBeats },
    beats: keptBeats,
  };
}

export async function runAutomaticDirector(session: ScriptSession, onProgress: (p: DirectorProgress) => void, options: DirectorOptions = {}): Promise<{ spec: ReelSpec; model: string; issues: string[] }> {
  const { draft, clients, onDraft, deadline = Infinity, sceneBudgetMs = Infinity, storyPictures = storyPictureMode() } = options;
  const mode = options.directorMode ?? (clients ? 'split' : directorMode());
  const segments = segmentsFromSession(session as any);
  const job = directorJob(session, segments);
  const key = planDraftKey(session, segments);
  let activeDraft = draft;
  const carriedIssues: string[] = [];
  if (mode === 'single' && !activeDraft) {
    const single = await runSingleShotDirector(session, segments, job, key, onProgress, options, storyPictures);
    if (single.status === 'ok') return { spec: single.spec, model: single.model, issues: single.issues };
    if (single.status === 'partial') {
      activeDraft = single.draft;
      carriedIssues.push(...single.issues, `Kept ${single.draft.beats.filter(Boolean).length}/${single.draft.beats.length} valid single-shot beats; repaired only the rest.`);
    }
  }
  const ai = clients?.ai ?? provider();
  const beatAi = clients?.ai ?? (ai.name.startsWith('openai:')
    ? provider('openai', process.env.BEAT_MODEL || 'gpt-6-luna', reasoningEffort())
    : ai);
  const backup = clients ? clients.backup : backupProvider(ai.name);
  const resume = activeDraft?.key === key && activeDraft.beats.length === activeDraft.outline.beats.length ? activeDraft : undefined;
  const planned = resume?.outline ? { outline: resume.outline, usedBackup: false } : await planOutline(ai, backup, session, segments, job, onProgress, storyPictures);
  const { outline } = planned;
  // If the outline already had to switch to backup due to a primary outage/quota error, keep beats on backup for this run.
  let activeBeatAi = planned.usedBackup && backup ? backup : beatAi;

  // Character sheets are references only; beats show the scene images.
  const assetIds = outline.assets.filter(asset => asset.role !== 'character').map(asset => asset.id);
  const beats: Array<ReelBeat | null> = resume ? [...resume.beats] : outline.beats.map(() => null);
  const issues: string[] = [...carriedIssues];
  const plan = outline.beats.map((beat, i) => `${i}. scenes ${beat.scenes.join('–')} · ${beat.kind}: ${beat.intent}`).join('\n');
  const total = outline.beats.length;
  const doneCount = () => beats.filter(Boolean).length;
  const report = (message: string) => onProgress({ message, completed: doneCount(), total });
  const directBeat = async (index: number) => {
    const item = outline.beats[index];
    const started = Date.now();
    const outOfTime = () => Date.now() - started > sceneBudgetMs || Date.now() > deadline;
    const onWait = (ms: number) => report(`Waiting for the AI service (busy), about ${Math.ceil(ms / 1000)} s…`);
    report(`Directing beat ${index + 1}/${total} (${item.kind})…`);
    const words = item.scenes[0] === item.scenes[1] ? [item.scenes[0]] : Array.from({ length: item.scenes[1] - item.scenes[0] + 1 }, (_, k) => item.scenes[0] + k);
    const context = [
      `REEL: ${outline.header.topic} · story images (use these ids in image/poses): ${outline.assets.filter(a => a.role !== 'character').map(a => `${a.id} (${a.prompt.slice(0, 120)})`).join('; ')}`,
      `FULL PLAN (for continuity):\n${plan}`,
      `THIS BEAT (#${index}): scenes [${item.scenes.join(', ')}], kind "${item.kind}". Intent: ${item.intent}`,
      ...words.map(scene => `SCENE ${scene} words: ${segments[scene].words.map((word, i) => `${i}:${word}`).join(' ')}`),
    ].join('\n\n');
    let accepted: ReelBeat | undefined;
    let last: string[] = [];
    // Four tries with fix-up notes on the beat model, then a fresh round (clean prompt, the backup provider when one is set).
    const beatRounds: Array<[number, Provider, number]> = backup && activeBeatAi !== backup
      ? [[0, activeBeatAi, 4], [1, backup, 2]]
      : [[0, activeBeatAi, 4], [1, activeBeatAi, 2]];
    for (const [round, client, tries] of beatRounds) {
      let feedback = '';
      for (let attempt = 0; attempt < tries && !accepted && !outOfTime(); attempt++) {
        try {
          const raw = stripNulls(parse(await client.json(context + feedback, beatSystem(item.kind, session.genre, storyPictures), 6000, onWait, beatSchemaFor(item.kind))));
          const headings = devanagariHeadingIssues(raw);
          if (headings.length) { last = headings; feedback = `\n\nYour previous answer failed validation. Fix and return the whole beat:\n- ${headings.join('\n- ')}`; continue; }
          // Devanagari screen text is turned into Roman script before validation, so length limits apply to what is shown.
          const result = validateBeat(autoFit(autoFixReferences(clampCues(fillShotCuts(romanizeScreenText(dropEchoLabels(fixIcons(cleanDisplayPunctuation(wrapFlatShots({ ...raw, scenes: item.scenes }))))), segments), segments), assetIds)), assetIds, segments, item.scenes);
          if (result.beat) result.issues.push(...qualityIssues(result.beat, segments));
          if (result.beat && !result.issues.length) accepted = result.beat;
          else { last = result.issues; feedback = `\n\nYour previous answer failed validation. Fix and return the whole beat:\n- ${result.issues.slice(0, 12).join('\n- ')}`; }
        } catch (error) {
          last = [(error as Error).message];
          const outage = isProviderOutageError(error);
          const fix = feedbackForError(error, 'beat');
          feedback = fix ? `\n\nReturn valid JSON for the beat. Error: ${fix}` : '';
          if (error instanceof OpenAIRequestError && error.status === 400) {
            console.error(`[Director] Beat ${index} (${item.kind}) schema/request rejected by OpenAI (400): ${last[0]}`);
          }
          // Only move the rest of the reel to backup on a real provider outage/quota/auth/model error — never on a 422 cut-off or refusal.
          if (round === 0 && backup && client !== backup && outage) { activeBeatAi = backup; break; }
        }
      }
      if (accepted && round === 1) issues.push(`Beat ${index} (scenes ${item.scenes.join('–')}) needed a fresh retry${backup ? ` on ${backup.name}` : ''}.`);
      if (accepted) break;
    }
    if (!accepted && outOfTime()) last = [`ran out of time after ${Math.round((Date.now() - started) / 1000)} s`, ...last];
    if (!accepted && contentFallbackKinds.has(item.kind)) {
      issues.push(`Beat ${index} (scenes ${item.scenes.join('–')}) used the plain ${item.kind} layout: ${last.slice(0, 3).join(' | ')}`);
      accepted = fallbackBeat(item.scenes, item.kind, assetIds[0], segments, session.genre);
    }
    if (!accepted) console.warn(`[Director] Beat ${index} (${item.kind}, scenes ${item.scenes.join('–')}) failed: ${last.slice(0, 3).join(' | ')}`);
    beats[index] = accepted ?? null;
    if (accepted) await onDraft?.({ key, outline, beats: [...beats] });
  };
  // A small pool: up to `parallel` scenes at once, none started after the deadline.
  const todo = beats.flatMap((beat, index) => beat ? [] : [index]);
  const lanes = Math.max(1, Math.min(options.parallel ?? 1, todo.length));
  await Promise.all(Array.from({ length: lanes }, async () => {
    for (let next = todo.shift(); next !== undefined; next = todo.shift()) {
      if (Date.now() > deadline) { todo.length = 0; break; }
      await directBeat(next);
    }
  }));
  const failed = beats.filter(beat => !beat).length;
  if (failed) throw new PlanIncomplete({ key, outline, beats }, failed);
  onProgress({ message: 'Visual plan ready.', completed: outline.beats.length, total: outline.beats.length });
  // The closing words are the studio's, not the model's: the genre's label and promise (models padded them with the kicker
  // and channel name until they were cut off). The channel name and the Follow button are drawn by the scene itself.
  for (const beat of beats as ReelBeat[]) for (const shot of beat.shots) {
    if (shot.scene.kind === 'cta') Object.assign(shot.scene, { kicker: genreOf(session.genre).ctaKicker, line: genreOf(session.genre).ctaLineEnglish });
  }
  if (planned.usedBackup && backup) issues.push(`Outline fell back to ${backup.name}.`);
  const chapters = buildChapters(outline.chapters?.labels, beats as ReelBeat[]);
  return {
    spec: useSparePoses({ version: 'kit/1', header: outline.header, assets: outline.assets, ...(chapters ? { chapters } : {}), beats: beats as ReelBeat[] }, segments),
    model: planned.usedBackup && backup ? backup.name : ai.name,
    issues,
  };
}

/** Turns outline chapter labels into timed strip marks spread across the explanation beats (hidden on story/payoff/cta). */
export function buildChapters(rawLabels: string[] | undefined, beats: ReelBeat[]): ReelSpec['chapters'] | undefined {
  const labels = (rawLabels ?? []).map(label => String(label ?? '').trim().slice(0, 18).trim()).filter(Boolean).slice(0, 4);
  if (labels.length < 2) return undefined;
  const middle = beats.slice(1, Math.max(1, beats.length - 2)).filter(beat => beat.shots[0]?.scene.kind !== 'story' && beat.shots[0]?.scene.kind !== 'cta');
  if (!middle.length) return undefined;
  const marks: Array<{ index: number; at: string }> = labels.map((_, i) => {
    const pick = Math.min(middle.length - 1, Math.floor((i * middle.length) / labels.length));
    return { index: i, at: `${middle[pick].scenes[0]}@0` };
  }).filter((mark, i, all) => i === 0 || mark.at !== all[i - 1].at);
  if (!marks.length) return undefined;
  const payoff = beats.length >= 2 ? beats[beats.length - 2] : undefined;
  return { labels, ...(payoff && payoff.shots[0]?.scene.kind === 'story' ? { until: `${payoff.scenes[0]}@0` } : {}), marks };
}

/** The plain story or closing layout, used only when the model cannot produce a valid one of these two kinds. */
function fallbackBeat(scenes: [number, number], kind: string, image: string, segments: NarrationSegment[], genre?: string): ReelBeat {
  if (kind === 'cta') return { scenes, shots: [{ scene: { kind: 'cta', kicker: genreOf(genre).ctaKicker, line: genreOf(genre).ctaLineEnglish, followAt: `${scenes[1]}@${Math.max(0, segments[scenes[1]].words.length - 3)}` } }] };
  return { scenes, shots: [{ scene: { kind: 'story', image, focus: { x: 0.5, y: 0.45 }, grade: scenes[0] === 0 ? 'night' : 'warm' } }] };
}
