import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, LayoutDashboard, PlusCircle } from 'lucide-react';
import '../styles/create-reel.css';

const REDIRECT_SECONDS = 8;
const formatCredits = value => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

// Shown after a credit pack is paid: what was added, the new balance and the receipt, then back to the dashboard.
export function PaymentSuccess({ receipt, onCreateReel, onDashboard, onPayments }) {
  const [seconds, setSeconds] = useState(REDIRECT_SECONDS);
  const leave = useRef(onDashboard);
  leave.current = onDashboard;
  useEffect(() => {
    if (seconds <= 0) { leave.current(); return undefined; }
    const timer = setTimeout(() => setSeconds(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  return (
    <div className="cr">
      <section className="ps" role="status">
        <span className="ps-icon"><CheckCircle2 size={28} /></span>
        <h1>Payment successful</h1>
        <p className="ps-added"><strong>{formatCredits(receipt.plan.credits)} credits</strong> added. You now have <strong>{formatCredits(receipt.balance)} credits</strong>.</p>
        <dl className="ps-receipt">
          <dt>Pack</dt><dd>{receipt.plan.name}</dd>
          <dt>Amount paid</dt><dd>₹{Number(receipt.plan.price).toLocaleString('en-IN')}</dd>
          <dt>Order</dt><dd>{receipt.orderId}</dd>
          <dt>Payment</dt><dd>{receipt.paymentId}</dd>
        </dl>
        <div className="ps-actions">
          <button type="button" className="cr-btn cr-btn-primary" onClick={onCreateReel}><PlusCircle size={15} /> Create a reel</button>
          <button type="button" className="cr-btn cr-btn-secondary" onClick={onDashboard}><LayoutDashboard size={15} /> Go to dashboard</button>
        </div>
        <p className="cr-muted">Taking you to the dashboard in {seconds}s. Your receipt is under{' '}
          <button type="button" className="cl-link" onClick={onPayments}>Credits → Payments</button>.</p>
      </section>
    </div>
  );
}
