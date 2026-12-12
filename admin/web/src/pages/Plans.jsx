// Plans: every credit pack with its live price and sales; edit a pack (price, credits, lines, offer) or add one.
import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Star } from 'lucide-react';
import { adminFetch, count, rupees, shortDate } from '../admin-api.js';
import { Field, Modal } from '../components/Modal.jsx';

const OFFER = { live: ['Offer live', 'is-good'], ended: ['Offer ended', 'is-bad'], off: null };

export function Plans() {
  const [plans, setPlans] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [flash, setFlash] = useState('');
  const load = useCallback(() => adminFetch('/plans').then(body => { setPlans(body.plans); setError(''); }).catch(err => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);
  const saved = message => { setEditing(null); setFlash(message); load(); setTimeout(() => setFlash(''), 4000); };

  return (
    <>
      <header className="ad-head">
        <div><h1>Plans</h1><p className="ad-muted">Credit packs on the pricing page and the Buy credits page. Changes show at once; old purchases keep the price they paid.</p></div>
        <button className="ad-btn" onClick={() => setEditing('new')}><Plus size={14} /> New pack</button>
      </header>
      {flash && <div className="ad-success">{flash}</div>}
      {error && <div className="ad-alert">{error}</div>}
      {!plans && !error && <div className="ad-empty">Loading…</div>}
      <div className="ad-plans">
        {plans?.map(plan => {
          const offer = OFFER[plan.offerState];
          return (
            <article key={plan.id} className={`ad-plan ${plan.active ? '' : 'is-hidden'}`}>
              <div className="ad-plan-top">
                <h2 className="ad-plan-name">{plan.name}{plan.popular && <Star size={13} className="ad-star" />}</h2>
                <button className="ad-icon-btn" onClick={() => setEditing(plan)} aria-label={`Edit ${plan.name}`}><Pencil size={15} /></button>
              </div>
              <div className="ad-plan-price">
                {plan.live.mrp && <s>{rupees(plan.live.mrp)}</s>}<b>{rupees(plan.live.price)}</b>
              </div>
              <p className="ad-muted ad-tight">{count(plan.credits)} credits · about {rupees(Math.round(plan.live.price / plan.credits))} a reel</p>
              <div className="ad-plan-badges">
                {!plan.active && <span className="ad-badge">Hidden</span>}
                {plan.popular && <span className="ad-badge">Most popular</span>}
                {offer && <span className={`ad-badge ${offer[1]}`}>{offer[0]}</span>}
                {plan.offerState === 'live' && <span className="ad-badge">{plan.live.offer.label}{plan.offer.endsAt ? ` · ends ${shortDate(plan.offer.endsAt)}` : ''}</span>}
              </div>
              <ul className="ad-plan-lines">{plan.features.map(line => <li key={line}>{line}</li>)}</ul>
              <div className="ad-plan-foot"><span>Sold {count(plan.sold)}</span><span>{rupees(plan.revenue)}</span></div>
            </article>
          );
        })}
      </div>
      {editing && <PlanEditor plan={editing === 'new' ? null : editing} nextOrder={(plans?.length ?? 0) + 1} onClose={() => setEditing(null)} onSaved={saved} />}
    </>
  );
}

export const toLocalInput = value => {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function Switch({ checked, onChange, label, hint }) {
  return (
    <label className="ad-switch">
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      <span className="ad-switch-track" aria-hidden="true" />
      <span className="ad-switch-text"><b>{label}</b>{hint && <small>{hint}</small>}</span>
    </label>
  );
}

function PlanEditor({ plan, nextOrder, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    name: plan?.name ?? '', credits: plan ? String(plan.credits) : '', price: plan ? String(plan.price) : '',
    features: (plan?.features ?? []).join('\n'), popular: plan?.popular ?? false, active: plan?.active ?? true,
    sortOrder: String(plan?.sortOrder ?? nextOrder),
    offerActive: plan?.offer.active ?? false, offerPrice: plan?.offer.price != null ? String(plan.offer.price) : '',
    offerLabel: plan?.offer.label ?? '', offerEnds: toLocalInput(plan?.offer.endsAt),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = key => value => setForm(current => ({ ...current, [key]: value }));
  const input = key => ({ value: form[key], onChange: event => set(key)(event.target.value) });

  const price = Number(form.price) || 0;
  const credits = Number(form.credits) || 0;
  const offerPrice = Number(form.offerPrice);
  const offerOn = form.offerActive && form.offerPrice !== '' && offerPrice < price;
  const shown = offerOn ? offerPrice : price;
  const label = form.offerLabel.trim() || (offerOn && price ? `Save ${Math.round((1 - offerPrice / price) * 100)}%` : '');

  const save = async () => {
    setBusy(true); setError('');
    const body = {
      name: form.name, credits: Number(form.credits), price: Number(form.price),
      features: form.features.split('\n').map(line => line.trim()).filter(Boolean),
      popular: form.popular, active: form.active, sortOrder: Number(form.sortOrder) || 0,
      offer: {
        active: form.offerActive, price: form.offerPrice === '' ? null : Number(form.offerPrice),
        label: form.offerLabel.trim() || null, endsAt: form.offerEnds ? new Date(form.offerEnds).toISOString() : null,
      },
    };
    try {
      await adminFetch(plan ? `/plans/${plan.id}` : '/plans', { method: plan ? 'PUT' : 'POST', body: JSON.stringify(body) });
      onSaved(plan ? `${form.name} saved.` : `${form.name} added.`);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={plan ? `Edit ${plan.name}` : 'New pack'} onClose={onClose} busy={busy} footer={<>
      <button className="ad-btn ad-btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
      <button className="ad-btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
    </>}>
      <div className="ad-field-row">
        <Field label="Name"><input {...input('name')} maxLength={40} autoFocus={!plan} /></Field>
        <Field label="Order on the page" hint="Smaller comes first."><input type="number" min="0" {...input('sortOrder')} /></Field>
      </div>
      <div className="ad-field-row">
        <Field label="Credits"><input type="number" min="1" step="1" {...input('credits')} /></Field>
        <Field label="Normal price (₹, GST included)"><input type="number" min="1" step="1" {...input('price')} /></Field>
      </div>
      <Field label="Lines on the card" hint="One per line, up to 6. If you change the price, update any “About ₹… a reel” line.">
        <textarea rows={3} {...input('features')} />
      </Field>
      <div className="ad-field-row">
        <Switch checked={form.active} onChange={set('active')} label="Show on the site" hint="Off hides it from pricing and Buy." />
        <Switch checked={form.popular} onChange={set('popular')} label="Most popular" hint="Only one pack can have it." />
      </div>

      <div className="ad-section">
        <Switch checked={form.offerActive} onChange={set('offerActive')} label="Offer price" hint="Turn off any time; your offer details stay saved." />
        <div className={`ad-offer ${form.offerActive ? '' : 'is-off'}`}>
          <div className="ad-field-row">
            <Field label="Offer price (₹)"><input type="number" min="1" step="1" {...input('offerPrice')} disabled={!form.offerActive} /></Field>
            <Field label="Label (optional)" hint="Empty shows “Save N%”."><input {...input('offerLabel')} maxLength={30} placeholder="New Year offer" disabled={!form.offerActive} /></Field>
          </div>
          <Field label="Ends (optional)" hint="After this, the normal price comes back by itself. Your time zone.">
            <input type="datetime-local" {...input('offerEnds')} disabled={!form.offerActive} />
          </Field>
        </div>
      </div>

      {price > 0 && credits > 0 && (
        <div className="ad-summary">
          Cards will show {offerOn && <s>{rupees(price)}</s>} <b>{rupees(shown)}</b> for {count(credits)} credits (about {rupees(Math.round(shown / credits))} a reel)
          {offerOn && <> · <b>{label}</b>{form.offerEnds ? ` until ${shortDate(new Date(form.offerEnds))}` : ''}</>}
          {!form.active && <> · <b>hidden</b></>}
        </div>
      )}
      {error && <div className="ad-alert">{error}</div>}
    </Modal>
  );
}
