import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';

// Route OS temporary files to container disk rather than tmpfs (RAM)
const diskTmpDir = path.resolve('media/tmp');
if (!fs.existsSync(diskTmpDir)) {
  fs.mkdirSync(diskTmpDir, { recursive: true });
}
process.env.TMPDIR = diskTmpDir;
process.env.TEMP = diskTmpDir;
process.env.TMP = diskTmpDir;

// Ensure Remotion's bundled ffmpeg and ffprobe are on PATH
const remotionBinDirs = [
  path.resolve('node_modules/@remotion/compositor-win32-x64-msvc'),
  path.resolve('node_modules/@remotion/compositor-linux-x64-gnu'),
  path.resolve('node_modules/@remotion/compositor-darwin-x64'),
  path.resolve('node_modules/@remotion/compositor-darwin-arm64'),
];
for (const binDir of remotionBinDirs) {
  if (fs.existsSync(binDir) && !process.env.PATH?.includes(binDir)) {
    process.env.PATH = `${binDir}${path.delimiter}${process.env.PATH}`;
  }
}

import { masterScriptService, type ScriptSession } from './modules/ai-script/master-script-service.js';
import { getTTSProvider, synthesizeStoryboardNarration } from './modules/tts/tts-service.js';
import { buildVideoTimeline } from './modules/video/timeline.js';
import { sessionIdPattern } from './modules/pipeline/session-owner.js';
import { accountId, studioAuthConfig, studioAuthentication } from './modules/accounts/auth.js';
import { connectAccounts } from './modules/accounts/users.js';
import { initReelStorage, listStoredReels, readStoredReel, reelMedia, removeStoredReel, restoreRenderInputs,
  saveStoredReel, storedMediaUrl, summarizeReel } from './modules/storage/reel-store.js';
import { isStudioUserBusy, studioWork } from './modules/pipeline/work-limit.js';
import { kitRouter } from './modules/kit/routes.js';
import { loadPronunciations, riskyWords, suggestPronunciation, upsertPronunciations } from './modules/tts/pronunciations.js';
import { execFileSync } from 'node:child_process';
import { binaryEnv, remotionBinary } from './modules/render/ffmpeg-bin.js';
import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import mongoose from 'mongoose';

export const app = express();
const authConfig = studioAuthConfig(process.env);
const auth = studioAuthentication(authConfig);
async function persistPipelineSession(session: ScriptSession, requireLocalWrite = false) {
  masterScriptService.updateSession(session, requireLocalWrite);
  await saveStoredReel(session);
}
if (process.env.NODE_ENV === 'production' && !reelMedia) throw new Error('Hosted Studio requires private Cloudinary reel storage.');
const jsonBody = express.json({ limit: '50kb' });
app.use((req, res, next) => /^\/api\/pipeline\/(manual-visual|kit)\//i.test(req.path) ? next() : jsonBody(req, res, next));
app.use(cors({ origin: authConfig.frontendOrigin }));
app.get('/api/auth-config', (_req, res) => res.json({ publishableKey: authConfig.publishableKey }));

app.get('/api/account', ...auth.account, (_req, res) => {
  const { email, mobile, firstName, lastName, isActive, createdAt, updatedAt } = res.locals.studioAccount;
  res.json({ id: accountId(res), email, mobile, firstName, lastName, isActive, createdAt, updatedAt });
});
app.use('/api/pipeline', ...auth.api);

// The browser sends the Clerk session cookie with same-origin media requests.
for (const [route, directory] of [
  ['/media/runs', 'media/runs'],
  ['/audio/runs', 'remotion/public/audio/runs'],
  ['/previews', 'remotion/public/previews'],
]) {
  app.use(`${route}/:sessionId`, ...auth.media, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const legacyVideo = route === '/media/runs' && z.string().uuid().safeParse(sessionId).success && res.locals.studioOwner;
      if (reelMedia && !legacyVideo) {
        if (!sessionIdPattern.test(sessionId)) return res.sendStatus(404);
        const url = await storedMediaUrl(accountId(res), sessionId, req.originalUrl.split('?')[0]);
        if (!url) return res.sendStatus(404);
        return res.set('Referrer-Policy', 'no-referrer').redirect(302, url);
      }
      const session = sessionIdPattern.test(sessionId) && masterScriptService.getSession(sessionId);
      if (!legacyVideo && (!session || session.userId !== accountId(res))) return res.sendStatus(404);
      return express.static(path.resolve(directory, sessionId), { fallthrough: false, cacheControl: false, index: false })(req, res, next);
    } catch (error) { next(error); }
  });
}
// Serve compiled Dashboard frontend
const dashboardDist = path.resolve('dashboard/dist');
if (fs.existsSync(dashboardDist)) {
  app.use(express.static(dashboardDist));
}

