import type { Request, RequestHandler } from 'express';
import { accountId } from '../accounts/auth.js';
import { masterScriptService } from '../ai-script/master-script-service.js';

// Short studio tasks (writing a script, making the voice, saving an edit): one at a time per user, so a double click can't
// run a paid step twice. Across all users at most STUDIO_MAX_ACTIVE_OPERATIONS run at once; the rest wait briefly in line
// instead of being turned away. Long work (planning scenes, rendering) runs in its own queues, not here.

const limit = Number(process.env.STUDIO_MAX_ACTIVE_OPERATIONS ?? 6);
if (!Number.isInteger(limit) || limit < 1 || limit > 32) throw new Error('STUDIO_MAX_ACTIVE_OPERATIONS must be between 1 and 32.');
const WAIT_MS = 90_000;

type Activity = { what: string; reelId?: string };
const active = new Map<string, Activity>();
const line: Array<() => void> = [];
export const isStudioUserBusy = (userId: string) => active.has(userId);

/** What a request is doing, in words for the busy message. */
function activityOf(req: Request): Activity {
  const path = `${req.baseUrl}${req.path}`;
  const reelId = [req.params?.sessionId, req.body?.sessionId].find(id => typeof id === 'string' && id.startsWith('session_'));
  const what = /\/script\/start/.test(path) ? 'writing a script'
    : /\/script\/custom/.test(path) ? 'reading a pasted script'
    : /\/audio\//.test(path) ? 'making a voice'
    : /\/kit\//.test(path) ? 'working on scenes'
    : /\/session\//.test(path) && req.method === 'DELETE' ? 'deleting a reel'
    : 'saving a change';
  return { what, ...(reelId ? { reelId } : {}) };
}

function release(userId: string) {
  active.delete(userId);
  line.shift()?.();
}

/** Waits up to WAIT_MS for a free place; false when the studio stayed full. */
function waitForPlace(): Promise<boolean> {
  if (active.size < limit) return Promise.resolve(true);
  return new Promise(resolve => {
    const wake = () => { clearTimeout(timer); resolve(true); };
    const timer = setTimeout(() => { const at = line.indexOf(wake); if (at >= 0) line.splice(at, 1); resolve(false); }, WAIT_MS);
    line.push(wake);
  });
}

export const studioWork = (handler: RequestHandler): RequestHandler => async (req, res, next) => {
  const userId = accountId(res);
  const running = active.get(userId);
  if (running) {
    // Say what is running and where, so the page can link to it.
    const topic = running.reelId ? masterScriptService.getSession(running.reelId)?.topic : undefined;
    return res.status(409).json({
      error: `You're already ${running.what}${topic ? ` for "${topic}"` : ''}. Wait for it to finish, then try again.`,
      code: 'busy', what: running.what, reelId: running.reelId ?? null,
    });
  }
  active.set(userId, activityOf(req));
  // Hold the user's place while waiting in line, so a second click is still caught above.
  if (active.size > limit && !(await waitForPlace())) {
    active.delete(userId);
    res.set('Retry-After', '30');
    return res.status(429).json({ error: 'The studio is very busy right now. Try again in a minute.', code: 'studio-full' });
  }
  try { await handler(req, res, next); }
  catch (error) { next(error); }
  finally { release(userId); }
};
