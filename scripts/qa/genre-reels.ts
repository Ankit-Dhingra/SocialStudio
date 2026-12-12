// QA: make one short reel per genre through the same code the app uses (custom script → Sarvam voice →
// automatic director → story images → stills → MP4), without HTTP, sign-in or credits.
// Story images are reused from files on disk (no Cloudflare calls). Test sessions have no user, so they never
// appear in anyone's Library.
// Usage:
//   npx tsx scripts/qa/genre-reels.ts --genre tech [--themes]   one genre (--themes: stills in all 4 looks too)
//   npx tsx scripts/qa/genre-reels.ts --all                     every genre in scripts/qa/genre-scripts.json
//   npx tsx scripts/qa/genre-reels.ts --cleanup                 delete the test sessions and their media
import '../../src/bootstrap/runtime-env.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { masterScriptService } from '../../src/modules/ai-script/master-script-service.js';
import { runAutomaticDirector } from '../../src/modules/kit/director.js';
import type { GenreId } from '../../src/modules/kit/genres.js';
import { missingAssets, renderKitReel, renderKitStills, saveKitAsset } from '../../src/modules/kit/session-kit.js';
import type { ThemeId } from '../../src/modules/kit/themes.js';
import { synthesizeSessionVoice } from '../../src/modules/pipeline/voice-session.js';
import { binaryEnv, remotionBinary } from '../../src/modules/render/ffmpeg-bin.js';

type Case = { theme: ThemeId; script: Record<string, string> };
const cases = JSON.parse(fs.readFileSync(new URL('./genre-scripts.json', import.meta.url), 'utf8')) as Record<GenreId, Case>;
const OUT = path.resolve('output/qa');
const LEDGER = path.join(OUT, 'sessions.json');
const BRAND = 'Behind The Tech';
const THEMES: ThemeId[] = ['dark', 'light', 'cartoon', 'whiteboard'];

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const sessions = (): Record<string, string> => (fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : {});

/** Earlier story images on disk, used round-robin instead of generating new ones. */
function imagePool() {
  const files = [
    ...fs.readdirSync('media/runs').flatMap(dir => {
      const assets = path.join('media/runs', dir, 'kit-assets');
      return fs.existsSync(assets) ? fs.readdirSync(assets).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).map(f => path.join(assets, f)) : [];
    }),
  ];
  if (!files.length) throw new Error('No story images on disk to reuse.');
  return files;
}

function ffmpeg(args: string[]) {
  const bin = remotionBinary('ffmpeg');
  return execFileSync(bin, args, { env: binaryEnv(bin), stdio: ['ignore', 'pipe', 'pipe'] });
}

