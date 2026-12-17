// /api/pipeline: the user's reels, setup choices, script steps and reel status.
import { randomUUID } from 'node:crypto';
import { tagApiUsageReel } from '../usage/api-meter.js';
import express from 'express';
import { masterScriptService } from '../ai-script/master-script-service.js';
import { brandName } from '../ai-script/script-prompts.js';
import { accountId } from '../accounts/auth.js';
import { chargeNewReel, DailyReelLimit, needsWatermark, NotEnoughCredits, refundAccount } from '../accounts/credits.js';
import { preferencesOf } from '../accounts/preferences.js';
import { defaultVoice, reelLanguages, speedIds, speedOptions, voiceFor, voiceOptions, type ReelLanguage, type SpeedId } from '../tts/voices.js';
import { genreIds, genres, type GenreId } from '../kit/genres.js';
import { themeIds, themes, type ThemeId } from '../kit/themes.js';
import { RenderJob, queuePosition } from '../render/render-queue.js';
import { renderRevision } from '../kit/session-kit.js';
import { cancelReelPosts } from '../instagram/instagram-store.js';
import { listStoredReels, readStoredReel, reelMedia, removeStoredReel, saveStoredReel, summarizeReel } from '../storage/reel-store.js';
import { studioWork } from './work-limit.js';
import { moderate, refusalMessage } from '../safety/moderation.js';

