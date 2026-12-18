// /api/payments: buying credit packs with Cashfree.
// 1. POST /order: the server prices the plan itself, saves a `created` purchase and opens a Cashfree order in the
//    current mode (test or live, see cashfree.ts).
// 2. Checkout runs in the browser (a pop-up); when it closes, POST /verify asks Cashfree for the order's payments
//    and adds the credits for a successful one.
// 3. POST /webhook (Cashfree → us) does the same for payments whose tab was closed before /verify ran.
// 4. startPaymentCheck: every 10 minutes the server asks Cashfree about the last day's unpaid orders, in case both
//    /verify and the webhook were missed (tab closed while the server was restarting).
// Credits are added once per purchase whichever path gets there first (ledger key "purchase:<subscription>").
import { reportError } from '../../bootstrap/monitoring.js';
import express from 'express';
import mongoose from 'mongoose';
import { accountId, type StudioAuth } from '../accounts/auth.js';
import { completePurchase, creditBalance, Subscription } from '../accounts/credits.js';
import { InvalidPhoneError, PhoneInUseError, savedPhoneOf, saveUserPhone } from '../accounts/phones.js';
import { livePrice, Plan } from '../accounts/plans.js';
import {
  createOrder, currentMode, fetchPayments, hasKeys, indianMobile, webhookMode, type CashfreePayment, type PayMode,
} from './cashfree.js';

type SubscriptionDoc = { _id: unknown; userId: string; status: string; gatewayOrderId?: string | null; mode?: PayMode | null;
  plan: { planId: string; name: string; price: number; credits: number } };

const paise = (rupees: number) => Math.round(rupees * 100);

/** The payment is not for this order or amount: final, retrying cannot fix it. */
class PaymentMismatch extends Error {}

type Outcome = { status: 'paid'; paymentId: string } | { status: 'pending' | 'failed' | 'cancelled'; reason: string };

/** What a list of attempts for one order adds up to. A successful one must be for the purchase's amount in rupees. */
export function outcomeOf(payments: CashfreePayment[], price: number, orderId: string): Outcome {
  const success = payments.find(payment => payment.payment_status === 'SUCCESS');
  if (success) {
    if (paise(Number(success.payment_amount)) !== paise(price) || (success.payment_currency || 'INR') !== 'INR') {
      throw new PaymentMismatch(`Payment ${success.cf_payment_id} does not match order ${orderId}.`);
    }
    return { status: 'paid', paymentId: String(success.cf_payment_id) };
  }
  const latest = [...payments].sort((a, b) => Date.parse(b.payment_time ?? '') - Date.parse(a.payment_time ?? ''))[0];
  if (!latest || ['NOT_ATTEMPTED', 'USER_DROPPED', 'CANCELLED'].includes(latest.payment_status)) return { status: 'cancelled', reason: 'Checkout closed' };
  if (latest.payment_status === 'PENDING') return { status: 'pending', reason: 'The payment is still being processed.' };
  return { status: 'failed', reason: latest.error_details?.error_description || latest.payment_message || 'The payment failed.' };
}

/** Reads the order's payments from Cashfree and adds the credits for a successful one. */
async function settle(subscription: SubscriptionDoc): Promise<Outcome> {
  const orderId = subscription.gatewayOrderId!;
  const outcome = outcomeOf(await fetchPayments(subscription.mode ?? 'test', orderId), subscription.plan.price, orderId);
  if (outcome.status === 'paid') await completePurchase(String(subscription._id), outcome.paymentId);
  else if (outcome.status !== 'pending') await markFailed({ _id: subscription._id }, outcome.reason);
  return outcome;
}

const CHECK_EVERY_MS = 10 * 60_000;

/** Settles orders of the last day that were paid without us hearing about it. Returns how many were. */
export async function checkUnpaidOrders(now = Date.now()): Promise<number> {
  const orders = await Subscription.find({
    gateway: 'cashfree', status: { $in: ['created', 'failed'] }, gatewayOrderId: { $type: 'string' },
    // The first minutes belong to the open checkout window.
    createdAt: { $gte: new Date(now - 86_400_000), $lte: new Date(now - CHECK_EVERY_MS) },
  }).sort({ createdAt: -1 }).limit(100).lean<SubscriptionDoc[]>();
  let found = 0;
  for (const order of orders) {
    try {
      const outcome = outcomeOf(await fetchPayments(order.mode ?? 'test', order.gatewayOrderId!), order.plan.price, order.gatewayOrderId!);
      if (outcome.status === 'paid' && await completePurchase(String(order._id), outcome.paymentId)) {
        found++;
        console.log(`[Payments] ${order.gatewayOrderId} was paid but not reported; credits added.`);
      }
    } catch (error) { console.error(`[Payments] Could not check ${order.gatewayOrderId}:`, error instanceof Error ? error.message : error); }
  }
  return found;
}

/** Runs checkUnpaidOrders now and every 10 minutes. Returns a stop function. */
export function startPaymentCheck() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await checkUnpaidOrders(); } catch (error) { console.error('[Payments] Unpaid order check failed:', error); reportError(error); } finally { running = false; }
  };
  const timer = setInterval(tick, CHECK_EVERY_MS);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}

const markFailed = (filter: Record<string, unknown>, reason: string) =>
  Subscription.updateOne({ ...filter, status: 'created' }, { $set: { status: 'failed', failureReason: reason.slice(0, 300) } });

async function receipt(subscription: SubscriptionDoc, paymentId: string) {
  return {
    status: 'paid', orderId: subscription.gatewayOrderId, paymentId, test: subscription.mode === 'test',
    plan: { name: subscription.plan.name, credits: subscription.plan.credits, price: subscription.plan.price },
    balance: await creditBalance(subscription.userId),
  };
}

