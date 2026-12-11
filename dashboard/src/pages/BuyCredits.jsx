import React, { useEffect, useState } from 'react';
import { Check, Coins, Loader2, ShieldCheck, X } from 'lucide-react';
import { buyPlan } from '../lib/checkout.js';
import '../styles/create-reel.css';

const rupees = value => `₹${Number(value).toLocaleString('en-IN')}`;
const formatCredits = value => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

// Studio / Buy credits: the current balance on top, the plan master's packs below, Razorpay checkout on Buy.
export function BuyCredits({ credits, selectedPlanId, onPurchased }) {
  const [plans, setPlans] = useState(null);
  const [paymentsOn, setPaymentsOn] = useState(true);
  const [selected, setSelected] = useState(selectedPlanId || null);
  const [busyPlan, setBusyPlan] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/plans', { signal: controller.signal })
      .then(response => (response.ok ? response.json() : Promise.reject()))
      .then(data => { setPlans(data.plans || []); setPaymentsOn(data.payments !== false); })
      .catch(() => { if (!controller.signal.aborted) setPlans([]); });
    return () => controller.abort();
  }, []);

  async function buy(plan) {
    setSelected(plan.id);
    setNotice(null);
    setBusyPlan(plan.id);
    try {
      const receipt = await buyPlan(plan.id);
      if (receipt) onPurchased(receipt);
      else setNotice({ tone: 'info', text: 'Payment cancelled. No money was taken.' });
    } catch (failure) {
      setNotice({ tone: 'error', text: failure.message });
    } finally {
      setBusyPlan(null);
    }
  }

  return (
    <div className="cr bc">
      <header className="cr-header">
        <div>
          <nav className="cr-crumbs" aria-label="Breadcrumb"><span>Studio</span><span aria-hidden="true">/</span><span className="current">Buy credits</span></nav>
          <h1>Buy credits</h1>
        </div>
      </header>

      <section className="bc-balance">
        <div>
          <span className="bc-balance-label"><Coins size={15} /> Your credits</span>
          <strong>{formatCredits(credits)}</strong>
        </div>
        <p>1 credit makes 1 reel. Credits never expire.</p>
      </section>

      {notice && (
        <div className={notice.tone === 'error' ? 'cr-alert' : 'cr-alert bc-alert-info'} role={notice.tone === 'error' ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          <button type="button" className="cr-icon-btn" onClick={() => setNotice(null)} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}
      {!paymentsOn && <div className="cr-alert" role="alert"><span>Payments are not available right now. Please try again later.</span></div>}

      {plans === null && <p className="cr-muted">Loading plans…</p>}
      {plans?.length === 0 && <p className="cr-muted">No credit packs are on sale right now.</p>}
      <div className="bc-plans">
        {plans?.map(plan => {
          const isSelected = selected === plan.id;
          const perReel = Math.round(plan.price / plan.credits);
          return (
            <article key={plan.id} className={`bc-plan${plan.popular ? ' is-popular' : ''}${isSelected ? ' is-selected' : ''}`}>
              {plan.popular && <span className="bc-plan-badge">Most popular</span>}
              <h2>{plan.name}</h2>
              <div className="bc-plan-price">
                {plan.mrp && <s>{rupees(plan.mrp)}</s>}
                <strong>{rupees(plan.price)}</strong>
                <span>one-time</span>
              </div>
              <p className="bc-plan-credits">{plan.credits} credits · about {rupees(perReel)} a reel</p>
              <ul>{plan.features.map(feature => <li key={feature}><Check size={14} />{feature}</li>)}</ul>
              <button type="button" className={`cr-btn ${isSelected || plan.popular ? 'cr-btn-primary' : 'cr-btn-secondary'} bc-plan-buy`}
                onClick={() => buy(plan)} disabled={!paymentsOn || !!busyPlan}>
                {busyPlan === plan.id ? <><Loader2 size={15} className="cr-spin" /> Opening payment…</> : `Pay ${rupees(plan.price)}`}
              </button>
            </article>
          );
        })}
      </div>

      <footer className="bc-footer">
        <p><ShieldCheck size={14} /> Secure payment by Razorpay: UPI, cards, netbanking and wallets. Prices include GST.</p>
        <p>Credits are added as soon as the payment goes through. Purchased credits are not refundable once used; if a payment fails, no money is taken, and anything debited by mistake is returned by Razorpay automatically.</p>
      </footer>
    </div>
  );
}
