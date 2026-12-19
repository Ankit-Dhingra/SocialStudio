// Scene-kit reel specification: what the visual director (ChatGPT, an API model, or a person) writes.
// The director chooses scene kinds and fills their content. Pixels, geometry and timing math are the kit's job.
//
// Cue format (every `at` / `until` / `doneAt` / `highlightAt` field):
//   "6:message भेजा"   first occurrence of that phrase in scene 6's spoken words
//   "6:message#2"      second occurrence
//   "6@14"             word 14 (0-based) of scene 6
//   any cue + "+8" / "-4"  shift by frames (30 fps)
import { z } from 'zod';
import { isKnownIcon } from './icons.js';

export const cue = z.string().regex(/^\d+(?::.+|@\d+)([+-]\d+)?$/, 'Cue must look like "6:phrase", "6@14" or "6:phrase+8".');
const tone = z.enum(['cyan', 'purple', 'green', 'amber', 'red', 'white']);
// Any Lucide icon name in kebab-case ("piggy-bank", "trending-up", "flask-conical"), or the kit's short names (server, db, phone, gear…).
const icon = z.string().min(1).max(40).refine(isKnownIcon, { message: 'Unknown icon: use a Lucide icon name in kebab-case, e.g. "piggy-bank", "trending-up", "atom", "scroll".' });
// Phone steps accept either a Lucide icon name or a short emoji (including ZWJ emojis).
const stepIcon = z.string().min(1).max(40).refine(val => isKnownIcon(val) || (!/^[\x20-\x7e]+$/.test(val) && val.length <= 12), {
  message: 'Use a valid Lucide icon name in kebab-case or a short emoji.',
});
const short = (max: number) => z.string().min(1).max(max);

const title = z.strictObject({ kicker: short(40).optional(), text: short(48), tone: tone.optional(), at: cue.optional() });

// ---------------------------------------------------------------- story (AI illustration + timed overlays)
export const cameraMoves = ['push', 'pull', 'pan-left', 'pan-right', 'still'] as const;
export const storyEffects = ['steam', 'rain', 'snow', 'dust', 'sparkle', 'fireflies'] as const;
const storyScene = z.strictObject({
  kind: z.literal('story'),
  image: short(120).describe('Image asset id from assets[]'),
  focus: z.strictObject({ x: z.number().min(0.1).max(0.9), y: z.number().min(0.15).max(0.75) })
    .describe('Normalized position of the key prop (phone, car, counter) in the image'),
  grade: z.enum(['night', 'day', 'warm']).optional(),
  zoomAt: cue.optional().describe('Camera pushes into the focus point at this cue'),
  title: z.strictObject({ text: short(26), accent: short(16).optional(), at: cue, until: cue.optional() }).optional(),
  focusChip: z.array(z.strictObject({ text: short(22), tone, at: cue })).max(8).optional()
    .describe('Status chip pinned above the focus prop; each entry replaces the previous one'),
  people: z.strictObject({ names: z.array(short(14)).min(2).max(20), label: short(24).optional(), at: cue, until: cue.optional() }).optional(),
  counter: z.strictObject({ to: z.number().int().positive(), label: short(20), at: cue }).optional(),
  notifications: z.strictObject({ app: short(20), logo: z.string().optional(), at: cue, every: z.number().int().min(3).max(30).optional(),
    items: z.array(z.strictObject({ who: short(24), text: short(40), time: short(16), logo: z.string().optional() })).min(2).max(10),
    remaining: z.strictObject({ from: z.number().int(), to: z.number().int(), label: short(20) }).optional(),
    until: cue.optional() }).optional(),
  question: z.strictObject({ text: short(40), accent: short(20).optional(), at: cue, until: cue.optional() }).optional(),
  card: z.strictObject({ who: short(24), text: short(40), time: short(16).optional(), altTime: short(24).optional(), at: cue,
    highlightAt: cue.optional() }).optional(),
  takeaways: z.strictObject({ title: title, items: z.array(z.strictObject({ text: short(40), icon: icon.optional(), tone, at: cue })).min(2).max(5),
    note: z.strictObject({ text: short(48), at: cue }).optional() }).optional(),
  shake: cue.optional(),
  // Motion comic: more poses of the same scene (same people, made from the character sheet), cut in on spoken words.
  poses: z.array(z.strictObject({
    image: short(120).describe('Image asset id: another pose or camera angle of the same scene'),
    at: cue.describe('Cut to this pose on this word'),
    focus: z.strictObject({ x: z.number().min(0.1).max(0.9), y: z.number().min(0.15).max(0.75) }).optional(),
    frame: z.enum(['wide', 'medium', 'close']).optional().describe('Camera framing on the image; default wide'),
    move: z.enum(cameraMoves).optional().describe('Camera move while this pose is on screen; default push'),
    fx: z.array(z.enum(storyEffects)).max(2).optional().describe('Atmosphere for this pose; default: the scene fx'),
  })).max(5).optional(),
  frame: z.enum(['wide', 'medium', 'close']).optional().describe('Camera framing for the first image; default wide'),
  move: z.enum(cameraMoves).optional().describe('Camera move for the first image; default push'),
  fx: z.array(z.enum(storyEffects)).max(2).optional().describe('Moving atmosphere drawn over the image'),
});