// Lightweight health ping for UptimeRobot / Render keep-alive (fast, zero-overhead)
app.get(['/health', '/ping'], (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'SocialStudio API',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/ready', async (_req, res) => {
  try {
    const db = mongoose.connection.db;
    if (!db) return res.status(503).json({ ready: false });
    await db.command({ ping: 1 });
    return res.json({ ready: true, reelStorage: reelMedia ? 'cloudinary' : 'local' });
  } catch {
    return res.status(503).json({ ready: false });
  }
});

// ==============================================================================
// MASTER SCRIPT PIPELINE ENDPOINTS (General Tech Reels & Chatbot Refinement)
// ==============================================================================

app.use('/api/pipeline', async (req, res, next) => {
  let urlSession;
  try { urlSession = decodeURIComponent(req.path).split('/').find(part => part.startsWith('session_')); }
  catch { return res.status(400).json({ error: 'Invalid session ID.' }); }
  const bodySession = req.body?.sessionId;
  if (urlSession && bodySession && urlSession !== bodySession) return res.status(400).json({ error: 'Conflicting session IDs.' });
  const id = urlSession ?? bodySession;
  if (id === undefined || id === null || id === '') return next();
  if (typeof id !== 'string' || !sessionIdPattern.test(id)) return res.status(400).json({ error: 'Invalid session ID.' });
  if (reelMedia && !masterScriptService.getCachedSession(id)) {
    try {
      const stored = await readStoredReel(accountId(res), id);
      if (!stored) return res.status(404).json({ error: 'Session not found.' });
      masterScriptService.setRestoredSession(stored.session);
    } catch (error) { return next(error); }
  }
  if (masterScriptService.getSession(id)?.userId !== accountId(res)) return res.status(404).json({ error: 'Session not found.' });
  next();
});

// Scene-kit visuals (story + tech scene kit): director prompts, spec import, images, stills and render.
app.use('/api/pipeline/kit', kitRouter({ persist: session => persistPipelineSession(session), work: studioWork }));

