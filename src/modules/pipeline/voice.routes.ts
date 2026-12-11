// /api/pipeline: voiceover for a reel (all scenes or only edited ones) and the shared pronunciation list.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { masterScriptService } from '../ai-script/master-script-service.js';
import { binaryEnv, remotionBinary } from '../render/ffmpeg-bin.js';
import { restoreRenderInputs } from '../storage/reel-store.js';
import { loadPronunciations, riskyWords, suggestPronunciation, upsertPronunciations } from '../tts/pronunciations.js';
import { getTTSProvider, synthesizeStoryboardNarration } from '../tts/tts-service.js';
import { buildVideoTimeline } from '../video/timeline.js';
import { persistPipelineSession } from './session-access.js';
import { studioWork } from './work-limit.js';

export function voiceRouter() {
  const router = express.Router();

  // 6. Voiceover synthesis with Sarvam AI (strictly on-demand to protect credits)
  router.post('/audio/synthesize', studioWork(async (req, res) => {
    const { sessionId, spokenNarration, sceneIndices } = req.body;
    if (!sessionId) {
      return res.status(400).json({ error: 'sessionId is required.' });
    }

    const session = masterScriptService.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    // Optional: re-voice only these scenes (e.g. after a pronunciation fix) and reuse every other clip.
    const only = Array.isArray(sceneIndices) && session.audioResult?.clips?.length === session.storyboard.scenes.length
      ? sceneIndices.filter((index: unknown) => Number.isInteger(index) && (index as number) >= 0 && (index as number) < session.storyboard.scenes.length) as number[]
      : undefined;
    if (Array.isArray(sceneIndices) && !only?.length) {
      return res.status(400).json({ error: 'Choose existing scenes to re-voice (a full voiceover must exist first).' });
    }
    if (!session.finalized) {
      return res.status(409).json({ error: 'Finalize the script before creating voiceover.' });
    }

    if (spokenNarration !== undefined && (
      !Array.isArray(spokenNarration) ||
      spokenNarration.length !== session.storyboard.scenes.length ||
      spokenNarration.some(value => typeof value !== 'string' || value.length > 2500)
    )) {
      return res.status(400).json({ error: 'Voice text must contain one entry per scene, up to 2500 characters each.' });
    }

    const storyboard = session.storyboard;
    if (spokenNarration?.some((value: string, index: number) =>
      value.trim() !== (storyboard.scenes[index].spokenNarration?.trim() || '')
    )) {
      return res.status(409).json({ error: 'Save and finalize narration edits before creating voiceover.' });
    }
    const audioRun = `${sessionId}/${randomUUID()}`;
    try {
      console.log(`[Pipeline] Synthesizing audio for session ${sessionId}...`);
      const runDir = path.resolve('remotion/public/audio/runs', audioRun);
      if (!fs.existsSync(runDir)) {
        fs.mkdirSync(runDir, { recursive: true });
      }

      const ttsProvider = getTTSProvider();
      if (only) await restoreRenderInputs(session);
      const audioResult = await synthesizeStoryboardNarration(storyboard, runDir, ttsProvider,
        only ? { only, reuse: session.audioResult.clips } : {});

      // Copy to media runs and dist-remotion so all clients can serve it
      const mediaAudioDir = path.resolve('media/runs', audioRun, 'audio');
      const distDirs = [
        mediaAudioDir,
        path.resolve('dist-remotion/public/audio/runs', audioRun),
        path.resolve('dist-remotion/audio/runs', audioRun),
      ];
      for (const d of distDirs) {
        if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
      }

      for (const clip of audioResult.clips) {
        for (const d of distDirs) {
          fs.copyFileSync(clip.filePath, path.join(d, path.basename(clip.filePath)));
        }
      }

      // Concatenate into full narration mp3
      let fullAudioUrl = '';
      try {
        const concatListPath = path.join(runDir, 'concat_list.txt');
        const lines = audioResult.clips.map((c) => `file '${path.resolve(c.filePath).replace(/\\/g, '/')}'`);
        fs.writeFileSync(concatListPath, lines.join('\n'), 'utf8');

        const fullNarrationPath = path.join(runDir, 'full-narration.mp3');
        const ffmpeg = remotionBinary('ffmpeg');
        execFileSync(ffmpeg, [
          '-y',
          '-f', 'concat',
          '-safe', '0',
          '-i', concatListPath,
          '-c', 'copy',
          fullNarrationPath,
        ], { env: binaryEnv(ffmpeg) });

        for (const d of distDirs) {
          fs.copyFileSync(fullNarrationPath, path.join(d, 'full-narration.mp3'));
        }
        fullAudioUrl = `/audio/runs/${audioRun}/full-narration.mp3`;
      } catch (concatErr) {
        console.warn('[Pipeline] Full narration concat warning:', concatErr);
      }

      // Build timeline
      const timeline = buildVideoTimeline(storyboard, audioResult.clips, {
        fps: 30,
        audioSrcPrefix: `audio/runs/${audioRun}`,
      });

      // Update session
      if (masterScriptService.getSession(sessionId)?.storyboard !== storyboard) return res.status(409).json({error: 'Script changed while synthesizing. Generate audio for the current revision.'});
      session.stillPreviews = [];
      delete session.visualAssets;
      delete session.motionPreview;
      delete session.storyDirections;
      delete session.voiceoverNeedsRefresh;
      session.renderState = {status: 'idle', progress: 0};
      session.audioResult = {
        ...audioResult,
        fullAudioUrl,
        clips: audioResult.clips.map((c) => ({
          ...c,
          durationSec: Number((c.durationMs / 1000).toFixed(2)),
          url: `/audio/runs/${audioRun}/${path.basename(c.filePath)}`,
        })),
      };
      session.timeline = timeline;
      session.pendingVoice = only ? (session.pendingVoice ?? []).filter(index => !only.includes(index)) : [];
      await persistPipelineSession(session);

      res.json({
        ok: true,
        audioResult: session.audioResult,
        timeline,
        fullAudioUrl,
      });
    } catch (err: any) {
      console.error(`[Pipeline Audio Synthesis Error]:`, err);
      res.status(500).json({ error: err.message });
    }
  }));

  // Pronunciation list: words the voice may misread, decided once and reused for every reel.
  router.get('/pronunciations/:sessionId', async (req, res) => {
    const session = masterScriptService.getSession(req.params.sessionId);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    const words = riskyWords(session.storyboard.scenes.map(scene => scene.spokenNarration || scene.narration));
    const suggestions = await Promise.all(words.filter(word => word.status === 'new').slice(0, 20)
      .map(async word => [word.word, await suggestPronunciation(word.word)] as const));
    const suggested = new Map(suggestions);
    res.json({ words: words.map(word => ({ ...word, suggestion: suggested.get(word.word) ?? '' })), saved: loadPronunciations() });
  });

  router.post('/pronunciations', (req, res) => {
    const updates = req.body?.updates;
    if (!Array.isArray(updates) || updates.length > 100 || updates.some((update: any) => typeof update?.word !== 'string'
      || (update.say !== undefined && typeof update.say !== 'string'))) {
      return res.status(400).json({ error: 'Send updates as [{ word, say? , keep? }].' });
    }
    res.json({ saved: upsertPronunciations(updates) });
  });

  return router;
}
