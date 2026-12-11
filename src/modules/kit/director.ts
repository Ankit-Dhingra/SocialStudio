// Visual director for the scene kit: copy-paste prompts (manual / ChatGPT) and the automatic director (Groq or Gemini).
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { GeminiProvider } from '../ai-script/gemini-provider.js';
import { GroqProvider, GroqRateLimitError } from '../ai-script/groq-provider.js';
import type { ScriptSession } from '../ai-script/master-script-service.js';
import { fullGuide, guideCues, guideImages, guideIntroFor, guideStructure, guideVocabulary, kindGuides } from './guide.js';
import { genreGuide, genreOf } from './genres.js';
import { segmentsFromSession, validateBeat, type NarrationSegment } from './resolve.js';
import { reelBeat, type ReelBeat, type ReelSpec } from './reel-spec.js';
import { manualImagePrompt } from './style.js';

const exampleFile = new URL('../../../examples/kit/whatsapp-offline.reel.json', import.meta.url);
export function exampleSpec(): string {
  const example = JSON.parse(fs.readFileSync(exampleFile, 'utf8'));
  for (const asset of example.assets) delete asset.file;
  return JSON.stringify(example, null, 1);
}

/** The job: everything about this reel the director needs, with numbered spoken words for cues. */
export function directorJob(session: ScriptSession, segments = segmentsFromSession(session as any)) {
  const scenes = session.storyboard.scenes.map((scene, index) => {
    const segment = segments[index];
    return [
      `SCENE ${index} · ${scene.type} · ${(segment.duration / 30).toFixed(1)}s${scene.onScreenText ? ` · on-screen idea: ${scene.onScreenText}` : ''}`,
      `words: ${segment.words.map((word, i) => `${i}:${word}`).join(' ')}`,
    ].join('\n');
  });
  return [
    `GENRE: ${genreOf(session.genre).label}`,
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
      genreGuide(session.genre), kindGuides.chart, kindGuides.compare, kindGuides.stat, kindGuides.timeline, kindGuides.diagram, '# THIS REEL', directorJob(session), task];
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
  return spec.assets.map((asset, index) => ({ id: asset.id, scene: asset.prompt ?? '', prompt: manualImagePrompt(asset.prompt ?? asset.id, { reference: index > 0, theme }) }));
}

/** Files for a ChatGPT Project's sources, so every reel gets the same rules and style. */
export function sourcePack(scriptPrompt: string) {
  return [
    { name: '01-script-master-prompt.md', type: 'text/markdown', body: scriptPrompt },
    { name: '02-visual-director-guide.md', type: 'text/markdown', body: fullGuide() },
    { name: '03-example-reel.json', type: 'application/json', body: exampleSpec() },
    { name: '04-image-style.md', type: 'text/markdown', body: `# Image style for story images\n\n${manualImagePrompt('<scene from the reel spec assets[].prompt>')}\n` },
    { name: 'README.md', type: 'text/markdown', body: `# Behind The Tech ChatGPT Project\n\nAdd these files to the Project's sources.\n\n1. Script: send "TOPIC: … / ANGLE: …" — the master prompt returns the 7-key JSON. Paste it into SocialStudio (Paste Script).\n2. Visuals: in SocialStudio Stage 3 → Manual, click "Copy director prompt (short)". Paste the returned JSON back.\n3. Images: for each image card, click "Copy image prompt", generate in ChatGPT, download, upload to the card, then click on the key prop to set the focus.\n` },
  ];
}

