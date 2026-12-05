import type { RequestHandler } from 'express';
import { accountId } from '../accounts/auth.js';

const limit = Number(process.env.STUDIO_MAX_ACTIVE_OPERATIONS ?? 2);
if (!Number.isInteger(limit) || limit < 1 || limit > 8) throw new Error('STUDIO_MAX_ACTIVE_OPERATIONS must be between 1 and 8.');
const active = new Set<string>();
export const isStudioUserBusy = (userId: string) => active.has(userId);

export function takeStudioSlot(userId: string) {
  if (active.size >= limit || active.has(userId)) return undefined;
  active.add(userId);
  return () => { active.delete(userId); };
}

export const studioWork = (handler: RequestHandler): RequestHandler => async (req, res, next) => {
  const release = takeStudioSlot(accountId(res));
  if (!release) {
    res.set('Retry-After', '15');
    return res.status(429).json({ error: 'Studio is busy. Wait for an active operation to finish, then try again.' });
  }
  try { await handler(req, res, next); }
  catch (error) { next(error); }
  finally { release(); }
};