export function scriptRouter() {
  const router = express.Router();

  // 1. List pipeline sessions
  router.get('/sessions', async (_req, res) => {
    try {
      const list = reelMedia ? await listStoredReels(accountId(res)) : masterScriptService.listSessions()
        .filter(session => session.userId === accountId(res)).map(summarizeReel);
      res.json(list);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete pipeline session
  router.delete('/session/:sessionId', studioWork(async (req, res) => {
    try {
      const { sessionId } = req.params;
      const ok = reelMedia ? await removeStoredReel(accountId(res), sessionId) : masterScriptService.deleteSession(sessionId);
      if (reelMedia && ok) masterScriptService.deleteSession(sessionId);
      if (ok) await cancelReelPosts(accountId(res), sessionId, 'The reel was deleted.').catch(() => 0);
      res.json({ success: ok, sessionId });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }));

  /** Genre, theme, channel name, language, voice and speed sent with a new script; missing or unknown values fall back to the user's preferences. */
  async function reelSetup(body: any, res: express.Response) {
    const saved = await preferencesOf(accountId(res), !!res.locals.studioOwner);
    const genre = String(body?.genre ?? '');
    const theme = String(body?.theme ?? '');
    const language = ((reelLanguages as readonly string[]).includes(String(body?.language)) ? body.language : saved.language) as ReelLanguage;
    const speed = ((speedIds as readonly string[]).includes(String(body?.speed)) ? body.speed : saved.speed) as SpeedId;
    const brand = typeof body?.brand === 'string' && body.brand.trim() ? brandName(body.brand) : saved.channelName;
    return {
      ...((genreIds as readonly string[]).includes(genre) && { genre: genre as GenreId }),
      ...((themeIds as readonly string[]).includes(theme) && { theme: theme as ThemeId }),
      ...(brand && { brand }),
      language,
      voice: voiceFor(language, typeof body?.voice === 'string' ? body.voice : language === saved.language ? saved.voice : undefined),
      speed,
    };
  }

  // Choices for the Create reel setup screen: genres (with a suggested theme and example topics) and themes (with preview colours).
  router.get('/reel-options', (_req, res) => {
    res.json({
      genres: genreIds.map(id => {
        const { label, description, suggestedTheme, examples } = genres[id];
        return { id, label, description, suggestedTheme, examples };
      }),
      themes: themeIds.map(id => {
        const { label, description, palette, fonts, displayWeight } = themes[id];
        return { id, label, description, preview: { canvas: palette.canvas, surface: palette.surface, ink: palette.ink, body: palette.body,
          border: palette.border, accent: palette.cyan, accent2: palette.amber, font: fonts.display, weight: displayWeight },
          // Real stills of the same reel in this look (scripts/make-look-previews.ts).
          stills: [2, 3, 1].map(n => `/looks/${id}-${n}.jpg`) };
      }),
      languages: [
        { id: 'hinglish', label: 'Hinglish', description: 'Hindi voice, Roman Hinglish on screen' },
        { id: 'english', label: 'English', description: 'English voice and text' },
      ],
      voices: voiceOptions.map(voice => ({ ...voice, sample: `/voices/${voice.id}.mp3` })),
      defaultVoice,
      speeds: speedOptions,
    });
  });

  // 2. Start initial master script generation
  router.post('/script/start', studioWork(async (req, res) => {
    const { topic, angle } = req.body;
    if (!topic || typeof topic !== 'string' || topic.trim().length < 3) {
      return res.status(400).json({ error: 'Please enter a valid topic.' });
    }
    const setup = await reelSetup(req.body, res);
    if (!setup.brand) return res.status(400).json({ error: 'Add your channel name first; it is spoken in the reel\'s follow line.' });
    // What the reel is about is checked before any credit is taken.
    const verdict = await moderate([topic, typeof angle === 'string' ? angle : ''].filter(Boolean).join('\nAngle: '));
    if (!verdict.allowed) return res.status(400).json({ error: refusalMessage(verdict), code: 'moderation' });
    // A new reel costs 1 credit, taken before the script is written and put back if writing it fails.
    const id = `session_${randomUUID()}`;
    tagApiUsageReel(id);
    let charge: string | null = null;
    try {
      charge = await chargeNewReel(res, id);
      const session = await masterScriptService.startScriptSession(topic, typeof angle === 'string' ? angle : undefined, id, accountId(res), setup);
      await saveStoredReel(session);
      res.status(201).json(session);
    } catch (err: any) {
      if (err instanceof NotEnoughCredits) return res.status(402).json({ error: err.message, code: 'credits' });
      if (err instanceof DailyReelLimit) return res.status(429).json({ error: err.message, code: 'daily-limit' });
      await refundAccount(res, charge, 'Script could not be written');
      masterScriptService.deleteSession(id);
      console.error('[API /pipeline/script/start Error]:', err);
      res.status(500).json({ error: err.message });
    }
  }));

  // 2b. Start session from Creator Custom Script (6-Key / 7-Key JSON or text)
  router.post('/script/custom', studioWork(async (req, res) => {
    const { customScript, topic, sessionId } = req.body;
    if (!customScript) {
      return res.status(400).json({ error: 'Please provide customScript (6-Key JSON or text).' });
    }
    // A pasted script starts a new reel (1 credit); saving edits to an existing reel is free.
    // A pasted script is checked like a topic (the owner's own scripts are not).
    if (!res.locals.studioOwner) {
      const verdict = await moderate([topic, typeof customScript === 'string' ? customScript : JSON.stringify(customScript)].filter(Boolean).join('\n'));
      if (!verdict.allowed) return res.status(400).json({ error: refusalMessage(verdict), code: 'moderation' });
    }
    const id = sessionId || `session_${randomUUID()}`;
    tagApiUsageReel(id);
    let charge: string | null = null;
    try {
      if (!sessionId) charge = await chargeNewReel(res, id);
      const session = await masterScriptService.createCustomSession(customScript, topic, id, undefined, accountId(res), await reelSetup(req.body, res));
      await saveStoredReel(session);
      res.status(201).json(session);
    } catch (err: any) {
      if (err instanceof NotEnoughCredits) return res.status(402).json({ error: err.message, code: 'credits' });
      if (err instanceof DailyReelLimit) return res.status(429).json({ error: err.message, code: 'daily-limit' });
      await refundAccount(res, charge, 'Script could not be read');
      if (!sessionId) masterScriptService.deleteSession(id);
      console.error('[API /pipeline/script/custom Error]:', err);
      res.status(500).json({ error: err.message });
    }
  }));

  // 4. Get session state
  router.get('/script/:sessionId', (req, res) => {
    const session = masterScriptService.getSession(req.params.sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    res.json(session);
  });

  // 5. Finalize script
  router.post('/script/finalize', studioWork(async (req, res) => {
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

  router.get('/status/:sessionId', async (req, res, next) => {
    try {
      let session = masterScriptService.getSession(req.params.sessionId);
      if (!session) {
        return res.status(404).json({ error: 'Session not found' });
      }
      // While a render job waits or runs, the queue is the source of truth (the worker may be another process).
      let renderJob = null;
      if (session.renderJobId) {
        const job = await RenderJob.findById(session.renderJobId).lean();
        if (job && (job.status === 'done' || job.status === 'failed')) {
          const stored = reelMedia ? await readStoredReel(accountId(res), session.id) : null;
          session = (stored ? masterScriptService.setRestoredSession(stored.session) : masterScriptService.reloadSession(session.id)) ?? session;
        } else if (job) {
          renderJob = { status: job.status, progress: job.progress, position: job.status === 'queued' ? await queuePosition(String(job._id)) : 0 };
          if (job.status === 'rendering' && job.progress > (session.renderState?.progress ?? 0)) session.renderState = { status: 'rendering', progress: job.progress };
        }
      }

      const latest = session.versions?.at(-1);
      const watermark = await needsWatermark(accountId(res));
      res.json({
        ok: true,
        sessionId: session.id,
        session,
        job: session.job || { status: 'idle', stage: 'scripting', progress: 0, message: '' },
        renderJob,
        renderState: session.renderState || { status: 'idle', progress: 0 },
        mediaUrl: session.renderState?.mediaUrl || null,
        // Newest last. upToDate: nothing changed since the newest one, so making it again is free and instant.
        versions: (session.versions ?? []).map(({ n, mediaUrl, createdAt, durationSec, watermark: marked }) => ({ n, mediaUrl, createdAt, durationSec, watermark: !!marked })),
        // The next render carries the watermark (no pack bought yet) / the newest version has one that a free render now removes.
        watermark,
        canRemoveWatermark: Boolean(latest?.watermark && !watermark),
        upToDate: Boolean(latest?.revision && latest.revision === renderRevision(session) && !(latest.watermark && !watermark)),
      });
    } catch (error) { next(error); }
  });

  return router;
}