// ---------------------------------------------------------------- phone (device screen + side panel)
const phoneScene = z.strictObject({
  kind: z.literal('phone'),
  title,
  app: z.strictObject({ name: short(20), logo: z.string().optional() }),
  screen: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('steps'), counter: z.strictObject({ to: z.number().int(), label: short(12), at: cue }).optional(),
      items: z.array(z.strictObject({ label: short(26), icon: stepIcon.optional(), tag: short(14).optional(), tone, at: cue })).min(1).max(5),
      result: z.strictObject({ text: short(32), tone, at: cue }).optional() }),
    z.strictObject({ type: z.literal('chat'), title: short(16).optional(),
      items: z.array(z.strictObject({ who: short(16), text: short(28), time: short(14), logo: z.string().optional() })).min(1).max(6),
      highlightAt: cue.optional(), flip: z.strictObject({ to: short(14), at: cue, tone }).optional() }),
    z.strictObject({ type: z.literal('summary'),
      heroLabel: short(18).optional(), heroValue: short(22), heroTone: tone.optional(),
      change: z.strictObject({ to: short(22), tone, at: cue }).optional(),
      items: z.array(z.strictObject({ label: short(26), value: short(22), icon: icon.optional(), tone: tone.optional(), at: cue, strikeAt: cue.optional() })).min(1).max(5),
      status: z.strictObject({ text: short(22), tone, at: cue }).optional() }),
  ]),
  side: z.strictObject({
    heading: short(24).optional(), at: cue.optional(),
    gauges: z.array(z.strictObject({ label: short(14), from: z.number().min(0).max(100), to: z.number().min(0).max(100), at: cue })).max(3).optional(),
    alert: z.strictObject({ text: short(20), sub: short(48).optional(), at: cue, shake: z.boolean().optional() }).optional(),
  }).optional(),
  notes: z.array(z.strictObject({ text: short(36), tone, solid: z.boolean().optional(), at: cue, until: cue.optional() })).max(3).optional(),
  rainAt: cue.optional().describe('Packets pour into the phone starting at this cue'),
});

// ---------------------------------------------------------------- cards (numbered principles / steps)
const cardsScene = z.strictObject({
  kind: z.literal('cards'),
  title,
  items: z.array(z.strictObject({ title: short(28), icon: icon.optional(), tone, at: cue, note: short(32).optional(), doneAt: cue.optional() })).min(2).max(4),
});

