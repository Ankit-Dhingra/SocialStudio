import React, { useEffect, useState } from 'react';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import { buyPlan } from '../../lib/checkout.js';
import { OfferTag } from '../../components/OfferTag.jsx';
import { rupees } from './format.js';


// Credits → Buy credits: the plan master's packs, Razorpay checkout on Pay.
export function BuyTab({ selectedPlanId, onPurchased }) {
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
    <>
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
              {plan.offer && <OfferTag offer={plan.offer} className="bc-plan-offer" />}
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
    </>
  );
}
