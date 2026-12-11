// Sample run for A1 (story images): one character sheet, then scenes that reuse it as a reference so the
// person stays the same. Compares Gemini image models with Cloudflare Flux. Output: samples/story-images/<model>/.
// Usage: npx tsx --env-file=.env scripts/samples/story-images.ts [gemini|klein|flux-dev ...]
import fs from 'node:fs';
import path from 'node:path';
import { themeImageStyle } from '../../src/modules/kit/themes.js';

const theme = 'cartoon';
const outRoot = path.resolve('samples/story-images');
// v2: the hand-drawn graphic-novel look of the reference reel instead of the glossy cartoon style.
const storybook = process.env.STORY_STYLE === 'storybook';
const storybookStyle = `Style: hand-drawn Indian graphic-novel illustration, like a frame from an indie 2D animated film.
Warm dark-brown ink outlines with slight hand-drawn wobble, textured gouache-like colouring, muted earthy natural palette
(olive, mustard, rust, denim blue, wood browns), soft natural light, detailed lived-in background with real props.
Characters have individual, slightly imperfect faces (glasses, beards, curly hair), natural proportions, candid expressions.
Not glossy, not 3D, not vector, no airbrushed gradients.
Vertical 9:16 frame, characters in the lower two-thirds, no text, letters, numbers or logos anywhere in the image.`;
const style = () => storybook ? storybookStyle : themeImageStyle(theme);

// The character bible: written once, repeated in every prompt, so each image describes the same person.
const rahul = 'Rahul: 26-year-old Indian man, slim, short neat black hair, light stubble, warm brown skin, ' +
  'mustard-yellow hoodie over a white T-shirt, dark blue jeans, white sneakers, black digital watch.';

const shots: Shot[] = [
  { id: '0-character', reference: false,
    scene: `Character sheet of ${rahul} Full body, standing, front view, friendly confident smile, arms relaxed. Plain light background, nothing else in the frame.` },
  ...(storybook ? [
    { id: '1-wide', reference: true,
      scene: `${rahul} Wide shot: evening at a roadside chai stall in an Indian city. Rahul sits on a wooden bench with three friends ` +
        '(Aman: curly hair, round glasses, olive puffer jacket; Neha: long braid, white scarf, mustard sweater; Karan: red beanie, navy jacket). ' +
        'Everyone holds a small glass of chai, steam rising, the stall owner pours tea from a kettle behind them.' },
    // Next "animation frames" of the same shot: only the action changes (like the reference reel's laugh → eat → phone).
    { id: '1b-wide-laugh', reference: true, from: '1-wide',
      scene: 'Same shot a moment later: Aman throws his head back laughing with his eyes shut, Karan laughs and slaps his knee, Neha giggles behind her hand; Rahul sips his chai calmly.' },
    { id: '1c-wide-phone', reference: true, from: '1-wide',
      scene: 'Same shot a moment later: Rahul lifts his phone with one hand and shows the screen to his friends with a calm confident smile; the friends lean in, still grinning.' },
    { id: '2-medium', reference: true,
      scene: `${rahul} Medium shot of Rahul on the bench, holding up his phone to show his friends, explaining with a calm smile; ` +
        'Aman beside him laughs with his head thrown back, Neha grins and points at the phone.' },
    { id: '3-closeup', reference: true,
      scene: `Close-up over-the-shoulder shot: Rahul's hand (black digital watch, mustard-yellow hoodie sleeve) holding a phone; ` +
        'the screen shows a simple blank purple investment app screen with no readable text. Blurred chai stall and friends behind.' },
    { id: '4-payoff', reference: true,
      scene: `${rahul} Twenty years later: Rahul is now 46, visibly older, grey hair at the temples, fuller face, reading glasses pushed up on his head, ` +
        'same style of mustard-yellow hoodie. He sits on a rooftop balcony at golden sunset, smiling, next to a big glass jar overflowing with gold coins and a tall plant.' },
  ] : [
  { id: '1-hook', reference: true,
    scene: `${rahul} Evening on a small rooftop balcony in an Indian city at dusk. He sits on a plastic chair and taps his phone to start a ₹5,000 monthly SIP, ` +
      'a small glass jar with a few coins and a tiny plant on the table beside him. City lights and water tanks behind him.' },
  { id: '2-friends', reference: true,
    scene: `${rahul} At a roadside chai stall with three friends (two men, one woman). The friends laugh and point at his phone, teasing; ` +
      'Rahul stays calm and smiles, holding his chai glass. Steam from the kettle, busy street behind.' },
  { id: '3-payoff', reference: true,
    scene: `${rahul} Twenty years later: the same Rahul, now about 46, grey at the temples, same mustard-yellow hoodie. ` +
      'He sits on the same rooftop balcony at golden sunset, smiling proudly at a big glass jar overflowing with gold coins, a grown plant beside it.' },
  ]),
];

