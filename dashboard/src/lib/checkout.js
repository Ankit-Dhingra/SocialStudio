// Razorpay Checkout: loads checkout.js once and runs one payment for a credit pack.
import { pipelineFetch } from './pipeline-api.js';

const CHECKOUT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let loading = null;

function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_URL;
    script.onload = () => resolve();
    script.onerror = () => { loading = null; reject(new Error('Could not load the payment window. Check your connection and try again.')); };
    document.head.appendChild(script);
  });
  return loading;
}

async function post(path, body) {
  const response = await pipelineFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (HTTP ${response.status}).`);
  return data;
}

/**
 * Buys one plan. Resolves with the receipt when paid, with null when the user closed the window,
 * and rejects with the reason when the payment could not be completed.
 */
export async function buyPlan(planId) {
  await loadCheckout();
  const order = await post('/api/payments/order', { planId });
  return new Promise((resolve, reject) => {
    let lastFailure = '';
    let settled = false;
    const checkout = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'SocialStudio',
      description: `${order.plan.name} · ${order.plan.credits} credits`,
      prefill: order.prefill,
      theme: { color: '#18181b' },
      handler: response => {
        settled = true;
        post('/api/payments/verify', response).then(resolve, reject);
      },
      modal: {
        confirm_close: true,
        ondismiss: () => {
          if (settled) return;
          void post('/api/payments/failed', { orderId: order.orderId, reason: lastFailure || 'Checkout closed' }).catch(() => {});
          if (lastFailure) reject(new Error(`Payment didn't go through: ${lastFailure} No money was taken.`));
          else resolve(null);
        },
      },
    });
    // Checkout stays open after a failure so the user can try another method; remember why for the message.
    checkout.on('payment.failed', event => { lastFailure = event?.error?.description || 'the payment failed.'; });
    checkout.open();
  });
}
