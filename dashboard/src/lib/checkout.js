// Cashfree Checkout: loads the Cashfree JS SDK once and runs one payment for a credit pack in a pop-up.
import { pipelineFetch } from './pipeline-api.js';

const SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';
let loading = null;

function loadCheckout() {
  if (window.Cashfree) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.onload = () => resolve();
    script.onerror = () => { loading = null; reject(new Error('Could not load the payment window. Check your connection and try again.')); };
    document.head.appendChild(script);
  });
  return loading;
}

async function post(path, body) {
  const response = await pipelineFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || `Request failed (HTTP ${response.status}).`), { code: data.code });
  return data;
}

/**
 * Asks our server how an order ended. Resolves with the receipt when paid and with null when the buyer closed
 * the window without paying; rejects with the reason when the payment failed or is still processing.
 */
export async function finishPayment(orderId) {
  const result = await post('/api/payments/verify', { orderId });
  if (result.status === 'paid') return result;
  if (result.status === 'cancelled') return null;
  if (result.status === 'pending') {
    throw new Error('Your payment is still being processed by the bank. Credits are added automatically once it goes through; check Credits → Payments in a few minutes.');
  }
  throw new Error(`Payment didn't go through: ${result.reason || 'it was declined.'} No money was taken.`);
}

const DUMMY_RUNS = new Set(['9876543210', '6789012345', '7654321098', '8765432109', '9012345678']);

/** Cleans an Indian mobile number to 10 digits or returns null for invalid/obviously fake numbers. */
export function validateIndianMobile(value) {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  if (/^(\d)\1{9}$/.test(digits) || DUMMY_RUNS.has(digits)) return null;
  return digits;
}

/**
 * Buys one plan. Resolves with the receipt when paid, with null when the user closed the window,
 * and rejects with the reason when the payment could not be completed. An error with code "phone" or "phone_in_use"
 * means a mobile number is needed or already claimed by another account.
 */
export async function buyPlan(planId, phone) {
  await loadCheckout();
  const order = await post('/api/payments/order', { planId, ...(phone ? { phone } : {}) });
  const cashfree = window.Cashfree({ mode: order.mode === 'live' ? 'production' : 'sandbox' });
  const result = await cashfree.checkout({ paymentSessionId: order.paymentSessionId, redirectTarget: '_modal' });
  // Some in-app browsers can't show the pop-up and open the payment page instead; the buyer comes back to
  // /?cf_order=<id> and the Studio finishes the payment then.
  if (result?.redirect) return new Promise(() => {});
  return finishPayment(order.orderId);
}

/** The order id Cashfree sent the buyer back with after a redirect, removed from the address bar. */
export function takeReturnedOrder() {
  const params = new URLSearchParams(window.location.search);
  const orderId = params.get('cf_order');
  if (!orderId) return null;
  params.delete('cf_order');
  const rest = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  return orderId;
}