/** Where Cashfree sends the buyer back after a redirect (in-app browsers) and its webhooks. Https only. */
function publicUrls(orderId: string) {
  const base = process.env.PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (!base?.startsWith('https://')) return {};
  return { returnUrl: `${base}/?cf_order=${encodeURIComponent(orderId)}`, notifyUrl: `${base}/api/payments/webhook` };
}

export function paymentsRouter(auth: StudioAuth) {
  const router = express.Router();

  // Cashfree calls this; it has no sign-in, only its signature. Answer 200 once the signature is good,
  // or Cashfree keeps retrying.
  router.post('/webhook', express.raw({ type: '*/*', limit: '200kb' }), async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const mode = webhookMode(body, String(req.headers['x-webhook-timestamp'] || ''), String(req.headers['x-webhook-signature'] || ''));
    if (!mode) return res.status(400).json({ error: 'Bad signature.' });
    try {
      const event = JSON.parse(body.toString('utf8'));
      const orderId = event?.data?.order?.order_id;
      console.log(`[Payments] Webhook (${mode}): ${event?.type ?? 'unknown'} ${orderId ?? ''}`.trimEnd());
      const subscription = orderId ? await Subscription.findOne({ gatewayOrderId: String(orderId) }).lean<SubscriptionDoc>() : null;
      // Only events signed with the key of the mode the order was made in.
      if (subscription && (subscription.mode ?? 'test') === mode && String(event.type || '').startsWith('PAYMENT_')) await settle(subscription);
      res.json({ ok: true });
    } catch (error) {
      console.error('[Payments] Webhook:', error instanceof Error ? error.message : error);
      reportError(error, { payments: 'webhook' });
      // A mismatch is final, so answer 200; anything else (Cashfree or MongoDB unreachable) gets a 500 so Cashfree retries later.
      if (error instanceof PaymentMismatch) return res.json({ ok: false, ignored: 'payment does not match its order' });
      res.status(500).json({ error: 'Could not process the event.' });
    }
  });

  router.use(express.json({ limit: '10kb' }), ...auth.api);

  // Opens a purchase for one plan. The price always comes from the plan master (the offer price while one is live), never from the browser.
  router.post('/order', async (req, res, next) => {
    try {
      const mode = await currentMode();
      if (!hasKeys(mode)) return res.status(503).json({ error: 'Payments are not available right now. Please try again later.' });
      const planId = String(req.body?.planId || '');
      const plan = mongoose.isValidObjectId(planId) ? await Plan.findOne({ _id: planId, active: true }).lean() : null;
      if (!plan) return res.status(404).json({ error: 'That plan is no longer available.' });
      const { email, mobile, firstName, lastName } = res.locals.studioAccount ?? {};
      const userId = accountId(res);
      // Cashfree needs a mobile number for every order; reuse Clerk's verified mobile or `user_phones`, otherwise ask once and save uniquely.
      let phone = indianMobile(mobile) ?? await savedPhoneOf(userId);
      if (!phone) {
        if (!req.body?.phone) return res.status(400).json({ code: 'phone', error: 'Enter your mobile number to continue to payment.' });
        try {
          phone = await saveUserPhone(userId, req.body.phone);
        } catch (error) {
          if (error instanceof InvalidPhoneError) return res.status(400).json({ code: 'phone', error: error.message });
          if (error instanceof PhoneInUseError) return res.status(409).json({ code: 'phone_in_use', error: error.message });
          throw error;
        }
      }
      const { price } = livePrice(plan);
      const subscription = await Subscription.create({
        userId, source: 'online', gateway: 'cashfree', mode, plan: { planId: String(plan._id), name: plan.name, price, credits: plan.credits },
      });
      const orderId = `dyc_${subscription._id}`;
      try {
        const order = await createOrder(mode, {
          orderId, amount: price, note: `DYC Studio ${plan.name} · ${plan.credits} credits`,
          tags: { subscription_id: String(subscription._id), plan: plan.name.slice(0, 255) },
          customer: { id: `u${userId}`.slice(0, 50), phone, email: email || undefined, name: [firstName, lastName].filter(Boolean).join(' ') || undefined },
          ...publicUrls(orderId),
        });
        await Subscription.updateOne({ _id: subscription._id }, { $set: { gatewayOrderId: order.order_id } });
        res.json({
          mode, orderId: order.order_id, paymentSessionId: order.payment_session_id, amount: price, currency: 'INR',
          plan: { name: plan.name, credits: plan.credits, price },
        });
      } catch (error) {
        await markFailed({ _id: subscription._id }, error instanceof Error ? error.message : 'Order failed');
        throw error;
      }
    } catch (error) { next(error); }
  });

  // The checkout pop-up closed (paid, failed or dismissed), or the buyer came back from a redirect.
  router.post('/verify', async (req, res, next) => {
    try {
      const orderId = String(req.body?.orderId || '');
      const subscription = orderId ? await Subscription.findOne({ gatewayOrderId: orderId, userId: accountId(res) }).lean<SubscriptionDoc>() : null;
      if (!subscription) return res.status(404).json({ error: 'We could not find this purchase.' });
      const outcome = await settle(subscription);
      if (outcome.status === 'paid') return res.json(await receipt(subscription, outcome.paymentId));
      res.json({ status: outcome.status, reason: outcome.reason });
    } catch (error) {
      if (error instanceof PaymentMismatch) {
        console.error('[Payments] Verify:', error.message);
        return res.status(400).json({ error: 'We could not confirm this payment. If money was taken, contact us with the order id.' });
      }
      next(error);
    }
  });

  return router;
}
