// /api/admin/*: owner-only (see admin-auth.ts). Plugged into the main API by src/app.ts.
import { Router } from 'express';
import type { StudioAuth } from '../../src/modules/accounts/auth.js';
import { adminAccess } from './admin-auth.js';
import { adminOverview } from './overview.js';

export function adminRouter(auth: StudioAuth) {
  const router = Router();
  router.use(...adminAccess(auth));

  router.get('/me', (_req, res) => {
    const { email, firstName } = res.locals.studioAccount;
    res.json({ email, firstName });
  });

  router.get('/overview', async (_req, res, next) => {
    try { res.json(await adminOverview()); } catch (error) { next(error); }
  });

  return router;
}
