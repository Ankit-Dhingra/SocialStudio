// /api/pipeline: voiceover for a reel (all scenes or only edited ones) and the shared pronunciation list.
import express from 'express';
import { masterScriptService } from '../ai-script/master-script-service.js';
import { loadPronunciations, riskyWords, suggestPronunciation, upsertPronunciations } from '../tts/pronunciations.js';
import { persistPipelineSession } from './session-access.js';
import { ScriptChangedError, synthesizeSessionVoice } from './voice-session.js';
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
    try {
      const result = await synthesizeSessionVoice(session, only);
      await persistPipelineSession(session);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      if (err instanceof ScriptChangedError) return res.status(409).json({ error: err.message });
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
