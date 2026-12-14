import crypto from 'node:crypto';
import mongoose, { Schema } from 'mongoose';

// Small Cashfree Payment Gateway client over its REST API (orders, payments) plus the webhook signature check.
// Two key sets, one per mode: CASHFREE_TEST_APP_ID / CASHFREE_TEST_SECRET_KEY (sandbox) and
// CASHFREE_LIVE_APP_ID / CASHFREE_LIVE_SECRET_KEY (production). CASHFREE_MODE (test | live) picks the default;
// the owner can switch it in Admin → Payments, which is saved in MongoDB (`payment_settings`) and wins over .env.

export type PayMode = 'test' | 'live';
export const payModes: readonly PayMode[] = ['test', 'live'];

const API_VERSION = '2025-01-01';
const BASE: Record<PayMode, string> = { test: 'https://sandbox.cashfree.com/pg', live: 'https://api.cashfree.com/pg' };

const env = (name: string) => process.env[name]?.trim() || '';
const keysFor = (mode: PayMode) => {
  const prefix = mode === 'live' ? 'CASHFREE_LIVE' : 'CASHFREE_TEST';
  return { appId: env(`${prefix}_APP_ID`), secret: env(`${prefix}_SECRET_KEY`) };
};
export const hasKeys = (mode: PayMode) => { const keys = keysFor(mode); return !!keys.appId && !!keys.secret; };
export const envMode = (): PayMode => (env('CASHFREE_MODE').toLowerCase() === 'live' ? 'live' : 'test');

// ---- The mode switch (Admin → Payments) ----

const settingsSchema = new Schema({
  _id: { type: String, default: 'payments' },
  /** null: follow CASHFREE_MODE in .env. */
  mode: { type: String, enum: ['test', 'live'], default: null },
  updatedBy: { type: String, default: null },
}, { timestamps: true, versionKey: false, collection: 'payment_settings' });
export const PaymentSettings = mongoose.models.PaymentSettings ?? mongoose.model('PaymentSettings', settingsSchema);

let cached: { mode: PayMode | null; at: number } | null = null;
const CACHE_MS = 15_000;

/** The mode new orders use: the admin's choice if saved, otherwise CASHFREE_MODE. */
export async function currentMode(): Promise<PayMode> {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const saved: any = mongoose.connection.readyState === 1 ? await PaymentSettings.findById('payments').lean() : null;
    cached = { mode: saved?.mode ?? null, at: Date.now() };
  }
  return cached.mode ?? envMode();
}

/** Saves the admin's choice (null = follow .env). Switching to a mode without keys is refused. */
export async function setMode(mode: PayMode | null, updatedBy: string | null) {
  if (mode && !hasKeys(mode)) throw new Error(`Add the Cashfree ${mode} keys to .env first (CASHFREE_${mode.toUpperCase()}_APP_ID and CASHFREE_${mode.toUpperCase()}_SECRET_KEY).`);
  await PaymentSettings.updateOne({ _id: 'payments' }, { $set: { mode, updatedBy } }, { upsert: true });
  cached = { mode, at: Date.now() };
  return currentMode();
}

export async function paymentStatus() {
  const mode = await currentMode();
  return { mode, enabled: hasKeys(mode), source: cached?.mode ? 'admin' as const : 'env' as const, keys: { test: hasKeys('test'), live: hasKeys('live') } };
}

export const paymentsEnabled = async () => hasKeys(await currentMode());

/** Razorpay was only ever used in test mode (the account was rejected), but its purchases were saved without
 *  `mode: 'test'`, so they counted as revenue. Marks them test; safe to run on every start. */
export async function markRazorpayPurchasesTest() {
  const { modifiedCount } = await mongoose.connection.collection('subscriptions')
    .updateMany({ gateway: 'razorpay', mode: { $exists: false } }, { $set: { mode: 'test' } });
  if (modifiedCount) console.log(`[Payments] ${modifiedCount} Razorpay test purchase(s) marked as test.`);
}