// ---------------------------------------------------------------- flow (nodes, routes, glowing packets, states, ledgers)
export const nodeKinds = ['person', 'service', 'store', 'device'] as const;
const nodeKind = z.enum(nodeKinds);
/** How a "store" node is drawn: cylinder = database (tech); the others suit money, science, history and facts. */
export const storeLooks = ['cylinder', 'jar', 'piggy', 'wallet', 'bank', 'vault', 'book', 'beaker', 'globe', 'box'] as const;
const flowEvent = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('packet'), from: short(20), to: short(20), at: cue, until: cue.optional(), label: short(18).optional(),
    tone: tone.optional(), lock: z.boolean().optional(), count: z.number().int().min(1).max(20).optional(),
    every: z.number().int().min(2).max(30).optional(), fail: z.boolean().optional().describe('Stops halfway and turns red'),
    holdUntil: cue.optional() }),
  z.strictObject({ type: z.literal('state'), node: short(20), state: z.enum(['idle', 'active', 'processing', 'success', 'warning', 'error']),
    sub: short(34).optional(), at: cue }),
  z.strictObject({ type: z.literal('count'), node: short(20), from: z.number().int().optional(), to: z.number().int(), at: cue, until: cue.optional() }),
  z.strictObject({ type: z.literal('badge'), node: short(20), text: short(26), tone, at: cue, until: cue.optional() }),
  z.strictObject({ type: z.literal('break'), from: short(20), to: short(20), at: cue, until: cue.optional() }),
  z.strictObject({ type: z.literal('note'), text: short(36), tone, solid: z.boolean().optional(), place: z.enum(['bottom', 'left']).optional(),
    sub: short(40).optional(), strike: z.boolean().optional(), at: cue, until: cue.optional() }),
  z.strictObject({ type: z.literal('tag'), node: short(20), text: short(24), tone: tone.optional(), lock: z.boolean().optional(), at: cue, until: cue.optional() }),
]);
const flowScene = z.strictObject({
  kind: z.literal('flow'),
  titles: z.array(title.extend({ at: cue.optional() })).min(1).max(4).describe('A later title replaces the earlier one at its cue'),
  frame: z.enum(['none', 'phone']).optional().describe('phone = the whole flow happens inside the user device'),
  nodes: z.array(z.strictObject({
    id: short(20), kind: nodeKind, label: short(26), sub: short(30).optional(), logo: z.string().optional(), icon: icon.optional(),
    look: z.enum(storeLooks).optional().describe('store nodes only: how the container is drawn'),
    col: z.number().int().min(0).max(1), row: z.number().int().min(0).max(2), at: cue.optional(),
  })).min(1).max(5),
  links: z.array(z.strictObject({ from: short(20), to: short(20), at: cue.optional(), twoWay: z.boolean().optional() })).max(6),
  ticker: z.array(z.strictObject({ text: short(16), tone, at: cue })).max(8).optional().describe('Clock / day chip at top right'),
  lists: z.array(z.strictObject({ title: short(28), at: cue.optional(),
    rows: z.array(z.strictObject({ id: short(12), at: cue.optional(), states: z.array(z.strictObject({ text: short(12), tone, at: cue })).min(1).max(4) })).min(1).max(4),
  })).max(2).optional().describe('Status ledgers in the right column (use only col 0 nodes when present)'),
  events: z.array(flowEvent).max(40),
});

// ---------------------------------------------------------------- record (one object's fields + timeline)
const recordScene = z.strictObject({
  kind: z.literal('record'),
  title,
  header: z.strictObject({ who: short(20), text: short(32), logo: z.string().optional() }),
  fields: z.array(z.strictObject({ key: short(16), value: short(28), tone, at: cue.optional(), lockAt: cue.optional(), strikeAt: cue.optional() })).min(1).max(5),
  timeline: z.strictObject({ from: short(10), to: short(10), note: short(20).optional(), at: cue, endAt: cue }).optional(),
  note: z.strictObject({ text: short(36), tone, at: cue }).optional(),
});

// ---------------------------------------------------------------- window (only a slice of a big dataset is processed)
const windowScene = z.strictObject({
  kind: z.literal('window'),
  title,
  store: short(20), total: short(10), visible: z.number().int().min(2).max(10), at: cue,
  label: short(22),
  gauge: z.strictObject({ label: short(12), from: z.number(), to: z.number(), at: cue }).optional(),
  teaser: z.strictObject({ text: short(24), emoji: short(4).optional(), at: cue }).optional(),
});

// ---------------------------------------------------------------- cta
const ctaScene = z.strictObject({
  kind: z.literal('cta'),
  kicker: short(32).optional(), line: short(40), lineAt: cue.optional(), followAt: cue,
});

// ---------------------------------------------------------------- chart (growth or comparison over time)
const chartScene = z.strictObject({
  kind: z.literal('chart'),
  title,
  type: z.enum(['line', 'bar']),
  unit: short(6).optional().describe('Shown before values, e.g. "₹"'),
  suffix: short(8).optional().describe('Shown after values, e.g. " lakh", "%"'),
  labels: z.array(short(8)).min(2).max(12).describe('x-axis labels, one per value'),
  series: z.array(z.strictObject({ label: short(18), tone, values: z.array(z.number()).min(2).max(12) })).min(1).max(2),
  at: cue.describe('Drawing starts'), until: cue.optional().describe('Drawing finishes'),
  marks: z.array(z.strictObject({ index: z.number().int().min(0).max(11), series: z.number().int().min(0).max(1).optional(), text: short(22), tone: tone.optional(), at: cue })).max(3).optional(),
  note: z.strictObject({ text: short(36), tone, at: cue }).optional(),
});

// ---------------------------------------------------------------- compare (A vs B)
const compareSide = z.strictObject({ label: short(18), value: short(22), sub: short(28).optional(), amount: z.number().nonnegative().optional(),
  icon: icon.optional(), logo: z.string().optional(), tone, at: cue });
const compareScene = z.strictObject({
  kind: z.literal('compare'),
  title,
  left: compareSide, right: compareSide,
  verdict: z.strictObject({ text: short(32), tone, at: cue }).optional(),
});

