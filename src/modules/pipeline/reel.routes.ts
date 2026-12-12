// Create reel (simple flow): read the script and scenes in Roman Hinglish, edit a script block or a scene.
// The saved text stays Devanagari for the voice; edits are converted back (see hinglish-edit.ts).
import express, { type RequestHandler } from 'express';
import { captionIssues } from '../ai-script/post-caption.js';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { hinglishToDevanagari, toHinglish } from '../ai-script/hinglish-edit.js';
import { brandName } from '../ai-script/script-prompts.js';
import { lineWords, tidyLine } from '../ai-script/script-versions.js';

export const scriptBlocks = [
  { key: 'hook', label: 'Hook' },
  { key: 'problem', label: 'Problem' },
  { key: 'solution', label: 'Solution' },
  { key: 'tech_explained', label: 'Explanation' },
  { key: 'conclusion', label: 'Conclusion' },
  { key: 'cta', label: 'Follow line' },
] as const;

/** Roman Hinglish for reading: the script's own Roman version when it has one, else converted; sentences start with a capital letter. */
function readable(devanagari: string, roman?: string) {
  return (roman || toHinglish(devanagari)).replace(/(^|[.!?]\s+)([a-z])/g, (_, lead, letter) => lead + letter.toUpperCase());
}

/** Where the reel is in the flow, so the dashboard opens the right step. */
function stepOf(session: ScriptSession) {
  if (session.renderState?.mediaUrl || session.versions?.length || ['queued', 'rendering'].includes(session.renderState?.status ?? '')) return 'render';
  if (session.kitVisuals) return 'visuals';
  if (session.audioResult?.clips?.length) return 'voice';
  return 'script';
}

export function reelView(session: ScriptSession) {
  const script = session.sevenKeyScript;
  const clips = session.audioResult?.clips ?? [];
  const voiced = clips.length > 0 && clips.length === session.storyboard?.scenes?.length;
  return {
    id: session.id,
    topic: session.topic,
    angle: session.angle ?? '',
    title: script?.title || session.topic,
    genre: session.genre ?? 'tech',
    theme: session.theme ?? 'dark',
    brand: brandName(session.brand),
    step: stepOf(session),
    finalized: !!session.finalized,
    script: script ? scriptBlocks.map(({ key, label }) => ({ key, label, hinglish: readable(String(script[key] ?? ''), script.roman?.[key]) })) : [],
    scenes: (session.storyboard?.scenes ?? []).map((scene, index) => ({
      index,
      hinglish: readable(scene.narration, scene.caption),
      audioUrl: voiced ? clips[index]?.url ?? null : null,
      durationSec: voiced ? clips[index]?.durationSec ?? null : null,
      needsVoice: !voiced || (session.pendingVoice ?? []).includes(index),
    })),
    voiced,
    fullAudioUrl: session.audioResult?.fullAudioUrl ?? null,
    renderState: session.renderState ?? { status: 'idle', progress: 0 },
    caption: session.postCaption ?? null,
  };
}

export function reelRouter({ persist, work }: { persist: (session: ScriptSession) => Promise<void>; work: (handler: RequestHandler) => RequestHandler }) {
  const router = express.Router();
  const json = express.json({ limit: '50kb' });
  const busyRender = (session: ScriptSession) => ['queued', 'rendering'].includes(session.renderState?.status ?? '');

  router.get('/:sessionId/view', (req, res) => {
    const session = masterScriptService.getSession(req.params.sessionId);
    if (!session) return res.status(404).json({ error: 'Reel not found.' });
    res.json(reelView(session));
  });

  // Edit one script block (or the title). The reel's voice and visuals are cleared: they follow the script.
  router.put('/:sessionId/script/:key', json, work(async (req, res) => {
    const session = masterScriptService.getSession(req.params.sessionId);
    if (!session?.sevenKeyScript) return res.status(404).json({ error: 'Script not found.' });
    if (busyRender(session)) return res.status(409).json({ error: 'Wait for the render to finish.' });
    const key = req.params.key;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 3000) return res.status(400).json({ error: 'Write the text (up to 3,000 characters).' });
    const updated = { ...session.sevenKeyScript };
    if (key === 'title') updated.title = text.slice(0, 120);
    else if (scriptBlocks.some(block => block.key === key)) {
      // What the user typed in Roman is what viewers will read; the voice gets its Devanagari twin.
      const shown = readable(String(updated[key] ?? ''), updated.roman?.[key]);
      updated[key] = await hinglishToDevanagari(text, String(updated[key] ?? ''), shown);
      updated.roman = { ...updated.roman, [key]: text };
    }
    else return res.status(400).json({ error: 'Unknown script block.' });
    const saved = await masterScriptService.createCustomSession(updated, session.topic, session.id, session.angle, session.userId);
    await persist(saved);
    res.json(reelView(saved));
  }));

  // The Instagram caption: the creator's own edit (checked against Instagram's limits), or written again by the AI (free).
  router.put('/:sessionId/caption', json, work(async (req, res) => {
    const session = masterScriptService.getSession(req.params.sessionId);
    if (!session) return res.status(404).json({ error: 'Reel not found.' });
    const text = typeof req.body?.caption === 'string' ? req.body.caption.replace(/\r\n?/g, '\n').trim() : '';
    const issues = captionIssues(text);
    if (issues.length) return res.status(400).json({ error: issues.join(' ') });
    if (text) session.postCaption = text; else delete session.postCaption;
    await persist(session);
    res.json(reelView(session));
  }));
  router.post('/:sessionId/caption/write', work(async (req, res) => {
    const session = masterScriptService.getSession(req.params.sessionId);
    if (!session?.sevenKeyScript) return res.status(404).json({ error: 'Write the script first.' });
    const caption = await masterScriptService.writePostCaption(session);
    if (!caption) return res.status(502).json({ error: "The caption couldn't be written right now. Try again, or write your own." });
    session.postCaption = caption;
    await persist(session);
    res.json(reelView(session));
  }));

  // Edit one scene's line after the voice exists: only that scene needs a new voice (the rest is kept).
  router.put('/:sessionId/scenes/:index', json, work(async (req, res) => {
    const session = masterScriptService.getSession(req.params.sessionId);
    const index = Number(req.params.index);
    const scene = session?.storyboard?.scenes?.[index];
    if (!session || !scene) return res.status(404).json({ error: 'Scene not found.' });
    if (busyRender(session)) return res.status(409).json({ error: 'Wait for the render to finish.' });
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (text.length < 10 || text.length > 2000) return res.status(400).json({ error: 'A scene needs 10 to 2,000 characters.' });
    const devanagari = await hinglishToDevanagari(text, scene.narration, readable(scene.narration, scene.caption));
    if (devanagari !== scene.narration) {
      scene.narration = devanagari;
      // The typed line becomes the caption when its words line up with the voice's; otherwise captions use the converter.
      if (!/\p{Script=Devanagari}/u.test(text) && lineWords(text).length === lineWords(devanagari).length) scene.caption = tidyLine(text);
      else delete scene.caption;
      delete scene.spokenNarration;
      session.pendingVoice = [...new Set([...(session.pendingVoice ?? []), index])].sort((a, b) => a - b);
      await persist(session);
    }
    res.json(reelView(session));
  }));

  return router;
}