// ------------------------------------------------------------------ automatic director
type Provider = { name: string; json(prompt: string, system: string, maxTokens: number): Promise<string> };
function provider(): Provider {
  const choice = (process.env.REEL_KIT_DIRECTOR_PROVIDER || process.env.REEL_DIRECTOR_PROVIDER || 'groq').toLowerCase();
  if (choice === 'gemini') {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('Set GEMINI_API_KEY for the Gemini visual director.');
    const gemini = new GeminiProvider(key, process.env.REEL_KIT_DIRECTOR_MODEL || 'gemini-2.5-flash');
    return { name: `gemini:${gemini.modelName}`, json: (prompt, system) => gemini.generateJSON(prompt, system, 180_000) };
  }
  const keys = (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || '').split(',').map(key => key.trim()).filter(Boolean);
  if (!keys.length) throw new Error('Set GROQ_API_KEY for the automatic visual director, or use Manual.');
  const groq = new GroqProvider(keys, process.env.REEL_KIT_DIRECTOR_MODEL || 'openai/gpt-oss-120b');
  return {
    name: `groq:${groq.modelName}`,
    json: async (prompt, system, maxTokens) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await groq.generateJSON(prompt, system, 180_000, undefined, { jsonObjectMode: true, maxCompletionTokens: maxTokens, reasoningEffort: 'low' });
        } catch (error) {
          if (!(error instanceof GroqRateLimitError) || attempt >= 5) throw error;
          await sleep(Math.min(65_000, Math.max(5_000, error.retryAfterMs ?? 20_000)));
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
function autoFit(raw: any) {
  for (let round = 0; round < 6; round++) {
    const result = reelBeat.safeParse(raw);
    if (result.success) return raw;
    let changed = false;
    for (const issue of result.error.issues as any[]) {
      const path = issue.path as Array<string | number>;
      // An optional overlay with missing/invalid parts: drop the whole overlay.
      const overlayIndex = path.map((key, i) => typeof key === 'string' && optionalOverlays.has(key) ? i : -1).reduce((a, b) => Math.max(a, b), -1);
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
      const cut = parent[key].slice(0, issue.maximum);
      parent[key] = cut.length < parent[key].length && cut.lastIndexOf(' ') > issue.maximum * 0.6 ? cut.slice(0, cut.lastIndexOf(' ')) : cut;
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
type Outline = { header: ReelSpec['header']; assets: Array<{ id: string; prompt: string }>; chapters?: { labels: string[] };
  beats: Array<{ scenes: [number, number]; kind: string; intent: string }> };

const outlineSystem = (genre?: string) => [guideIntroFor(genre), guideStructure, '## Scene kinds (summary)',
  Object.entries(kindGuides).map(([kind, text]) => `- ${kind}: ${text.split('\n')[0].replace(/^### kind "[^"]+" — /, '')}`).join('\n'), guideImages,
  `## Your task now: the OUTLINE only
Return JSON: { "header": {"series","topic","brand"}, "assets": [{"id":"story","prompt":"..."}], "chapters": {"labels":[...]} (optional),
"beats": [ { "scenes": [first,last], "kind": "story|phone|cards|flow|record|window|chart|compare|stat|timeline|diagram|cta", "intent": "1–3 sentences: what is on screen, which names/values, which words trigger the changes" } ] }
Beats cover every narration scene once, in order, each beat 1–3 scenes (one idea per beat).
First beat = story hook (kind story), last = cta, the one before = story payoff (kind story, same image, warm). In between, use the genre's preferred scene kinds (best first: ${genreOf(genre).scenes.join(', ')}) and vary them: no two beats in a row of the same kind unless the idea continues.
Write each intent concretely: the on-screen names, numbers and values from the script, and which spoken words trigger which change.`].join('\n\n');

function beatSystem(kind: string, genre?: string) {
  return [guideIntroFor(genre), guideCues, kindGuides[kind] ?? '', guideVocabulary,
    'Values written like "≤26" in the reference are LENGTH LIMITS. Never output "≤…" — write real, short Roman-Hinglish/English text from the script.',
    `## Your task now: ONE beat
Return JSON: { "scenes": [first,last], "shots": [ { "scene": { "kind": "${kind}", ... } } ] } — usually one shot. Every cue must use the numbered words of THIS beat's scenes only.`].join('\n\n');
}

export async function runAutomaticDirector(session: ScriptSession, onProgress: (p: DirectorProgress) => void): Promise<{ spec: ReelSpec; model: string; issues: string[] }> {
  const ai = provider();
  const segments = segmentsFromSession(session as any);
  const job = directorJob(session, segments);
  onProgress({ message: `Planning the reel outline (${ai.name})…`, completed: 0, total: 1 });
  let outline: Outline | undefined;
  let outlineError = '';
  for (let attempt = 0; attempt < 3 && !outline; attempt++) {
    try {
      const candidate = parse(await ai.json(`${job}${outlineError ? `\n\nFix: ${outlineError}` : ''}`, outlineSystem(session.genre), 4000)) as Outline;
      let next = 0;
      for (const beat of candidate.beats ?? []) {
        if (beat.scenes?.[0] !== next || beat.scenes[1] < beat.scenes[0] || !kindGuides[beat.kind]) throw new Error(`beat ${JSON.stringify(beat.scenes)} kind ${beat.kind}: beats must cover scenes 0..${segments.length - 1} in order with a known kind.`);
        next = beat.scenes[1] + 1;
      }
      if (next !== segments.length) throw new Error(`beats must end at scene ${segments.length - 1}.`);
      const beats = candidate.beats;
      const tooLong = beats.find(beat => beat.scenes[1] - beat.scenes[0] > 2);
      if (tooLong) throw new Error(`beat ${JSON.stringify(tooLong.scenes)} covers more than 3 scenes; split it (one idea per beat).`);
      if (beats[0].kind !== 'story') throw new Error('the first beat must be the story hook (kind "story").');
      if (beats.at(-1)!.kind !== 'cta') throw new Error('the last beat must be kind "cta" (it covers the CTA scene).');
      if (beats.length > 3 && beats.at(-2)!.kind !== 'story') throw new Error('the beat before the CTA must be the story payoff (kind "story", same image, warm).');
      if (!candidate.assets?.length) throw new Error('add at least one story image asset.');
      outline = candidate;
    } catch (error) { outlineError = (error as Error).message; }
  }
  if (!outline) throw new Error(`The visual director could not plan an outline: ${outlineError}`);
  // Normalise outline fields the beats depend on (header limits, file-safe asset ids, usable prompts).
  const cut = (value: unknown, max: number, fallback: string) => {
    const text = String(value ?? '').trim() || fallback;
    return text.length <= max ? text : (text.slice(0, max).lastIndexOf(' ') > max * 0.5 ? text.slice(0, text.slice(0, max).lastIndexOf(' ')) : text.slice(0, max));
  };
  outline.header = { series: cut(outline.header?.series, 24, genreOf(session.genre).series), topic: cut(outline.header?.topic, 20, cut(session.topic, 20, 'Tech')), brand: 'Behind The Tech' };
  outline.assets = outline.assets.slice(0, 2).map((asset, index) => ({
    id: String(asset.id ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || `story-${index + 1}`,
    prompt: cut(asset.prompt, 1200, `A real-life Indian scene that shows: ${session.storyboard.title}`).padEnd(20, '.'),
  }));

  const assetIds = outline.assets.map(asset => asset.id);
  const beats: ReelBeat[] = [];
  const issues: string[] = [];
  const plan = outline.beats.map((beat, i) => `${i}. scenes ${beat.scenes.join('–')} · ${beat.kind}: ${beat.intent}`).join('\n');
  for (const [index, item] of outline.beats.entries()) {
    onProgress({ message: `Directing beat ${index + 1}/${outline.beats.length} (${item.kind})…`, completed: index, total: outline.beats.length });
    const words = item.scenes[0] === item.scenes[1] ? [item.scenes[0]] : Array.from({ length: item.scenes[1] - item.scenes[0] + 1 }, (_, k) => item.scenes[0] + k);
    const context = [
      `REEL: ${outline.header.topic} · assets: ${outline.assets.map(a => `${a.id} (${a.prompt.slice(0, 120)})`).join('; ')}`,
      `FULL PLAN (for continuity):\n${plan}`,
      `THIS BEAT (#${index}): scenes [${item.scenes.join(', ')}], kind "${item.kind}". Intent: ${item.intent}`,
      ...words.map(scene => `SCENE ${scene} words: ${segments[scene].words.map((word, i) => `${i}:${word}`).join(' ')}`),
    ].join('\n\n');
    let feedback = '';
    let accepted: ReelBeat | undefined;
    let last: string[] = [];
    for (let attempt = 0; attempt < 4 && !accepted; attempt++) {
      try {
        const raw = parse(await ai.json(context + feedback, beatSystem(item.kind, session.genre), 6000));
        const result = validateBeat(autoFit(autoFixReferences({ ...raw, scenes: item.scenes }, assetIds)), assetIds, segments, item.scenes);
        if (result.beat && !result.issues.length) accepted = result.beat;
        else { last = result.issues; feedback = `\n\nYour previous answer failed validation. Fix and return the whole beat:\n- ${result.issues.slice(0, 12).join('\n- ')}`; }
      } catch (error) { last = [(error as Error).message]; feedback = `\n\nReturn valid JSON for the beat. Error: ${(error as Error).message}`; }
    }
    if (!accepted) {
      issues.push(`Beat ${index} (scenes ${item.scenes.join('–')}) used a fallback: ${last.slice(0, 3).join(' | ')}`);
      accepted = fallbackBeat(item.scenes, item.kind, assetIds[0], segments, session.genre);
    }
    beats.push(accepted);
  }
  onProgress({ message: 'Visual plan ready.', completed: outline.beats.length, total: outline.beats.length });
  return { spec: { version: 'kit/1', header: outline.header, assets: outline.assets, beats }, model: ai.name, issues };
}

/** A safe minimal beat when the model cannot produce a valid one; flagged so the user can revise it. */
function fallbackBeat(scenes: [number, number], kind: string, image: string, segments: NarrationSegment[], genre?: string): ReelBeat {
  const first = scenes[0];
  if (kind === 'story') return { scenes, shots: [{ scene: { kind: 'story', image, focus: { x: 0.5, y: 0.45 }, grade: first === 0 ? 'night' : 'warm' } }] };
  if (kind === 'cta') return { scenes, shots: [{ scene: { kind: 'cta', kicker: genreOf(genre).ctaKicker, line: 'Aise hi aur samajhne ke liye', followAt: `${scenes[1]}@${Math.max(0, segments[scenes[1]].words.length - 3)}` } }] };
  return { scenes, shots: [{ scene: { kind: 'cards', title: { text: 'Samjho step by step' },
    items: [{ title: 'Step 1', icon: 'circle-dot', tone: 'cyan', at: `${first}@0` }, { title: 'Step 2', icon: 'circle-dot', tone: 'purple', at: `${first}@${Math.floor(segments[first].words.length / 2)}` }] } }] };
}
