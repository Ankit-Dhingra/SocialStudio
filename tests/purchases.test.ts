// Buying, end to end against a throwaway database (skipped when no local MongoDB runs): Cashfree's signed webhook over
// real HTTP, the unpaid-order check, who gets the watermark, and the daily reel limit. Cashfree itself is faked.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test, type TestContext } from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { chargeNewReel, CreditLedger, creditBalance, DAILY_REELS, DailyReelLimit, grantTrial, istDayStart, moveCredits, needsWatermark, preparePurchases, reelsToday, refundCredits, Subscription } from '../src/modules/accounts/credits.js';
import { InvalidPhoneError, PhoneInUseError, prepareUserPhones, savedPhoneOf, saveUserPhone, UserPhone } from '../src/modules/accounts/phones.js';
import { Plan } from '../src/modules/accounts/plans.js';
import { StudioUser } from '../src/modules/accounts/users.js';
import { checkUnpaidOrders, paymentsRouter } from '../src/modules/payments/payments.routes.js';

const uri = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27029/?directConnection=true';
const SECRET = 'test-secret';
const savedEnv = { ...process.env };
const realFetch = globalThis.fetch;
let dbReady = false;
let base = '';
let close = () => {};
/** What the fake Cashfree says about every order. */
let payments: unknown[] = [];
let apiUser: { id: string; email: string; mobile: string | null } | null = null;

