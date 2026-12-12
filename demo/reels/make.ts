// Landing-page demo reels: hand-written script + hand-written scene-kit plan, voiced and rendered by the studio's own engine.
// No AI model writes anything here; only the voice (TTS_PROVIDER) and story images (Cloudflare) are generated.
// Sessions have no user, so they never show up in anyone's Library.
//
//   npx tsx demo/reels/make.ts --id whatsapp --voice      script.json → session → voiceover; prints the numbered words for cues
//   npx tsx demo/reels/make.ts --id whatsapp --words      print the numbered words again
//   npx tsx demo/reels/make.ts --id whatsapp --check      validate <id>.reel.json against the voiceover
//   npx tsx demo/reels/make.ts --id whatsapp --images     make missing story images (reuses demo/reels/<id>/images/* when present)
//   npx tsx demo/reels/make.ts --id whatsapp --stills     render inspection stills to output/demo/<id>/stills
//   npx tsx demo/reels/make.ts --id whatsapp --render     final MP4 → output/demo/<id>/<id>.mp4 and the web copy + poster in dashboard/public/demos
//   npx tsx demo/reels/make.ts --cleanup             delete the demo sessions and their media (keeps demo/reels and the web copies)
import '../../src/bootstrap/runtime-env.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { masterScriptService } from '../../src/modules/ai-script/master-script-service.js';
import { lineWords, spokenKeys } from '../../src/modules/ai-script/script-versions.js';
import { generateKitAsset, missingAssets, renderKitReel, renderKitStills, resolveForSession, saveKitAsset } from '../../src/modules/kit/session-kit.js';
import { segmentsFromSession } from '../../src/modules/kit/resolve.js';
import { synthesizeSessionVoice } from '../../src/modules/pipeline/voice-session.js';
import { binaryEnv, remotionBinary } from '../../src/modules/render/ffmpeg-bin.js';

const ROOT = path.resolve('demo/reels');
const OUT = path.resolve('output/demo');
const LEDGER = path.join(OUT, 'sessions.json');
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const has = (name: string) => process.argv.includes(`--${name}`);
const ledger = (): Record<string, string> => (fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : {});

function ffmpeg(args: string[]) {
  const bin = remotionBinary('ffmpeg');
  return execFileSync(bin, args, { env: binaryEnv(bin), stdio: ['ignore', 'pipe', 'pipe'] });
}

type Demo = { theme: 'dark' | 'light' | 'cartoon' | 'whiteboard'; genre: 'tech' | 'finance'; brand: string; script: Record<string, any> };

function load(id: string) {
  const dir = path.join(ROOT, id);
  const demo = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8')) as Demo;
  return { dir, demo };
}

function session(id: string) {
  const sessionId = ledger()[id];
  const found = sessionId && masterScriptService.getSession(sessionId);
  if (!found) throw new Error(`No session for "${id}" yet. Run --voice first.`);
  return found;
}

function printWords(id: string) {
  const s = session(id);
  const lines = segmentsFromSession(s as any).map((segment, i) =>
    `S${i} (${(segment.duration / 30).toFixed(1)}s): ${segment.words.map((w, k) => `${k}:${w}`).join(' ')}`);
  const text = lines.join('\n');
  fs.mkdirSync(path.join(OUT, id), { recursive: true });
  fs.writeFileSync(path.join(OUT, id, 'words.txt'), text);
  console.log(text);
  console.log(`total ${(s.timeline.segments.reduce((sum: number, seg: any) => sum + seg.durationInFrames, 0) / 30).toFixed(1)}s`);
}

/** Every spoken block must have a Roman twin with the same number of words, or captions fall back to a converter. */
function checkScript(script: Record<string, any>) {
  const problems = spokenKeys.filter(key => script[key]).flatMap(key => {
    const a = lineWords(script[key]).length;
    const b = lineWords(script.roman?.[key] ?? '').length;
    return a === b ? [] : [`${key}: ${a} Devanagari words vs ${b} Roman words`];
  });
  if (problems.length) throw new Error(`Script blocks don't line up:\n  ${problems.join('\n  ')}`);
}

async function voice(id: string) {
  const { demo } = load(id);
  checkScript(demo.script);
  const s = await masterScriptService.createCustomSession(structuredClone(demo.script), demo.script.title, ledger()[id], undefined, undefined,
    { genre: demo.genre, theme: demo.theme, brand: demo.brand });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LEDGER, JSON.stringify({ ...ledger(), [id]: s.id }, null, 2));
  await synthesizeSessionVoice(s);
  masterScriptService.updateSession(s, true);
  console.log(`session ${s.id}: ${s.storyboard.scenes.length} scenes`);
  printWords(id);
}

