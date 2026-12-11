import crypto from 'node:crypto';

// Small Razorpay client over its REST API (orders, payments) plus the two signature checks.
// Keys: RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET (test keys start with rzp_test_), RAZORPAY_WEBHOOK_SECRET for webhooks.

const API = 'https://api.razorpay.com/v1';

export const razorpayKeyId = () => process.env.RAZORPAY_KEY_ID?.trim() || '';
const keySecret = () => process.env.RAZORPAY_KEY_SECRET?.trim() || '';
export const paymentsEnabled = () => !!razorpayKeyId() && !!keySecret();

export interface RazorpayOrder { id: string; amount: number; currency: string; status: string; receipt?: string }
export interface RazorpayPayment {
  id: string; order_id: string; amount: number; currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  method?: string; email?: string; contact?: string; error_description?: string | null;
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  if (!paymentsEnabled()) throw new Error('Payments are not set up.');
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${razorpayKeyId()}:${keySecret()}`).toString('base64')}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Razorpay ${method} ${path.split('/')[1]}: ${data?.error?.description || `HTTP ${response.status}`}`);
  return data as T;
}

/** Creates an order for `amountPaise` (₹1 = 100 paise). */
export const createOrder = (amountPaise: number, receipt: string, notes: Record<string, string>) =>
  call<RazorpayOrder>('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt, notes });

export const fetchPayment = (paymentId: string) => call<RazorpayPayment>('GET', `/payments/${encodeURIComponent(paymentId)}`);

export const capturePayment = (paymentId: string, amountPaise: number) =>
  call<RazorpayPayment>('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: 'INR' });

function sameHex(a: string, b: string) {
  const left = Buffer.from(a, 'utf8'), right = Buffer.from(b, 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** Checkout's success callback: signature = HMAC-SHA256(order_id + "|" + payment_id, key secret). */
export function checkoutSignatureValid(orderId: string, paymentId: string, signature: string) {
  if (!keySecret() || !signature) return false;
  return sameHex(crypto.createHmac('sha256', keySecret()).update(`${orderId}|${paymentId}`).digest('hex'), signature);
}

/** Webhooks: X-Razorpay-Signature = HMAC-SHA256(raw body, webhook secret). */
export function webhookSignatureValid(rawBody: Buffer, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return false;
  return sameHex(crypto.createHmac('sha256', secret).update(rawBody).digest('hex'), signature);
}
