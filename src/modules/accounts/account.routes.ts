// /api/plans (public) and /api/account/* (signed in): profile, credits and reel preferences.
import express from 'express';
import { accountId, type StudioAuth } from './auth.js';
import { reelTitles } from '../storage/reel-store.js';
import { creditBalance, creditCost, creditHistory, grantAdminCredits, grantTrial, purchaseHistory } from './credits.js';
import { savedPhoneOf } from './phones.js';
import { paymentsEnabled } from '../payments/cashfree.js';
import { activePlans } from './plans.js';
import { preferencesOf, savePreferences } from './preferences.js';
import { StudioUser } from './users.js';

export function accountRouter(auth: StudioAuth) {
  const router = express.Router();

  // Plan master for the landing and billing pages (public).
  router.get('/plans', async (_req, res, next) => {
    try { res.json({ plans: await activePlans(), payments: await paymentsEnabled() }); } catch (error) { next(error); }
  });

  // The signed-in account: new accounts get their free trial credits here, once; the admin (owner) gets a one-time admin grant
  // and is then charged like every other user.
  router.get('/account', ...auth.account, async (_req, res, next) => {
    try {
      const { email, mobile, firstName, lastName, isActive, createdAt, updatedAt } = res.locals.studioAccount;
      const id = accountId(res);
      const admin = !!res.locals.studioOwner;
      if (admin && res.locals.studioAccount.role !== 'admin') await StudioUser.updateOne({ _id: res.locals.studioAccount._id }, { $set: { role: 'admin' } });
      await (admin ? grantAdminCredits(id) : grantTrial(id));
      res.json({ id, email, mobile: mobile ?? await savedPhoneOf(id), firstName, lastName, isAdmin: admin,
        credits: await creditBalance(id), preferences: await preferencesOf(id, admin),
        isActive, createdAt, updatedAt });
    } catch (error) { next(error); }
  });

  // Credits balance and the ledger (newest first, 50 at a time: ?before=<last line id> for more), with reel titles.
  router.get('/account/credits', ...auth.api, async (req, res, next) => {
    try {
      const userId = accountId(res);
      const { lines, more } = await creditHistory(userId, 50, typeof req.query.before === 'string' ? req.query.before : undefined);
      const titles = await reelTitles(userId, lines.map(line => line.reelId ?? ''));
      res.json({ balance: await creditBalance(userId), costs: creditCost, more,
        history: lines.map(line => ({ ...line, reel: line.reelId ? titles.get(line.reelId) ?? null : null })) });
    } catch (error) { next(error); }
  });

  // Purchases of credit packs, paid or not (newest first).
  router.get('/account/payments', ...auth.api, async (_req, res, next) => {
    try { res.json({ payments: await purchaseHistory(accountId(res)) }); } catch (error) { next(error); }
  });

  // Each user's defaults for a new reel: genre, theme and channel name.
  router.get('/account/preferences', ...auth.api, async (_req, res, next) => {
    try { res.json(await preferencesOf(accountId(res), !!res.locals.studioOwner)); } catch (error) { next(error); }
  });
  router.put('/account/preferences', ...auth.api, async (req, res, next) => {
    try { res.json(await savePreferences(accountId(res), req.body ?? {}, !!res.locals.studioOwner)); }
    catch (error) { if (error instanceof Error && /channel name/.test(error.message)) return res.status(400).json({ error: error.message }); next(error); }
  });

  return router;
}
