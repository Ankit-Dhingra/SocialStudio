// Every /api/pipeline request that names a reel (in the URL or body) must belong to the signed-in user.
import type { RequestHandler } from 'express';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { accountId } from '../accounts/auth.js';
import { readStoredReel, reelMedia, saveStoredReel } from '../storage/reel-store.js';
import { withApiUsage } from '../usage/api-meter.js';
import { sessionIdPattern } from './session-owner.js';

/** Saves a reel in memory, on disk and (when configured) in cloud reel storage. */
export async function persistPipelineSession(session: ScriptSession, requireLocalWrite = false) {
  masterScriptService.updateSession(session, requireLocalWrite);
  await saveStoredReel(session);
}

export const requireOwnSession: RequestHandler = async (req, res, next) => {
  let urlSession;
  try { urlSession = decodeURIComponent(req.path).split('/').find(part => part.startsWith('session_')); }
  catch { return res.status(400).json({ error: 'Invalid session ID.' }); }
  const bodySession = req.body?.sessionId;
  if (urlSession && bodySession && urlSession !== bodySession) return res.status(400).json({ error: 'Conflicting session IDs.' });
  const id = urlSession ?? bodySession;
  // AI calls made for this request are recorded against the user, and the reel when one is named.
  if (id === undefined || id === null || id === '') return withApiUsage({ userId: accountId(res) }, next);
  if (typeof id !== 'string' || !sessionIdPattern.test(id)) return res.status(400).json({ error: 'Invalid session ID.' });
  if (reelMedia && !masterScriptService.getCachedSession(id)) {
    try {
      const stored = await readStoredReel(accountId(res), id);
      if (!stored) return res.status(404).json({ error: 'Session not found.' });
      masterScriptService.setRestoredSession(stored.session);
    } catch (error) { return next(error); }
  }
  if (masterScriptService.getSession(id)?.userId !== accountId(res)) return res.status(404).json({ error: 'Session not found.' });
  withApiUsage({ userId: accountId(res), reelId: id }, next);
};