before(async () => {
  process.env.CASHFREE_TEST_APP_ID = 'TEST_APP'; process.env.CASHFREE_TEST_SECRET_KEY = SECRET;
  delete process.env.CASHFREE_LIVE_SECRET_KEY; delete process.env.NODE_ENV;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (url === 'https://sandbox.cashfree.com/pg/orders') {
      return new Response(JSON.stringify({ cf_order_id: 101, order_id: JSON.parse(init.body).order_id, order_amount: 599, order_currency: 'INR', order_status: 'ACTIVE', payment_session_id: 'sess_test' }), { status: 200 });
    }
    return url.startsWith('https://sandbox.cashfree.com/') ? new Response(JSON.stringify(payments), { status: 200 }) : realFetch(input, init);
  }) as typeof fetch;
  try { await mongoose.connect(uri, { serverSelectionTimeoutMS: 1500, dbName: 'dycstudio_purchases_test' }); dbReady = true; }
  catch { /* no local MongoDB: the tests below are skipped */ }
  if (dbReady) {
    for (const model of [StudioUser, CreditLedger, Subscription, UserPhone, Plan] as mongoose.Model<any>[]) { await model.init(); await model.deleteMany({}); }
    await prepareUserPhones();
  }
  const app = express();
  const open: express.RequestHandler = (_req, res, next) => {
    if (apiUser) { res.locals.studioUserId = apiUser.id; res.locals.studioAccount = { email: apiUser.email, mobile: apiUser.mobile }; }
    next();
  };
  app.use('/api/payments', paymentsRouter({ account: [open], api: [open], media: [open] } as any));
  const server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/payments/webhook`;
  close = () => { server.close(); };
});
after(async () => {
  close();
  globalThis.fetch = realFetch;
  if (dbReady) await mongoose.connection.db!.dropDatabase();
  await mongoose.disconnect();
  process.env = savedEnv;
});
beforeEach(() => { payments = []; apiUser = null; });

const needDb = (t: TestContext) => { if (!dbReady) t.skip('local MongoDB not running'); return dbReady; };
let n = 0;
async function newUser(role: 'user' | 'admin' = 'user') {
  n++;
  const user = await StudioUser.create({ clerkUserId: `clerk_${n}`, email: `u${n}@example.com`, isActive: true, role });
  return String(user._id);
}
async function newOrder(userId: string, minutesOld = 0) {
  const order = await Subscription.create({ userId, source: 'online', gateway: 'cashfree', mode: 'test', plan: { planId: 'p', name: 'Starter', price: 599, credits: 15 },
    ...(minutesOld ? { createdAt: new Date(Date.now() - minutesOld * 60_000) } : {}) });
  order.gatewayOrderId = `dyc_${order._id}`;
  await order.save();
  return order;
}
const paid = (amount = 599) => [{ cf_payment_id: 777, payment_amount: amount, payment_currency: 'INR', payment_status: 'SUCCESS' }];
function send(orderId: string, secret = SECRET) {
  const body = JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: orderId, order_amount: 599.00 } } });
  const ts = String(Date.now());
  return fetch(base, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-webhook-timestamp': ts,
    'x-webhook-signature': crypto.createHmac('sha256', secret).update(ts + body).digest('base64') } });
}

test('many purchases can be open at once, also after old ones saved with null ids', async t => {
  if (!needDb(t)) return;
  const userId = await newUser();
  await Subscription.collection.dropIndexes();
  const old = { userId, status: 'created', plan: { planId: 'p', name: 'Old', price: 1, credits: 1 }, gatewayOrderId: null, requestId: null };
  await Subscription.collection.insertMany([{ ...old }, { ...old }] as any[]);
  await preparePurchases();
  const unique = (await Subscription.collection.indexes()).filter(index => index.unique).map(index => Object.keys(index.key)[0]).sort();
  assert.deepEqual(unique, ['gatewayOrderId', 'requestId']);
  const plan = { planId: 'p', name: 'Starter', price: 599, credits: 15 };
  await Promise.all([1, 2, 3].map(() => Subscription.create({ userId, gateway: 'cashfree', mode: 'test', plan })));
  await Subscription.create({ userId, source: 'manual', plan, requestId: 'form-1' });
  await assert.rejects(Subscription.create({ userId, source: 'manual', plan, requestId: 'form-1' }), /E11000/, 'a double click still records one sale');
});

test('webhook: a signed payment event adds the credits once, however often it is sent', async t => {
  if (!needDb(t)) return;
  const userId = await newUser();
  const order = await newOrder(userId);
  payments = paid();
  assert.equal((await send(order.gatewayOrderId!, 'wrong-secret')).status, 400);
  assert.equal(await creditBalance(userId), 0);
  const answers = await Promise.all([send(order.gatewayOrderId!), send(order.gatewayOrderId!)]);
  assert.deepEqual(answers.map(answer => answer.status), [200, 200]);
  assert.equal((await send(order.gatewayOrderId!)).status, 200);
  assert.equal(await creditBalance(userId), 15);
  assert.equal((await Subscription.findById(order._id).lean())?.status, 'paid');
});

test('webhook: Cashfree is asked, so an event alone, or a wrong amount, adds nothing', async t => {
  if (!needDb(t)) return;
  const userId = await newUser();
  const order = await newOrder(userId);
  assert.equal((await send(order.gatewayOrderId!)).status, 200);
  payments = paid(1);
  assert.equal((await send(order.gatewayOrderId!)).status, 200);
  assert.equal((await send('dyc_unknown')).status, 200);
  assert.equal(await creditBalance(userId), 0);
});

test('unpaid-order check: finds a payment nobody reported, even after the window was closed', async t => {
  if (!needDb(t)) return;
  await Subscription.deleteMany({});
  const userId = await newUser();
  const missed = await newOrder(userId, 30);
  await Subscription.updateOne({ _id: missed._id }, { $set: { status: 'failed', failureReason: 'Checkout closed' } });
  await newOrder(userId, 2); // still in its checkout window
  await newOrder(userId, 3 * 24 * 60); // too old
  assert.equal(await checkUnpaidOrders(), 0, 'nothing was paid');
  payments = paid();
  assert.equal(await checkUnpaidOrders(), 1);
  assert.equal(await checkUnpaidOrders(), 0, 'only once');
  assert.equal(await creditBalance(userId), 15);
  const saved = await Subscription.findById(missed._id).lean();
  assert.equal(saved?.status, 'paid');
  assert.equal(saved?.failureReason, null);
});

test('watermark: free accounts have it; any paid pack removes it for free and bought credits alike', async t => {
  if (!needDb(t)) return;
  const userId = await newUser();
  await grantTrial(userId);
  assert.equal(await needsWatermark(userId), true);
  await moveCredits({ userId, change: 5, reason: 'admin', key: `gift:${userId}` });
  assert.equal(await needsWatermark(userId), true, 'gifted credits are not a purchase');
  const order = await newOrder(userId);
  assert.equal(await needsWatermark(userId), true, 'an unpaid order is not a purchase');
  payments = paid();
  await send(order.gatewayOrderId!);
  assert.equal(await needsWatermark(userId), false);
  process.env.NODE_ENV = 'production';
  try { assert.equal(await needsWatermark(userId), true, 'a sandbox purchase does not count on the live site'); } finally { delete process.env.NODE_ENV; }
  assert.equal(await needsWatermark(await newUser('admin')), false);
});

test('daily limit: new reels stop at the limit; failed ones, finished old ones and yesterday do not count', async t => {
  if (!needDb(t)) return;
  const userId = await newUser();
  await moveCredits({ userId, change: 100, reason: 'admin', key: `gift:${userId}` });
  const res = { locals: { studioUserId: userId } as Record<string, any> };
  for (let i = 0; i < DAILY_REELS; i++) await chargeNewReel(res, `${userId}_${i}`);
  await assert.rejects(chargeNewReel(res, `${userId}_more`), DailyReelLimit);
  assert.equal(await creditBalance(userId), 100 - DAILY_REELS, 'the refused reel cost nothing');
  await refundCredits(userId, `reel:${userId}_0`, 'Script could not be written');
  await moveCredits({ userId, change: -1, reason: 'reel', key: `reel:${userId}_1:again:x` });
  assert.equal(await reelsToday(userId), DAILY_REELS - 1);
  await chargeNewReel(res, `${userId}_again`);
  assert.equal(await reelsToday(userId, Date.now() + 86_400_000), 0, 'tomorrow starts at zero');
  await chargeNewReel({ locals: { ...res.locals, studioOwner: true } }, `${userId}_owner`);
});

test('the Indian day starts at midnight IST', () => {
  assert.equal(istDayStart(Date.parse('2026-12-15T18:29:00Z')).toISOString(), '2026-12-14T18:30:00.000Z');
  assert.equal(istDayStart(Date.parse('2026-12-15T18:31:00Z')).toISOString(), '2026-12-15T18:30:00.000Z');
});

test('user_phones: validates, stores one unique mobile per user, and reuses it on future orders', async t => {
  if (!needDb(t)) return;
  await UserPhone.deleteMany({});
  const u1 = await newUser();
  const u2 = await newUser();
  await assert.rejects(saveUserPhone(u1, '9999999999'), InvalidPhoneError);
  await assert.rejects(saveUserPhone(u1, '9876543210'), InvalidPhoneError);
  assert.equal(await saveUserPhone(u1, '+91 98112 34567'), '9811234567');
  assert.equal(await savedPhoneOf(u1), '9811234567');
  assert.equal(await saveUserPhone(u1, '9811234567'), '9811234567');
  await assert.rejects(saveUserPhone(u2, '9811234567'), PhoneInUseError);

  const plan = await Plan.create({ name: 'Starter', price: 599, credits: 15, active: true });
  const orderUrl = base.replace(/\/webhook$/, '/order');
  const postOrder = (userId: string, body: Record<string, unknown>) => {
    apiUser = { id: userId, email: `${userId}@example.com`, mobile: null };
    return fetch(orderUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  };

  const u3 = await newUser();
  const missing = await postOrder(u3, { planId: String(plan._id) });
  assert.equal(missing.status, 400);
  assert.equal((await missing.json()).code, 'phone');

  const invalid = await postOrder(u3, { planId: String(plan._id), phone: '8888888888' });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).code, 'phone');

  const inUse = await postOrder(u3, { planId: String(plan._id), phone: '9811234567' });
  assert.equal(inUse.status, 409);
  assert.equal((await inUse.json()).code, 'phone_in_use');

  const firstOk = await postOrder(u3, { planId: String(plan._id), phone: '9822334455' });
  assert.equal(firstOk.status, 200);
  assert.equal(await savedPhoneOf(u3), '9822334455');

  const secondOk = await postOrder(u3, { planId: String(plan._id) });
  assert.equal(secondOk.status, 200);
});