async function runGenre(genre: GenreId, withThemes: boolean) {
  const item = cases[genre];
  if (!item) throw new Error(`No QA script for genre "${genre}".`);
  const dir = path.join(OUT, genre);
  fs.mkdirSync(dir, { recursive: true });
  const report: Record<string, any> = { genre, theme: item.theme, title: item.script.title, steps: {} };
  const timed = async <T>(step: string, work: () => Promise<T>) => {
    const started = Date.now();
    try { const value = await work(); report.steps[step] = { ok: true, seconds: Math.round((Date.now() - started) / 1000) }; return value; }
    catch (error) { report.steps[step] = { ok: false, seconds: Math.round((Date.now() - started) / 1000), error: (error as Error).message }; throw error; }
  };
  const save = () => fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));

  try {
    console.log(`\n=== ${genre} · ${item.theme} · ${item.script.title}`);
    const session = await timed('script', () => masterScriptService.createCustomSession(item.script, item.script.title, undefined, undefined, undefined,
      { genre, theme: item.theme, brand: BRAND }));
    fs.writeFileSync(LEDGER, JSON.stringify({ ...sessions(), [genre]: session.id }, null, 2));
    report.sessionId = session.id;
    report.scenes = session.storyboard.scenes.length;
    console.log(`  script: ${report.scenes} scenes (${session.id})`);

    await timed('voice', () => synthesizeSessionVoice(session));
    report.voiceSec = Number((session.audioResult.clips.reduce((sum: number, clip: any) => sum + clip.durationMs, 0) / 1000).toFixed(1));
    console.log(`  voice: ${report.voiceSec}s`);

    const director = await timed('director', () => runAutomaticDirector(session, progress => console.log(`  … ${progress.message}`)));
    session.kitVisuals = { source: 'automatic', spec: director.spec, assets: {}, updatedAt: Date.now(), model: director.model, issues: director.issues };
    const shots = director.spec.beats.flatMap(beat => beat.shots) as { scene?: { kind?: string } }[];
    report.director = { model: director.model, issues: director.issues, beats: director.spec.beats.length, shots: shots.length,
      scenes: [...new Set(shots.map(shot => shot.scene?.kind ?? '?'))], images: director.spec.assets.length };
    fs.writeFileSync(path.join(dir, 'spec.json'), JSON.stringify(director.spec, null, 2));
    console.log(`  director: ${director.model}, ${report.director.shots} shots, issues: ${director.issues.length ? director.issues.join(' | ') : 'none'}`);

    const pool = imagePool();
    const missing = missingAssets(session.kitVisuals);
    await timed('images', async () => {
      for (const [index, id] of missing.entries()) await saveKitAsset(session, id, fs.readFileSync(pool[index % pool.length]), 'upload');
    });
    report.images = missing;

    const stills = await timed('stills', () => renderKitStills(session));
    report.stills = stills.length;
    if (withThemes) {
      report.themeStills = {};
      for (const theme of THEMES) {
        session.theme = theme;
        const shots = await renderKitStills(session);
        report.themeStills[theme] = shots.map(still => `remotion/public${still.url}`);
        // Remotion's ffmpeg has no filters for joining images, so keep the first few stills as separate files.
        shots.slice(0, 4).forEach((still, i) => fs.copyFileSync(path.resolve(`remotion/public${still.url}`), path.join(dir, `look-${theme}-${i + 1}.jpg`)));
      }
      session.theme = item.theme;
    }

    const target = path.join(OUT, `${genre}-${item.theme}.mp4`);
    const result = await timed('render', () => renderKitReel(session, target, percent => { if (percent % 25 === 0) process.stdout.write(`${percent}% `); }));
    report.videoSec = Number(result.durationSec.toFixed(1));
    report.lengthMatchesVoice = Math.abs(report.videoSec - report.voiceSec) <= 2.5;
    console.log(`\n  render: ${report.videoSec}s → ${target}`);

    // Eight evenly spaced frames from the finished video, for review.
    for (let i = 0; i < 8; i++) {
      const at = ((i + 0.5) * report.videoSec / 8).toFixed(2);
      ffmpeg(['-y', '-ss', at, '-i', target, '-frames:v', '1', '-vf', 'scale=360:-1', path.join(dir, `frame-${i + 1}.jpg`)]);
    }
    report.ok = true;
  } catch (error) {
    report.ok = false;
    report.error = (error as Error).message;
    console.error(`  FAILED: ${report.error}`);
  }
  save();
  return report;
}

function cleanup() {
  for (const [genre, id] of Object.entries(sessions())) {
    masterScriptService.deleteSession(id);
    for (const target of [`media/runs/${id}`, `remotion/public/audio/runs/${id}`, `dist-remotion/public/audio/runs/${id}`,
      `dist-remotion/audio/runs/${id}`, `remotion/public/kit/${id}`, `media/sessions/${id}.json`]) fs.rmSync(target, { recursive: true, force: true });
    console.log(`removed ${genre} (${id})`);
  }
  fs.rmSync(LEDGER, { force: true });
}

fs.mkdirSync(OUT, { recursive: true });
if (process.argv.includes('--cleanup')) cleanup();
else {
  const genres = process.argv.includes('--all') ? Object.keys(cases) as GenreId[] : [arg('genre') as GenreId];
  if (!genres[0]) throw new Error('Pass --genre <id>, --all or --cleanup.');
  const results = [];
  for (const genre of genres) results.push(await runGenre(genre, process.argv.includes('--themes')));
  console.log('\nSummary:');
  for (const r of results) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.genre}/${r.theme}  voice ${r.voiceSec ?? '-'}s  video ${r.videoSec ?? '-'}s  ${r.error ?? ''}`);
}
process.exit(0);
