import React, { useEffect, useState } from 'react';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import { buyPlan, finishPayment, validateIndianMobile } from '../../lib/checkout.js';
import { OfferTag } from '../../components/OfferTag.jsx';
import { rupees } from './format.js';


// Orders already finished after a return from Cashfree's page, so a remount doesn't ask again.
const finishedReturns = new Set();

// Credits → Buy credits: the plan master's packs, Cashfree checkout (a pop-up) on Pay.
export function BuyTab({ selectedPlanId, onPurchased, returnedOrder }) {
  const [plans, setPlans] = useState(null);
  const [paymentsOn, setPaymentsOn] = useState(true);
  const [selected, setSelected] = useState(selectedPlanId || null);
  const [busyPlan, setBusyPlan] = useState(null);
  const [notice, setNotice] = useState(null);
  // Cashfree needs a mobile number; accounts without one are asked once, before the pop-up.
  const [phonePlan, setPhonePlan] = useState(null);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');

  useEffect(() => {
    if (!returnedOrder || finishedReturns.has(returnedOrder)) return;
    finishedReturns.add(returnedOrder);
    setNotice({ tone: 'info', text: 'Checking your payment…' });
    finishPayment(returnedOrder)
      .then(receipt => { if (receipt) onPurchased(receipt); else setNotice({ tone: 'info', text: 'Payment cancelled. No money was taken.' }); })
      .catch(failure => setNotice({ tone: 'error', text: failure.message }));
  }, [returnedOrder, onPurchased]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/plans', { signal: controller.signal })
      .then(response => (response.ok ? response.json() : Promise.reject()))
      .then(data => { setPlans(data.plans || []); setPaymentsOn(data.payments !== false); })
      .catch(() => { if (!controller.signal.aborted) setPlans([]); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!phonePlan) return undefined;
    const onKey = event => { if (event.key === 'Escape' && !busyPlan) { setPhonePlan(null); setPhoneError(''); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phonePlan, busyPlan]);

  async function buy(plan, mobile) {
    setSelected(plan.id);
    setNotice(null);
    setBusyPlan(plan.id);
    try {
      const receipt = await buyPlan(plan.id, mobile);
      setPhonePlan(null);
      setPhoneError('');
      if (receipt) onPurchased(receipt);
      else setNotice({ tone: 'info', text: 'Payment cancelled. No money was taken.' });
    } catch (failure) {
      if (failure.code === 'phone' || failure.code === 'phone_in_use') {
        setPhonePlan(plan);
        setPhoneError(mobile ? failure.message : '');
      } else {
        setNotice({ tone: 'error', text: failure.message });
      }
    } finally {
      setBusyPlan(null);
    }
  }

  function submitPhone(event) {
    event.preventDefault();
    if (!phonePlan || busyPlan) return;
    const cleaned = validateIndianMobile(phone);
    if (!cleaned) {
      setPhoneError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    void buy(phonePlan, cleaned);
  }

  function closePhoneModal() {
    if (busyPlan) return;
    setPhonePlan(null);
    setPhoneError('');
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

      {phonePlan && (
        <div className="app-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closePhoneModal(); }}>
          <form className="app-dialog bc-phone-dialog" role="dialog" aria-modal="true" aria-labelledby="bc-phone-title" onSubmit={submitPhone}>
            <div className="bc-phone-dialog-head">
              <h3 id="bc-phone-title">Mobile number for payment</h3>
              <button type="button" className="cr-icon-btn" onClick={closePhoneModal} disabled={!!busyPlan} aria-label="Close"><X size={16} /></button>
            </div>
            <p>Cashfree needs a valid Indian mobile number for {phonePlan.name}. It will be saved to your account for future payments.</p>
            <div className="bc-phone-row">
              <span className="bc-phone-prefix">+91</span>
              <input id="bc-phone-input" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} placeholder="98112 34567"
                aria-label="10-digit Indian mobile number" value={phone} onChange={event => { setPhone(event.target.value); setPhoneError(''); }} autoFocus />
            </div>
            {phoneError && <p className="bc-phone-error" role="alert">{phoneError}</p>}
            <div className="app-dialog-actions">
              <button type="button" className="cr-btn cr-btn-secondary" onClick={closePhoneModal} disabled={!!busyPlan}>Cancel</button>
              <button type="submit" className="cr-btn cr-btn-primary" disabled={!!busyPlan || phone.replace(/\D/g, '').length < 10}>
                {busyPlan ? <><Loader2 size={15} className="cr-spin" /> Opening payment…</> : `Continue to pay ${rupees(phonePlan.price)}`}
              </button>
            </div>
          </form>
        </div>
      )}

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
        <p><ShieldCheck size={14} /> Secure payment by Cashfree Payments: UPI, cards, netbanking and wallets. Prices include GST.</p>
        <p>Credits are added as soon as the payment goes through. Purchased credits are not refundable once used; if a payment fails, no money is taken, and anything debited by mistake is returned automatically by Cashfree or your bank.</p>
      </footer>
    </>
  );
}
