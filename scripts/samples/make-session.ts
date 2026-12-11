// Script JSON -> finalized session with voice (Sarvam) and word timings. Usage: npx tsx scripts/samples/make-session.ts <script.json> <session.json> <genre>
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { masterScriptService } from '../../src/modules/ai-script/master-script-service.js';
import { getTTSProvider, synthesizeStoryboardNarration } from '../../src/modules/tts/tts-service.js';
import { buildVideoTimeline } from '../../src/modules/video/timeline.js';

const FFMPEG = path.resolve('node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe');
const scriptFile = process.argv[2]; const outFile = process.argv[3]; const genre = process.argv[4];
const script = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
const created = await masterScriptService.createCustomSession(script, script.title);
const sessionId = created.id;
const session = masterScriptService.finalizeScript(sessionId);
const storyboard = session.storyboard;
console.log(`Session ${sessionId}: ${storyboard.scenes.length} scenes`);
storyboard.scenes.forEach((s, i) => console.log(i, s.type, s.narration));
const chars = storyboard.scenes.reduce((n, s) => n + (s.spokenNarration || s.narration).length, 0);
console.log('Narration chars:', chars);
if (process.argv.includes('--dry')) process.exit(0);

const audioRun = `${sessionId}/${randomUUID()}`;
const runDir = path.resolve('remotion/public/audio/runs', audioRun);
fs.mkdirSync(runDir, { recursive: true });
const provider = getTTSProvider();
console.log('TTS provider:', provider.name);
const audioResult = await synthesizeStoryboardNarration(storyboard, runDir, provider, {});

const mediaAudioDir = path.resolve('media/runs', audioRun, 'audio');
const distDirs = [mediaAudioDir, path.resolve('dist-remotion/public/audio/runs', audioRun), path.resolve('dist-remotion/audio/runs', audioRun)];
for (const d of distDirs) fs.mkdirSync(d, { recursive: true });
for (const clip of audioResult.clips) for (const d of distDirs) fs.copyFileSync(clip.filePath, path.join(d, path.basename(clip.filePath)));

let fullAudioUrl = '';
try {
  const concatListPath = path.join(runDir, 'concat_list.txt');
  fs.writeFileSync(concatListPath, audioResult.clips.map(c => `file '${path.resolve(c.filePath).split(path.sep).join('/')}'`).join('\n'), 'utf8');
  const fullNarrationPath = path.join(runDir, 'full-narration.mp3');
  execFileSync(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', concatListPath, '-c', 'copy', fullNarrationPath]);
  for (const d of distDirs) fs.copyFileSync(fullNarrationPath, path.join(d, 'full-narration.mp3'));
  fullAudioUrl = `/audio/runs/${audioRun}/full-narration.mp3`;
} catch (err) { console.warn('concat warning', err); }

const timeline = buildVideoTimeline(storyboard, audioResult.clips, { fps: 30, audioSrcPrefix: `audio/runs/${audioRun}` });
session.stillPreviews = [];
delete session.visualAssets; delete session.motionPreview; delete session.storyDirections; delete session.voiceoverNeedsRefresh;
session.renderState = { status: 'idle', progress: 0 };
session.audioResult = {
  ...audioResult, fullAudioUrl,
  clips: audioResult.clips.map(c => ({ ...c, durationSec: Number((c.durationMs / 1000).toFixed(2)), url: `/audio/runs/${audioRun}/${path.basename(c.filePath)}` })),
} as any;
session.timeline = timeline;
masterScriptService.updateSession(session);
(session as any).genre = genre;
fs.writeFileSync(outFile, JSON.stringify(session, null, 2));
console.log(`Total ${audioResult.totalDurationSec}s; spoken chars sent: ${audioResult.clips.reduce((n, c) => n + (c.spokenText?.length ?? 0), 0)}`);
for (const c of audioResult.clips) console.log(c.sceneIndex, c.durationMs, (c as any).wordTimestamps?.length, c.spokenText);