// ---------------------------------------------------------------- stat (one big number)
const statScene = z.strictObject({
  kind: z.literal('stat'),
  kicker: short(32).optional(),
  value: z.number(), decimals: z.number().int().min(0).max(2).optional(),
  prefix: short(4).optional(), suffix: short(10).optional(),
  label: short(40), icon: icon.optional(), tone: tone.optional(),
  at: cue, until: cue.optional().describe('Count-up finishes'),
  context: z.array(z.strictObject({ text: short(40), tone: tone.optional(), at: cue })).max(3).optional(),
});

// ---------------------------------------------------------------- timeline (dates in order)
const timelineScene = z.strictObject({
  kind: z.literal('timeline'),
  title,
  items: z.array(z.strictObject({ when: short(10), text: short(28), sub: short(36).optional(), icon: icon.optional(), tone, at: cue })).min(2).max(5),
});

// ---------------------------------------------------------------- diagram (a thing and its labelled parts)
const diagramScene = z.strictObject({
  kind: z.literal('diagram'),
  title,
  center: z.strictObject({ label: short(20), sub: short(24).optional(), icon: icon.optional(), logo: z.string().optional(), tone: tone.optional(), at: cue.optional() }),
  parts: z.array(z.strictObject({ label: short(26), sub: short(34).optional(), icon: icon.optional(), tone, at: cue })).min(2).max(6),
  note: z.strictObject({ text: short(36), tone, at: cue }).optional(),
});

// ---------------------------------------------------------------- list (ranked / top-N / checklist reveal)
const listScene = z.strictObject({
  kind: z.literal('list'),
  title,
  numbered: z.boolean().optional().describe('true = 1, 2, 3 rank badges; false/omit = icon or check badges'),
  items: z.array(z.strictObject({
    label: short(34), sub: short(32).optional(), value: short(18).optional().describe('Short right-side badge, e.g. "3×", "₹500", "1853"'),
    icon: icon.optional(), logo: z.string().optional(), tone, at: cue, highlightAt: cue.optional(),
  })).min(2).max(6),
  note: z.strictObject({ text: short(36), tone, at: cue }).optional(),
});

// ---------------------------------------------------------------- calc (step-by-step math / logic breakdown)
const calcScene = z.strictObject({
  kind: z.literal('calc'),
  title,
  steps: z.array(z.strictObject({
    op: z.enum(['+', '-', '×', '÷', '→']).optional().describe('Operator shown before this row (omit on first row)'),
    label: short(24), value: short(16), sub: short(28).optional(), icon: icon.optional(), tone: tone.optional(), at: cue,
  })).min(2).max(5),
  result: z.strictObject({ label: short(22), value: short(18), sub: short(32).optional(), tone, at: cue }),
  note: z.strictObject({ text: short(36), tone, at: cue }).optional(),
});

export const sceneSpec = z.discriminatedUnion('kind', [storyScene, phoneScene, cardsScene, flowScene, recordScene, windowScene, ctaScene,
  chartScene, compareScene, statScene, timelineScene, diagramScene, listScene, calcScene]);

export const reelBeat = z.strictObject({
  scenes: z.tuple([z.number().int().min(0), z.number().int().min(0)]).describe('[first, last] narration scene covered, inclusive'),
  shots: z.array(z.strictObject({ at: cue.optional().describe('Cut to this shot at the cue; omit for the first shot'), scene: sceneSpec }))
    .min(1).max(3),
});

export const reelSpec = z.strictObject({
  version: z.literal('kit/1'),
  header: z.strictObject({ series: short(24), topic: short(20), brand: short(24) }),
  assets: z.array(z.strictObject({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'Asset id: lowercase letters, digits and dashes.'),
    prompt: z.string().min(20).max(1200).optional(),
    file: z.string().optional(),
    role: z.enum(['character', 'scene']).optional().describe('character = a character sheet (never shown), used as the reference for scene images'),
    reference: z.string().optional().describe('Asset id this image is drawn from: a character sheet (new pose), or another story image (same frame, only the action changes)'),
    place: z.literal('new').optional().describe('Drawn from the reference for the people and style only: the moment happens somewhere else (or years later)'),
  })).max(10)
    .describe('Story images. prompt = image-generation prompt (scene only; the channel style is added automatically)'),
  chapters: z.strictObject({ labels: z.array(short(18)).min(2).max(4), until: cue.optional(),
    marks: z.array(z.strictObject({ index: z.number().int().min(-1).max(3), at: cue })).min(1)
      .describe('From each cue the strip highlights labels[index]; -1 shows the strip with nothing highlighted') }).optional(),
  beats: z.array(reelBeat).min(1),
});

export type ReelSpec = z.infer<typeof reelSpec>;
export type SceneSpec = z.infer<typeof sceneSpec>;
export type ReelBeat = z.infer<typeof reelBeat>;
