// Render a scene-kit reel spec on a saved session's narration.
// Usage:
//   npx tsx scripts/kit/render-reel.ts --spec src/modules/kit/examples/whatsapp-offline.reel.json --session <session.json> [--out output/kit/whatsapp]
//     [--check]            validate the spec only (prints every problem, for the director to repair)
//     [--stills=600,1200]  render inspection frames instead of the video
//     [--theme=cartoon]     dark (default), light, cartoon or whiteboard
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { KitCueError, resolveReel, segmentsFromSession } from '../../src/modules/kit/resolve.js';
import { kitBundle } from '../../src/modules/kit/session-kit.js';
import { stageLogos } from '../../src/modules/kit/logos.js';
import { stageRunAudio } from '../../src/modules/render/video-renderer.js';

const arg = (name: string) => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
  ?? (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : undefined);
const specPath = arg('spec');
const sessionPath = arg('session');
if (!specPath || !sessionPath) throw new Error('Pass --spec <reel.json> and --session <session.json>.');
const out = path.resolve(arg('out') ?? path.join('output/kit', path.basename(specPath).replace(/\.reel\.json$|\.json$/, '')));

const spec = JSON.parse(await fs.readFile(specPath, 'utf8'));
const session = JSON.parse(await fs.readFile(sessionPath, 'utf8'));
const segments = segmentsFromSession(session);
let reel;
try {
  reel = resolveReel(spec, segments);
} catch (error) {
  if (error instanceof KitCueError) {
    console.error(error.message);
    process.exit(2);
  }
  throw error;
}
console.log(`Spec OK: ${reel.shots.length} shots, ${(reel.total / 30).toFixed(1)}s`);
if (process.argv.includes('--check')) process.exit(0);

const serveUrl = await kitBundle();
stageRunAudio(serveUrl, session.timeline);
const images: Record<string, string> = {};
await fs.mkdir(path.join(serveUrl, 'public', 'kit'), { recursive: true });
for (const asset of reel.assets) {
  if (!asset.file) throw new Error(`Asset "${asset.id}" has no file yet. Generate it first (prompt: ${asset.prompt?.slice(0, 80)}…).`);
  const name = `${asset.id}${path.extname(asset.file)}`;
  await fs.copyFile(path.resolve(asset.file), path.join(serveUrl, 'public', 'kit', name));
  images[asset.id] = `kit/${name}`;
}
const narration = session.timeline.segments.map((segment: any, index: number) => ({
  src: segment.audioSrc, text: segments[index].words.join(' '), wordFrames: segments[index].wordFrames,
  start: segment.startFrame, duration: segment.durationInFrames,
}));
const logos = stageLogos(spec, path.join(serveUrl, 'public'));
const inputProps = { reel, images, narration, logos, theme: arg('theme') };

await fs.mkdir(out, { recursive: true });
const browser = await openBrowser('chrome');
try {
  const composition = await selectComposition({ serveUrl, id: 'KitReel', inputProps, puppeteerInstance: browser });
  const stills = arg('stills');
  if (stills) {
    await fs.mkdir(path.join(out, 'frames'), { recursive: true });
    for (const frame of stills.split(',').map(Number)) {
      await renderStill({ composition, serveUrl, inputProps, frame, output: path.join(out, 'frames', `f${String(frame).padStart(4, '0')}.jpg`),
        imageFormat: 'jpeg', jpegQuality: 88, puppeteerInstance: browser, isProduction: false });
    }
  } else {
    let last = -1;
    await renderMedia({ composition, serveUrl, inputProps, codec: 'h264', audioCodec: 'aac', concurrency: 6,
      outputLocation: path.join(out, 'reel.mp4'), puppeteerInstance: browser, isProduction: false,
      onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p !== last) { last = p; process.stdout.write(`${p * 10}% `); } } });
  }
  console.log('\ndone', out);
} finally {
  await browser.close({ silent: true });
}
