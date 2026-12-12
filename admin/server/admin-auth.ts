// Who may use /api/admin: only the owner account (Clerk user ID + email, see OWNER_* in .env), and only in a session
// that passed two-factor authentication. Anyone else gets "not found", so the admin area is not even visible.
import { getAuth } from '@clerk/express';
import type { Request, RequestHandler } from 'express';
import type { StudioAuth } from '../../src/modules/accounts/auth.js';

export type AdminDecision = 'ok' | 'hidden' | 'needs-2fa';

/** Minutes since this session last passed a second factor; -1 when it never did. */
export function secondFactorAge(req: Request): number {
  const auth = getAuth(req, { acceptsToken: 'session_token' });
  const age = 'factorVerificationAge' in auth ? auth.factorVerificationAge?.[1] : undefined;
  return typeof age === 'number' ? age : -1;
}

export function adminDecision(owner: boolean, secondFactorMinutes: number): AdminDecision {
  if (!owner) return 'hidden';
  return Number.isFinite(secondFactorMinutes) && secondFactorMinutes >= 0 ? 'ok' : 'needs-2fa';
}

/** The owner-only gate, after the normal sign-in checks. */
export function ownerOnly(readAge: (req: Request) => number = secondFactorAge): RequestHandler {
  return (req, res, next) => {
    const decision = adminDecision(res.locals.studioOwner === true, readAge(req));
    if (decision === 'hidden') return void res.status(404).json({ error: 'Not found.' });
    if (decision === 'needs-2fa') {
      return void res.status(403).json({ error: 'Sign in with two-factor authentication to open admin.', code: 'needs-2fa' });
    }
    next();
  };
}

export const adminAccess = (auth: StudioAuth) => [...auth.api, ownerOnly()];
