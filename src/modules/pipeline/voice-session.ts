// Voiceover for a reel: synthesise every scene (or only some, reusing the other clips), join them into one
// narration file, build the timeline and store the result on the session. Used by the voice route and by QA scripts.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { binaryEnv, remotionBinary } from '../render/ffmpeg-bin.js';
import { restoreRenderInputs } from '../storage/reel-store.js';
import { defaultLanguage, paceOf, voiceFor } from '../tts/voices.js';
import { getTTSProvider, synthesizeStoryboardNarration } from '../tts/tts-service.js';
import { buildVideoTimeline } from '../video/timeline.js';

/** The script was edited while the voice was being made; the result belongs to an old revision. */
export class ScriptChangedError extends Error {
  constructor() { super('Script changed while synthesizing. Generate audio for the current revision.'); }
}

/** The reel's chosen voice and speed (older reels have none: the defaults apply). */
export function voiceSettings(session: ScriptSession) {
  const language = session.language ?? defaultLanguage;
  return { voice: voiceFor(language, session.voice), pace: paceOf(session.speed), english: language === 'english' };
}

export async function synthesizeSessionVoice(session: ScriptSession, only?: number[]) {
  const storyboard = session.storyboard;
  const audioRun = `${session.id}/${randomUUID()}`;
  console.log(`[Pipeline] Synthesizing audio for session ${session.id}...`);
  const runDir = path.resolve('remotion/public/audio/runs', audioRun);
  fs.mkdirSync(runDir, { recursive: true });

  if (only) await restoreRenderInputs(session);
  const audioResult = await synthesizeStoryboardNarration(storyboard, runDir, getTTSProvider(),
    { ...(only && { only, reuse: session.audioResult.clips }), ...voiceSettings(session) });

  // Copies served from media/runs (the app) and dist-remotion (the render bundle).
  const distDirs = [
    path.resolve('media/runs', audioRun, 'audio'),
    path.resolve('dist-remotion/public/audio/runs', audioRun),
    path.resolve('dist-remotion/audio/runs', audioRun),
  ];
  for (const dir of distDirs) fs.mkdirSync(dir, { recursive: true });
  for (const clip of audioResult.clips) {
    for (const dir of distDirs) fs.copyFileSync(clip.filePath, path.join(dir, path.basename(clip.filePath)));
  }

  // One narration file for the "play all" player.
  let fullAudioUrl = '';
  try {
    const concatListPath = path.join(runDir, 'concat_list.txt');
    fs.writeFileSync(concatListPath, audioResult.clips.map(clip => `file '${path.resolve(clip.filePath).replace(/\\/g, '/')}'`).join('\n'), 'utf8');
    const fullNarrationPath = path.join(runDir, 'full-narration.mp3');
    const ffmpeg = remotionBinary('ffmpeg');
    execFileSync(ffmpeg, ['-y', '-f', 'concat', '-safe', '0', '-i', concatListPath, '-c', 'copy', fullNarrationPath], { env: binaryEnv(ffmpeg) });
    for (const dir of distDirs) fs.copyFileSync(fullNarrationPath, path.join(dir, 'full-narration.mp3'));
    fullAudioUrl = `/audio/runs/${audioRun}/full-narration.mp3`;
  } catch (concatErr) {
    console.warn('[Pipeline] Full narration concat warning:', concatErr);
  }

  const timeline = buildVideoTimeline(storyboard, audioResult.clips, { fps: 30, audioSrcPrefix: `audio/runs/${audioRun}` });

  if (masterScriptService.getSession(session.id)?.storyboard !== storyboard) throw new ScriptChangedError();
  session.stillPreviews = [];
  delete session.visualAssets;
  delete session.motionPreview;
  delete session.storyDirections;
  delete session.voiceoverNeedsRefresh;
  session.renderState = { status: 'idle', progress: 0 };
  session.audioResult = {
    ...audioResult,
    fullAudioUrl,
    clips: audioResult.clips.map(clip => ({
      ...clip,
      durationSec: Number((clip.durationMs / 1000).toFixed(2)),
      url: `/audio/runs/${audioRun}/${path.basename(clip.filePath)}`,
    })),
  };
  session.timeline = timeline;
  session.pendingVoice = only ? (session.pendingVoice ?? []).filter(index => !only.includes(index)) : [];
  return { audioResult: session.audioResult, timeline, fullAudioUrl };
}