/** What would stop real payments working on the hosted site; logged at start-up. Empty when all is well. */
export function paymentProblems(mode: PayMode, vars: NodeJS.ProcessEnv = process.env): string[] {
  if (vars.NODE_ENV !== 'production') return [];
  const problems: string[] = [];
  const prefix = mode === 'live' ? 'CASHFREE_LIVE' : 'CASHFREE_TEST';
  if (!vars[`${prefix}_APP_ID`]?.trim() || !vars[`${prefix}_SECRET_KEY`]?.trim()) problems.push(`Payments are off: ${prefix}_APP_ID and ${prefix}_SECRET_KEY are not set.`);
  if (mode === 'test') problems.push('Payments are in TEST mode (sandbox): no real money is taken. Switch to live in Admin → Payments or set CASHFREE_MODE=live.');
  if (!vars.PUBLIC_APP_URL?.trim().startsWith('https://')) problems.push('PUBLIC_APP_URL is not an https address, so Cashfree gets no webhook or return URL.');
  return problems;
}

// ---- REST API ----

export interface CashfreeOrder {
  cf_order_id: string | number; order_id: string; order_amount: number; order_currency: string;
  order_status: 'ACTIVE' | 'PAID' | 'EXPIRED' | 'TERMINATED' | 'TERMINATION_REQUESTED'; payment_session_id: string;
}
export interface CashfreePayment {
  cf_payment_id: string | number; order_id: string; payment_amount: number; payment_currency: string;
  payment_status: 'SUCCESS' | 'NOT_ATTEMPTED' | 'FAILED' | 'USER_DROPPED' | 'VOID' | 'CANCELLED' | 'PENDING';
  payment_message?: string | null; payment_time?: string | null; payment_group?: string | null;
  error_details?: { error_description?: string | null; error_reason?: string | null } | null;
}

export class CashfreeError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}

async function call<T>(mode: PayMode, method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const { appId, secret } = keysFor(mode);
  if (!appId || !secret) throw new Error('Payments are not set up.');
  const response = await fetch(`${BASE[mode]}${path}`, {
    method,
    headers: {
      'x-client-id': appId, 'x-client-secret': secret, 'x-api-version': API_VERSION, Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new CashfreeError(`Cashfree ${method} ${path.split('/')[1]}: ${data?.message || `HTTP ${response.status}`}`, response.status, data?.code);
  return data as T;
}

export interface NewOrder {
  orderId: string; amount: number; note: string; tags: Record<string, string>;
  customer: { id: string; phone: string; email?: string; name?: string };
  returnUrl?: string; notifyUrl?: string;
}

/** Opens an order for `amount` rupees; the browser pays it with the returned payment_session_id. */
export function createOrder(mode: PayMode, order: NewOrder) {
  const { customer } = order;
  return call<CashfreeOrder>(mode, 'POST', '/orders', {
    order_id: order.orderId, order_amount: order.amount, order_currency: 'INR',
    customer_details: {
      customer_id: customer.id, customer_phone: customer.phone,
      ...(customer.email && customer.email.length >= 3 ? { customer_email: customer.email.slice(0, 100) } : {}),
      ...(customer.name && customer.name.length >= 3 ? { customer_name: customer.name.slice(0, 100) } : {}),
    },
    ...(order.returnUrl || order.notifyUrl ? { order_meta: {
      ...(order.returnUrl ? { return_url: order.returnUrl } : {}), ...(order.notifyUrl ? { notify_url: order.notifyUrl } : {}),
    } } : {}),
    order_note: order.note.slice(0, 200), order_tags: order.tags,
  });
}

export const fetchPayments = (mode: PayMode, orderId: string) =>
  call<CashfreePayment[]>(mode, 'GET', `/orders/${encodeURIComponent(orderId)}/payments`);

// ---- Helpers ----

/** An Indian mobile number as Cashfree wants it (10 digits), or null. Accepts "+91 98765 43210", "09876543210"… */
export function indianMobile(value: unknown): string | null {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** Webhooks: x-webhook-signature = base64(HMAC-SHA256(x-webhook-timestamp + raw body, secret key)).
 *  Returns the mode whose secret signed it, or null. */
export function webhookMode(rawBody: Buffer, timestamp: string, signature: string): PayMode | null {
  if (!timestamp || !signature) return null;
  const given = Buffer.from(signature, 'utf8');
  for (const mode of payModes) {
    const { secret } = keysFor(mode);
    if (!secret) continue;
    const expected = Buffer.from(crypto.createHmac('sha256', secret).update(timestamp).update(rawBody).digest('base64'), 'utf8');
    if (expected.length === given.length && crypto.timingSafeEqual(expected, given)) return mode;
  }
  return null;
}