const keep = 'Keep exactly the same person as in the reference image: same face, hairstyle, skin tone, clothes and art style. Only the pose, place and expression change.';
const sameFrame = 'Redraw the reference image as the next moment of the same shot: identical camera angle, framing, background, lighting, art style and people in the same places. Change ONLY what this prompt describes (expressions, hands, what they hold or do).';
type Shot = { id: string; reference: boolean; scene: string; from?: string };
const prompt = (shot: Shot, withReference: boolean) =>
  [shot.scene, style(), withReference ? (shot.from ? sameFrame : keep) : ''].filter(Boolean).join('\n\n');

type Generate = (text: string, reference?: Buffer) => Promise<Buffer>;

async function gemini(model: string): Promise<Generate> {
  return async (text, reference) => {
    const parts: unknown[] = [{ text }];
    if (reference) parts.push({ inlineData: { mimeType: 'image/png', data: reference.toString('base64') } });
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(180_000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '9:16' } } }),
    });
    const json = await response.json() as any;
    const image = json?.candidates?.[0]?.content?.parts?.find((part: any) => part.inlineData)?.inlineData?.data;
    if (!response.ok || !image) throw new Error(`${model} HTTP ${response.status}: ${JSON.stringify(json).slice(0, 300)}`);
    return Buffer.from(image, 'base64');
  };
}

function cloudflare(model: string, acceptsReference: boolean): Generate {
  return async (text, reference) => {
    const form = new FormData();
    form.set('prompt', text);
    form.set('width', '1088');
    form.set('height', '1920');
    if (reference && acceptsReference) form.set('input_image_0', new Blob([new Uint8Array(reference)]), 'reference.png');
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` }, body: form, signal: AbortSignal.timeout(180_000),
    });
    if (response.headers.get('content-type')?.startsWith('image/')) return Buffer.from(await response.arrayBuffer());
    const json = await response.json().catch(() => undefined) as any;
    if (!response.ok || typeof json?.result?.image !== 'string') throw new Error(`${model} HTTP ${response.status}: ${JSON.stringify(json?.errors ?? json).slice(0, 300)}`);
    return Buffer.from(json.result.image, 'base64');
  };
}

const models: Record<string, () => Promise<{ name: string; generate: Generate; reference: boolean }>> = {
  gemini: async () => ({ name: 'gemini-3.1-flash-image', generate: await gemini('gemini-3.1-flash-image'), reference: true }),
  klein: async () => ({ name: '@cf/black-forest-labs/flux-2-klein-9b', generate: cloudflare('@cf/black-forest-labs/flux-2-klein-9b', true), reference: true }),
  'flux-dev': async () => ({ name: '@cf/black-forest-labs/flux-2-dev (current, no reference)', generate: cloudflare('@cf/black-forest-labs/flux-2-dev', false), reference: false }),
};

const chosen = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(models);
for (const key of chosen) {
  const { name, generate, reference } = await models[key]();
  const dir = path.join(outRoot, storybook ? `${key}-storybook` : key);
  fs.mkdirSync(dir, { recursive: true });
  let sheet: Buffer | undefined;
  const made = new Map<string, Buffer>();
  const log: string[] = [`# ${name}`, '', `Theme: ${theme}. Reference image used for scenes: ${reference ? 'yes (0-character)' : 'no'}.`, ''];
  for (const shot of shots) {
    const text = prompt(shot, reference && shot.reference);
    const started = Date.now();
    try {
      const bytes = await generate(text, shot.reference && reference ? (shot.from ? made.get(shot.from) : sheet) : undefined);
      made.set(shot.id, bytes);
      const ext = bytes[0] === 0x89 ? 'png' : 'jpg';
      fs.writeFileSync(path.join(dir, `${shot.id}.${ext}`), bytes);
      if (shot.id === '0-character') sheet = bytes;
      console.log(`${key} ${shot.id}: ok (${((Date.now() - started) / 1000).toFixed(0)}s)`);
      log.push(`## ${shot.id} (${((Date.now() - started) / 1000).toFixed(0)}s)`, '```', text, '```', '');
    } catch (error) {
      console.log(`${key} ${shot.id}: FAILED ${(error as Error).message}`);
      log.push(`## ${shot.id}: failed`, String((error as Error).message), '');
    }
  }
  fs.writeFileSync(path.join(dir, 'prompts.md'), log.join('\n'));
}
