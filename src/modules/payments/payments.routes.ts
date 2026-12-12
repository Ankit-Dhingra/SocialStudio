// /api/payments: buying credit packs with Razorpay.
// 1. POST /order: the server prices the plan itself, saves a `created` subscription and opens a Razorpay order.
// 2. Checkout runs in the browser; on success POST /verify checks the signature and the payment, then adds the credits.
// 3. POST /webhook (Razorpay → us) does the same for payments whose tab was closed before /verify ran.
// Credits are added once per subscription whichever path gets there first (ledger key "purchase:<subscription>").
import express from 'express';
import mongoose from 'mongoose';
import { accountId, type StudioAuth } from '../accounts/auth.js';
import { completePurchase, creditBalance, Subscription } from '../accounts/credits.js';
import { livePrice, Plan } from '../accounts/plans.js';
import {
  capturePayment, checkoutSignatureValid, createOrder, fetchPayment, paymentsEnabled, razorpayKeyId, webhookSignatureValid,
  type RazorpayPayment,
} from './razorpay.js';

type SubscriptionDoc = { _id: unknown; userId: string; status: string; razorpayOrderId?: string | null;
  plan: { planId: string; name: string; price: number; credits: number } };

const paise = (rupees: number) => Math.round(rupees * 100);

/** The payment is not for this order or amount: final, retrying cannot fix it. */
class PaymentMismatch extends Error {}

/** Checks a payment belongs to this order and amount, captures it if it was only authorised, and adds the credits. */
async function settle(subscription: SubscriptionDoc, paymentId: string): Promise<'paid' | RazorpayPayment['status']> {
  const amount = paise(subscription.plan.price);
  let payment = await fetchPayment(paymentId);
  if (payment.order_id !== subscription.razorpayOrderId || payment.amount !== amount || payment.currency !== 'INR') {
    throw new PaymentMismatch(`Payment ${paymentId} does not match order ${subscription.razorpayOrderId}.`);
  }
  if (payment.status === 'authorized') {
    // A webhook may capture it at the same moment; read it again if our capture is refused.
    payment = await capturePayment(paymentId, amount).catch(() => fetchPayment(paymentId));
  }
  if (payment.status !== 'captured') return payment.status;
  await completePurchase(String(subscription._id), paymentId);
  return 'paid';
}

const markFailed = (filter: Record<string, unknown>, reason: string) =>
  Subscription.updateOne({ ...filter, status: 'created' }, { $set: { status: 'failed', failureReason: reason.slice(0, 300) } });

async function receipt(subscription: SubscriptionDoc, paymentId: string) {
  return {
    status: 'paid', orderId: subscription.razorpayOrderId, paymentId,
    plan: { name: subscription.plan.name, credits: subscription.plan.credits, price: subscription.plan.price },
    balance: await creditBalance(subscription.userId),
  };
}

export function paymentsRouter(auth: StudioAuth) {
  const router = express.Router();

  // Razorpay calls this; it has no sign-in, only its signature. Always answer 2xx once the signature is good,
  // or Razorpay keeps retrying.
  router.post('/webhook', express.raw({ type: '*/*', limit: '200kb' }), async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    if (!webhookSignatureValid(body, String(req.headers['x-razorpay-signature'] || ''))) return res.status(400).json({ error: 'Bad signature.' });
    try {
      const event = JSON.parse(body.toString('utf8'));
      const payment = event?.payload?.payment?.entity as RazorpayPayment | undefined;
      if (payment?.order_id) {
        const subscription = await Subscription.findOne({ razorpayOrderId: payment.order_id }).lean<SubscriptionDoc>();
        if (subscription && ['payment.captured', 'payment.authorized', 'order.paid'].includes(event.event)) await settle(subscription, payment.id);
        if (subscription && event.event === 'payment.failed') await markFailed({ _id: subscription._id }, payment.error_description || 'Payment failed');
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('[Payments] Webhook:', error instanceof Error ? error.message : error);
      // A mismatch is final, so answer 2xx (Razorpay switches off webhooks that keep failing); anything else
      // (Razorpay or MongoDB unreachable) gets a 500 so Razorpay retries later.
      if (error instanceof PaymentMismatch) return res.json({ ok: false, ignored: 'payment does not match its order' });
      res.status(500).json({ error: 'Could not process the event.' });
    }
  });

  router.use(express.json({ limit: '10kb' }), ...auth.api);

  // Opens a purchase for one plan. The price always comes from the plan master (the offer price while one is live), never from the browser.
  router.post('/order', async (req, res, next) => {
    try {
      if (!paymentsEnabled()) return res.status(503).json({ error: 'Payments are not available right now. Please try again later.' });
      const planId = String(req.body?.planId || '');
      const plan = mongoose.isValidObjectId(planId) ? await Plan.findOne({ _id: planId, active: true }).lean() : null;
      if (!plan) return res.status(404).json({ error: 'That plan is no longer available.' });
      const userId = accountId(res);
      const { price } = livePrice(plan);
      const subscription = await Subscription.create({
        userId, plan: { planId: String(plan._id), name: plan.name, price, credits: plan.credits },
      });
      try {
        const order = await createOrder(paise(price), `sub_${subscription._id}`, { subscriptionId: String(subscription._id), userId, plan: plan.name });
        await Subscription.updateOne({ _id: subscription._id }, { $set: { razorpayOrderId: order.id } });
        const { email, mobile, firstName, lastName } = res.locals.studioAccount ?? {};
        res.json({
          keyId: razorpayKeyId(), orderId: order.id, amount: order.amount, currency: order.currency,
          plan: { name: plan.name, credits: plan.credits, price },
          prefill: { name: [firstName, lastName].filter(Boolean).join(' '), email: email || '', contact: mobile || '' },
        });
      } catch (error) {
        await markFailed({ _id: subscription._id }, error instanceof Error ? error.message : 'Order failed');
        throw error;
      }
    } catch (error) { next(error); }
  });

  // Checkout's success callback.
  router.post('/verify', async (req, res, next) => {
    try {
      const orderId = String(req.body?.razorpay_order_id || '');
      const paymentId = String(req.body?.razorpay_payment_id || '');
      const signature = String(req.body?.razorpay_signature || '');
      const subscription = await Subscription.findOne({ razorpayOrderId: orderId, userId: accountId(res) }).lean<SubscriptionDoc>();
      if (!subscription) return res.status(404).json({ error: 'We could not find this purchase.' });
      if (!checkoutSignatureValid(orderId, paymentId, signature)) {
        return res.status(400).json({ error: 'We could not confirm this payment. If money was taken, it will be returned by Razorpay automatically.' });
      }
      const status = await settle(subscription, paymentId);
      if (status !== 'paid') return res.status(402).json({ error: `The payment is ${status}. If money was taken and credits don't appear within a few minutes, contact us.` });
      res.json(await receipt(subscription, paymentId));
    } catch (error) { next(error); }
  });

  // Checkout closed or the payment failed: keep the purchase as failed (a later success still completes it).
  router.post('/failed', async (req, res, next) => {
    try {
      await markFailed({ razorpayOrderId: String(req.body?.orderId || ''), userId: accountId(res) }, String(req.body?.reason || 'Checkout closed'));
      res.json({ ok: true });
    } catch (error) { next(error); }
  });

  return router;
}
