// Reel media (video, voice clips, previews): served only to the reel's owner, from disk or via a signed cloud URL.
import path from 'node:path';
import express, { type Express } from 'express';
import { z } from 'zod';
import { masterScriptService } from '../ai-script/master-script-service.js';
import { accountId, type StudioAuth } from '../accounts/auth.js';
import { reelMedia, storedMediaUrl } from '../storage/reel-store.js';
import { sessionIdPattern } from './session-owner.js';

export function mountMediaRoutes(app: Express, auth: StudioAuth) {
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
}