function attachSpec(id: string) {
  const { dir } = load(id);
  const s = session(id);
  const spec = JSON.parse(fs.readFileSync(path.join(dir, `${id}.reel.json`), 'utf8'));
  const assets = s.kitVisuals?.assets ?? {};
  // Keep images already made for asset ids that are still in the plan.
  const kept = Object.fromEntries(Object.entries(assets).filter(([key]) => spec.assets.some((asset: any) => asset.id === key)));
  s.kitVisuals = { source: 'manual', spec, assets: kept, updatedAt: Date.now() };
  const reel = resolveForSession(s, spec, kept);
  masterScriptService.updateSession(s, true);
  console.log(`spec OK: ${reel.shots.length} shots, ${(reel.total / 30).toFixed(1)}s`);
  return s;
}

async function images(id: string) {
  const { dir } = load(id);
  const s = attachSpec(id);
  const imageDir = path.join(dir, 'images');
  fs.mkdirSync(imageDir, { recursive: true });
  const saved = (asset: string) => fs.readdirSync(imageDir).find(file => file.replace(/\.[^.]+$/, '') === asset);
  // Order matters: character sheets first, then poses drawn from them, then variants drawn from poses.
  const order = (assetId: string) => {
    const asset = s.kitVisuals!.spec.assets.find(item => item.id === assetId)!;
    if (asset.role === 'character') return 0;
    const ref = s.kitVisuals!.spec.assets.find(item => item.id === asset.reference);
    return ref && ref.role !== 'character' ? 2 : 1;
  };
  for (const assetId of missingAssets(s.kitVisuals!).sort((a, b) => order(a) - order(b))) {
    const file = saved(assetId);
    if (file) {
      await saveKitAsset(s, assetId, fs.readFileSync(path.join(imageDir, file)), 'upload');
      console.log(`  ${assetId}: reused ${file}`);
    } else {
      console.log(`  ${assetId}: generating…`);
      await generateKitAsset(s, assetId);
      const url = s.kitVisuals!.assets[assetId].url!;
      fs.copyFileSync(path.resolve(url.replace(/^\//, '')), path.join(imageDir, `${assetId}${path.extname(url)}`));
      console.log(`  ${assetId}: made`);
    }
    masterScriptService.updateSession(s, true);
  }
}

async function stills(id: string) {
  const s = attachSpec(id);
  const list = await renderKitStills(s);
  const dir = path.join(OUT, id, 'stills');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const still of list) {
    const name = `${String(still.shot + 1).padStart(2, '0')}-${still.label.replace(/[^a-z0-9]+/gi, '-')}-f${still.frame}.jpg`;
    ffmpeg(['-y', '-i', path.resolve(`remotion/public${still.url}`), '-vf', 'scale=540:-1', path.join(dir, name)]);
    console.log(`  ${name}`);
  }
}

async function render(id: string) {
  const s = attachSpec(id);
  const master = path.join(OUT, id, `${id}.mp4`);
  const result = await renderKitReel(s, master, percent => { if (percent % 20 === 0) process.stdout.write(`${percent}% `); });
  console.log(`\nmaster ${result.durationSec.toFixed(1)}s → ${master}`);
  const web = path.resolve('dashboard/public/demos', `${id}.mp4`);
  const crf = arg('crf') ?? '27';
  ffmpeg(['-y', '-i', master, '-vf', 'scale=720:1280:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', web]);
  const posterAt = arg('poster') ?? '1.2';
  ffmpeg(['-y', '-ss', posterAt, '-i', master, '-frames:v', '1', '-vf', 'scale=720:1280', '-q:v', '3', path.resolve('dashboard/public/demos', `${id}.jpg`)]);
  // Eight frames across the finished video, for review.
  for (let i = 0; i < 8; i++) {
    ffmpeg(['-y', '-ss', ((i + 0.5) * result.durationSec / 8).toFixed(2), '-i', master, '-frames:v', '1', '-vf', 'scale=360:-1', path.join(OUT, id, `frame-${i + 1}.jpg`)]);
  }
  console.log(`web ${(fs.statSync(web).size / 1e6).toFixed(2)} MB → ${web}`);
}

function cleanup() {
  for (const [id, sessionId] of Object.entries(ledger())) {
    masterScriptService.deleteSession(sessionId);
    for (const target of [`media/runs/${sessionId}`, `remotion/public/audio/runs/${sessionId}`, `dist-remotion/public/audio/runs/${sessionId}`,
      `dist-remotion/audio/runs/${sessionId}`, `remotion/public/kit/${sessionId}`, `remotion/public/previews/${sessionId}`, `media/sessions/${sessionId}.json`,
      `media/kit-bundle/public/kit/${sessionId}`]) fs.rmSync(target, { recursive: true, force: true });
    console.log(`removed ${id} (${sessionId})`);
  }
  fs.rmSync(LEDGER, { force: true });
}

if (has('cleanup')) cleanup();
else {
  const id = arg('id');
  if (!id) throw new Error('Pass --id <reel> (a folder in demo/reels, e.g. whatsapp) or --cleanup.');
  if (has('voice')) await voice(id);
  if (has('words')) printWords(id);
  if (has('check')) attachSpec(id);
  if (has('images')) await images(id);
  if (has('stills')) await stills(id);
  if (has('render')) await render(id);
}
process.exit(0);