// 1. List pipeline sessions
app.get('/api/pipeline/sessions', async (_req, res) => {
  try {
    const list = reelMedia ? await listStoredReels(accountId(res)) : masterScriptService.listSessions()
      .filter(session => session.userId === accountId(res)).map(summarizeReel);
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete pipeline session
app.delete('/api/pipeline/session/:sessionId', studioWork(async (req, res) => {
  try {
    const { sessionId } = req.params;
    const ok = reelMedia ? await removeStoredReel(accountId(res), sessionId) : masterScriptService.deleteSession(sessionId);
    if (reelMedia && ok) masterScriptService.deleteSession(sessionId);
    res.json({ success: ok, sessionId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}));

// 2. Start initial master script generation
app.post('/api/pipeline/script/start', studioWork(async (req, res) => {
  const { topic, angle } = req.body;
  if (!topic || typeof topic !== 'string' || topic.trim().length < 3) {
    return res.status(400).json({ error: 'Please enter a valid technical topic.' });
  }
  try {
    const session = await masterScriptService.startScriptSession(topic, angle, undefined, accountId(res));
    await saveStoredReel(session);
    res.status(201).json(session);
  } catch (err: any) {
    console.error('[API /pipeline/script/start Error]:', err);
    res.status(500).json({ error: err.message });
  }
}));

// 2b. Start session from Creator Custom Script (6-Key / 7-Key JSON or text)
app.post('/api/pipeline/script/custom', studioWork(async (req, res) => {
  const { customScript, topic, sessionId } = req.body;
  if (!customScript) {
    return res.status(400).json({ error: 'Please provide customScript (6-Key JSON or text).' });
  }
  try {
    const session = await masterScriptService.createCustomSession(customScript, topic, sessionId || undefined, undefined, accountId(res));
    await saveStoredReel(session);
    res.status(201).json(session);
  } catch (err: any) {
    console.error('[API /pipeline/script/custom Error]:', err);
    res.status(500).json({ error: err.message });
  }
}));

// 3. ChatGPT-style refinement chat
app.post('/api/pipeline/script/chat', studioWork(async (req, res) => {
  const { sessionId, message } = req.body;
  if (!sessionId || !message) {
    return res.status(400).json({ error: 'sessionId and message are required.' });
  }
  try {
    const session = await masterScriptService.chatRefine(sessionId, message);
    await saveStoredReel(session);
    res.json(session);
  } catch (err: any) {
    console.error('[API /pipeline/script/chat Error]:', err);
    res.status(500).json({ error: err.message });
  }
}));

// 4. Get session state
app.get('/api/pipeline/script/:sessionId', (req, res) => {
  const session = masterScriptService.getSession(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }
  res.json(session);
});

// 5. Finalize script
app.post('/api/pipeline/script/finalize', studioWork(async (req, res) => {
  const { sessionId, customMarkdown } = req.body;
  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId is required.' });
  }
  try {
    const session = masterScriptService.finalizeScript(sessionId, customMarkdown);
    await saveStoredReel(session);
    res.json(session);
  } catch (err: any) {
    console.error('[API /pipeline/script/finalize Error]:', err);
    res.status(500).json({ error: err.message });
  }
}));

// 6. Voiceover synthesis with Sarvam AI (strictly on-demand to protect credits)
app.post('/api/pipeline/audio/synthesize', studioWork(async (req, res) => {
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
app.get('/api/pipeline/pronunciations/:sessionId', async (req, res) => {
  const session = masterScriptService.getSession(req.params.sessionId);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  const words = riskyWords(session.storyboard.scenes.map(scene => scene.spokenNarration || scene.narration));
  const suggestions = await Promise.all(words.filter(word => word.status === 'new').slice(0, 20)
    .map(async word => [word.word, await suggestPronunciation(word.word)] as const));
  const suggested = new Map(suggestions);
  res.json({ words: words.map(word => ({ ...word, suggestion: suggested.get(word.word) ?? '' })), saved: loadPronunciations() });
});

app.post('/api/pipeline/pronunciations', (req, res) => {
  const updates = req.body?.updates;
  if (!Array.isArray(updates) || updates.length > 100 || updates.some((update: any) => typeof update?.word !== 'string'
    || (update.say !== undefined && typeof update.say !== 'string'))) {
    return res.status(400).json({ error: 'Send updates as [{ word, say? , keep? }].' });
  }
  res.json({ saved: upsertPronunciations(updates) });
});

app.get('/api/pipeline/status/:sessionId', (req, res) => {
  const session = masterScriptService.getSession(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  res.json({
    ok: true,
    sessionId: session.id,
    session,
    job: session.job || { status: 'idle', stage: 'scripting', progress: 0, message: '' },
    renderState: session.renderState || { status: 'idle', progress: 0 },
    mediaUrl: session.renderState?.mediaUrl || null,
  });
});

if (fs.existsSync(dashboardDist)) {
  app.get('*', (req, res, next) => {
    if (/^\/(api|media|audio|previews|output)(\/|$)/i.test(req.path)) {
      return next();
    }
    res.sendFile(path.join(dashboardDist, 'index.html'));
  });
}

// Error middleware
app.use((err: any, _req: any, res: any, _next: any) => {
  if (err.status >= 400 && err.status < 500) return res.sendStatus(err.status);
  console.error('[API Error]:', err);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

const port = Number(process.env.PORT || process.env.API_PORT || 4000);
export const server =
  process.env.NODE_ENV === 'test'
    ? null
    : await connectAccounts(authConfig.mongodbUri).then(async () => {
      if (reelMedia) {
        await initReelStorage();
        setInterval(() => masterScriptService.pruneCachedSessions(isStudioUserBusy), 60_000).unref();
      }
      return app.listen(port, () => {
        console.log(`🚀 SocialStudio API running at http://localhost:${port}`);

      });
    });

export default app;
