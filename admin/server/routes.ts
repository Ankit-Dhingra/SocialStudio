// /api/admin/*: owner-only (see admin-auth.ts). Plugged into the main API by src/app.ts.
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import type { StudioAuth } from '../../src/modules/accounts/auth.js';
import { NotEnoughCredits } from '../../src/modules/accounts/credits.js';
import { activePlans } from '../../src/modules/accounts/plans.js';
import { paymentStatus, setMode } from '../../src/modules/payments/cashfree.js';
import { adminAccess } from './admin-auth.js';
import { logAdmin } from './audit.js';
import { callsQuery, getPrices, listCalls, priceInput, savePrices, usageQuery, usageReport } from './usage.js';
import { cloudflareReport } from './cloudflare.js';
import { bannerInput, getBanner, saveBanner } from './banner.js';
import { contactQuery, listMessages, setMessageStatus } from './contact.js';
import { adminOverview } from './overview.js';
import { listPayments, paymentsCsv, paymentsQuery } from './payments.js';
import { listPlans, planInput, savePlan } from './plans.js';
import {
  AdminInputError, changeCredits, creditInput, listQuery, listUsers, recordSale, saleInput, saleMethods, setBlocked, userDetail,
} from './users.js';

type Handler = (req: Request, res: Response) => Promise<unknown>;

/** Runs a handler; bad input answers 400 with the first problem in plain words. */
const handle = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = await fn(req, res);
    if (!res.headersSent) res.json(body);
  } catch (error) {
    if (error instanceof ZodError) return void res.status(400).json({ error: error.issues[0]?.message ?? 'Check the form.' });
    if (error instanceof AdminInputError || error instanceof NotEnoughCredits) return void res.status(400).json({ error: error.message });
    next(error);
  }
};

export function adminRouter(auth: StudioAuth) {
  const router = Router();
  router.use(...adminAccess(auth));
  router.use(express.json({ limit: '20kb' }));

  router.get('/me', (_req, res) => {
    const { email, firstName } = res.locals.studioAccount;
    res.json({ email, firstName });
  });

  router.get('/overview', handle(() => adminOverview()));

  // Users
  router.get('/users', handle(req => listUsers(listQuery.parse(req.query))));
  router.get('/users/:id', handle(async (req, res) => {
    const detail = await userDetail(req.params.id);
    if (!detail) return res.status(404).json({ error: 'User not found.' });
    return detail;
  }));
  router.get('/sale-options', handle(async () => ({ plans: await activePlans(), methods: saleMethods })));

  router.post('/users/:id/credits', handle(async (req, res) => {
    const input = creditInput.parse(req.body);
    const result = await changeCredits(req.params.id, input);
    if (result.applied) {
      await logAdmin(req, res, input.direction === 'add' ? 'credits.give' : 'credits.remove', { type: 'user', id: req.params.id },
        { credits: input.credits, reason: input.reason, note: input.note || null });
    }
    return { ok: true, repeated: !result.applied };
  }));

  router.post('/users/:id/sale', handle(async (req, res) => {
    const input = saleInput.parse(req.body);
    const result = await recordSale(req.params.id, input);
    if (result.applied) {
      await logAdmin(req, res, 'sale.manual', { type: 'user', id: req.params.id }, {
        subscriptionId: result.subscriptionId, plan: result.name, credits: input.credits, amount: input.amount,
        method: input.method, reference: input.reference || null, note: input.note || null,
      });
    }
    return { ok: true, repeated: !result.applied };
  }));

  router.post('/users/:id/block', handle(async (req, res) => {
    const blocked = req.body?.blocked === true;
    const result = await setBlocked(req.params.id, blocked);
    await logAdmin(req, res, blocked ? 'user.block' : 'user.unblock', { type: 'user', id: req.params.id }, result);
    return { ok: true };
  }));

  // Plans
  router.get('/plans', handle(async () => ({ plans: await listPlans() })));
  router.post('/plans', handle(async (req, res) => {
    const result = await savePlan(null, planInput.parse(req.body));
    await logAdmin(req, res, 'plan.create', { type: 'plan', id: result.id }, { after: result.after });
    return { ok: true, id: result.id };
  }));
  router.put('/plans/:id', handle(async (req, res) => {
    const result = await savePlan(req.params.id, planInput.parse(req.body));
    await logAdmin(req, res, 'plan.update', { type: 'plan', id: result.id }, { before: result.before, after: result.after });
    return { ok: true, id: result.id };
  }));

  // Payments
  router.get('/payments', handle(req => listPayments(paymentsQuery.parse(req.query))));
  router.get('/payments.csv', handle(async (req, res) => {
    const csv = await paymentsCsv(paymentsQuery.parse(req.query));
    const day = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="socialstudio-payments-${day}.csv"` });
    res.send(csv);
  }));

  // Payment gateway mode: test (Cashfree sandbox) or live. "env" goes back to CASHFREE_MODE in .env.
  router.get('/payments/settings', handle(() => paymentStatus()));
  router.put('/payments/settings', handle(async (req, res) => {
    const wanted = req.body?.mode;
    if (!['test', 'live', 'env'].includes(wanted)) throw new AdminInputError('Choose test, live or env.');
    const before = await paymentStatus();
    try { await setMode(wanted === 'env' ? null : wanted, res.locals.studioAccount?.email ?? null); }
    catch (error) { throw new AdminInputError(error instanceof Error ? error.message : 'Could not switch.'); }
    const after = await paymentStatus();
    await logAdmin(req, res, 'payments.mode', { type: 'payments', id: 'payments' }, { before: before.mode, after: after.mode, source: after.source });
    return after;
  }));

  // Contact us
  router.get('/contact', handle(req => listMessages(contactQuery.parse(req.query))));
  router.post('/contact/:id/status', handle(async (req, res) => {
    const status = req.body?.status === 'answered' ? 'answered' : 'new';
    const message = await setMessageStatus(req.params.id, status);
    await logAdmin(req, res, status === 'answered' ? 'contact.answered' : 'contact.reopened', { type: 'contact', id: req.params.id }, { topic: message.topic });
    return { ok: true };
  }));

  // Banner
  router.get('/banner', handle(() => getBanner()));
  router.put('/banner', handle(async (req, res) => {
    const result = await saveBanner(bannerInput.parse(req.body));
    await logAdmin(req, res, 'banner.update', { type: 'banner', id: 'site' }, { before: result.before, after: result.after });
    return result.after;
  }));

  // API usage
  router.get('/usage', handle(req => usageReport(usageQuery.parse(req.query))));
  router.get('/usage/calls', handle(req => listCalls(callsQuery.parse(req.query))));
  router.get('/usage/prices', handle(() => getPrices()));
  router.put('/usage/prices', handle(async (req, res) => {
    const result = await savePrices(priceInput.parse(req.body));
    await logAdmin(req, res, 'prices.update', { type: 'prices', id: 'prices' }, { before: result.before, after: result.after });
    return getPrices();
  }));

  // Cloudflare: R2 storage (with the upload guard) and Workers AI pictures
  router.get('/cloudflare', handle(() => cloudflareReport()));

  return router;
}
