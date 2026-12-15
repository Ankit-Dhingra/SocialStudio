import React, { useEffect, useState } from 'react';
import { pipelineFetch } from '../../lib/pipeline-api.js';
import { dateTime, formatCredits, rupees } from './format.js';

const STATUS = {
  paid: { label: 'Paid', tone: 'ok' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
  incomplete: { label: 'Not completed', tone: 'muted' },
};

// Credits → Payments: every credit pack the user tried to buy, paid or not, with the Cashfree order and payment ids for support.
export function PaymentsTab({ credits, onBuy }) {
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    pipelineFetch('/api/account/payments', { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load your payments.');
        setPayments(data.payments);
      })
      .catch(failure => { if (!controller.signal.aborted) { setError(failure.message); setPayments([]); } });
    return () => controller.abort();
  }, [credits]);

  if (payments === null) return <p className="cr-muted">Loading your payments…</p>;
  return (
    <section className="cr-card">
      <p className="cr-muted cl-intro">Credit packs you bought or tried to buy. Failed or cancelled payments take no money; if money was debited by mistake, Cashfree or your bank returns it automatically. For help, quote the payment id.</p>
      {error && <p className="cr-error-text">{error}</p>}
      {payments.length === 0 ? (
        <div className="cl-empty">
          <p className="cr-muted">No payments yet. Every account starts with free credits.</p>
          <button type="button" className="cr-btn cr-btn-primary" onClick={onBuy}>Buy credits</button>
        </div>
      ) : (
        <table className="pf-ledger pf-payments">
          <thead><tr><th>Date</th><th>Pack</th><th className="num">Amount</th><th>Status</th><th>Payment id</th></tr></thead>
          <tbody>
            {payments.map(payment => {
              const status = STATUS[payment.status] || { label: payment.status, tone: 'muted' };
              return (
                <tr key={payment.id}>
                  <td className="cl-date">{dateTime(payment.createdAt)}</td>
                  <td>{payment.plan.name} · {formatCredits(payment.plan.credits)} credits</td>
                  <td className="num">{rupees(payment.plan.price)}</td>
                  <td>
                    <span className={`cl-status cl-status-${status.tone}`}>{status.label}</span>{payment.test && <span className="cl-status cl-status-muted" title="A test payment: no real money">Test</span>}
                    {payment.reason && <span className="cl-reason">{payment.reason}</span>}
                  </td>
                  <td className="cl-id" title={payment.orderId ? `Order ${payment.orderId}` : undefined}>{payment.paymentId || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
