// One user's page: profile, numbers, actions (credits, manual sale, block) and their history, payments and reels.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Ban, Coins, IndianRupee, RotateCcw } from 'lucide-react';
import { adminFetch, count, rupees, shortDate } from '../admin-api.js';
import { Field, Modal } from '../components/Modal.jsx';

const REASONS = [
  ['gift', 'Gift', 'Gift from DYC Studio'],
  ['compensation', 'Compensation', 'Compensation from DYC Studio'],
  ['promotion', 'Promotion', 'Promotional credits'],
  ['correction', 'Correction', 'Balance correction'],
];
const LEDGER = {
  trial: 'Free trial', purchase: 'Credit pack', reel: 'New reel', plan: 'Scenes planned again', image: 'Picture redrawn',
  render: 'Rendered again', caption: 'Caption written again', refund: 'Refund', admin: 'From admin',
};
const STAGES = {
  started: 'Started', script: 'Script', voice: 'Voice', 'scenes-partial': 'Planning scenes', scenes: 'Scenes ready', pictures: 'Waiting for pictures',
  rendering: 'Rendering', 'render-failed': 'Render failed', refunded: 'Refunded',
};
const newId = () => crypto.randomUUID();

export function UserDetail({ id, go }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [tab, setTab] = useState('history');
  const [flash, setFlash] = useState('');
  const load = useCallback(() => adminFetch(`/users/${id}`).then(body => { setData(body); setError(''); }).catch(err => setError(err.message)), [id]);
  useEffect(() => { load(); }, [load]);
  const done = message => { setDialog(null); setFlash(message); load(); setTimeout(() => setFlash(''), 4000); };

  const back = <a className="ad-backlink" href="/admin/users" onClick={event => go('users', event)}><ArrowLeft size={14} /> Users</a>;
  if (error && !data) return <>{back}<div className="ad-alert">{error}</div></>;
  if (!data) return <>{back}<div className="ad-empty">Loading…</div></>;
  const { user } = data;

  return (
    <>
      {back}
      <header className="ad-head">
        <div>
          <h1>{user.name || user.email}{user.owner && <span className="ad-badge">You</span>}{user.blocked && <span className="ad-badge is-bad">Blocked</span>}</h1>
          <p className="ad-muted">{user.email}{user.mobile ? ` · ${user.mobile}` : ''} · joined {shortDate(user.joinedAt)}</p>
        </div>
        <div className="ad-actions">
          <button className="ad-btn ad-btn-ghost" onClick={() => setDialog('credits')} disabled={user.blocked}><Coins size={14} /> Credits</button>
          <button className="ad-btn ad-btn-ghost" onClick={() => setDialog('sale')} disabled={user.blocked}><IndianRupee size={14} /> Manual sale</button>
          {!user.owner && (user.blocked
            ? <button className="ad-btn ad-btn-ghost" onClick={() => setDialog('unblock')}><RotateCcw size={14} /> Unblock</button>
            : <button className="ad-btn ad-btn-danger" onClick={() => setDialog('block')}><Ban size={14} /> Block</button>)}
        </div>
      </header>
      {flash && <div className="ad-success">{flash}</div>}
      {user.blocked && <div className="ad-note">This account is blocked: they can't sign in to the studio. Unblock to give credits or record a sale.</div>}

      <div className="ad-stats ad-group">
        <div className="ad-stat is-accent"><span>Credits</span><b>{count(user.credits)}</b></div>
        <div className="ad-stat"><span>Reels</span><b>{count(data.reels.total)}</b></div>
        <div className="ad-stat"><span>Spent</span><b>{rupees(data.spent)}</b></div>
        <div className="ad-stat"><span>Instagram</span>
          {data.instagram ? <><b className="ad-stat-text">@{data.instagram.username}</b>
            <small>{data.instagram.status === 'active' ? 'Connected' : 'Needs reconnect'} · {data.instagram.published} posted{data.instagram.scheduled ? ` · ${data.instagram.scheduled} scheduled` : ''}</small></>
            : <b className="ad-stat-text ad-faint">Not connected</b>}
        </div>
      </div>

      <div className="ad-tabs ad-tabs-line">
        {[['history', 'Credit history'], ['payments', `Payments (${data.payments.length})`], ['reels', `Reels (${data.reels.total})`]].map(([key, label]) => (
          <button key={key} className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      <section className="ad-panel">
        {tab === 'history' && (data.history.length ? (
          <table className="ad-table"><thead><tr><th>Date</th><th>What</th><th className="num">Change</th><th className="num">Balance</th></tr></thead><tbody>
            {data.history.map(line => (
              <tr key={line.id}><td>{shortDate(line.createdAt)}</td><td>{LEDGER[line.reason] || line.reason}{line.note && <small>{line.note}</small>}</td>
                <td className={`num ${line.change > 0 ? 'ad-good' : ''}`}>{line.change > 0 ? '+' : ''}{count(line.change)}</td><td className="num">{count(line.balanceAfter)}</td></tr>
            ))}
          </tbody></table>) : <p className="ad-muted">No credit changes yet.</p>)}
        {tab === 'payments' && (data.payments.length ? (
          <table className="ad-table"><thead><tr><th>Date</th><th>Pack</th><th className="num">Amount</th><th>Status</th><th>Payment / reference</th></tr></thead><tbody>
            {data.payments.map(payment => (
              <tr key={payment.id}>
                <td>{shortDate(payment.paidAt || payment.createdAt)}</td>
                <td>{payment.plan} · {count(payment.credits)} credits{payment.note && <small>{payment.note}</small>}</td>
                <td className="num">{rupees(payment.amount)}</td>
                <td><span className={`ad-badge ${payment.status === 'paid' ? 'is-good' : payment.status === 'failed' ? 'is-bad' : ''}`}>{payment.status === 'created' ? 'incomplete' : payment.status}</span>
                  <span className="ad-badge">{payment.source === 'manual' ? `Manual · ${payment.method}` : payment.method}</span>{payment.test && <span className="ad-badge is-test">Test</span>}
                  {payment.failureReason && <small>{payment.failureReason}</small>}</td>
                <td className="ad-mono">{payment.reference || '—'}</td>
              </tr>
            ))}
          </tbody></table>) : <p className="ad-muted">No payments yet.</p>)}
        {tab === 'reels' && (data.reels.latest.length ? (
          <table className="ad-table"><thead><tr><th>Reel</th><th>Stage</th><th>Started</th></tr></thead><tbody>
            {data.reels.latest.map(reel => (
              <tr key={reel.id}><td>{reel.title}</td><td>{reel.hasVideo ? <span className="ad-badge is-good">Video ready</span> : STAGES[reel.stage] || reel.stage || '—'}</td><td>{shortDate(reel.createdAt)}</td></tr>
            ))}
          </tbody></table>) : <p className="ad-muted">No reels yet.</p>)}
        {tab === 'reels' && data.reels.total > data.reels.latest.length && <p className="ad-muted">Showing the latest {data.reels.latest.length}.</p>}
      </section>

      {dialog === 'credits' && <CreditsDialog user={user} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === 'sale' && <SaleDialog user={user} onClose={() => setDialog(null)} onDone={done} />}
      {(dialog === 'block' || dialog === 'unblock') && <BlockDialog user={user} block={dialog === 'block'} onClose={() => setDialog(null)} onDone={done} />}
    </>
  );
}

function useSubmit(onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (path, body, message) => {
    setBusy(true); setError('');
    try { await adminFetch(path, { method: 'POST', body: JSON.stringify(body) }); onDone(message); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  return { busy, error, submit };
}

function CreditsDialog({ user, onClose, onDone }) {
  const [direction, setDirection] = useState('add');
  const [credits, setCredits] = useState('');
  const [reason, setReason] = useState('gift');
  const [note, setNote] = useState('');
  const requestId = useMemo(newId, []);
  const { busy, error, submit } = useSubmit(onDone);
  const amount = Number(credits);
  const after = user.credits + (direction === 'add' ? 1 : -1) * (amount || 0);
  const label = REASONS.find(([key]) => key === reason)[2];
  const valid = amount > 0 && after >= 0;
  const send = () => submit(`/users/${user.id}/credits`, { direction, credits: amount, reason, note, requestId },
    `${direction === 'add' ? 'Added' : 'Removed'} ${count(amount)} credits.`);
  return (
    <Modal title="Give or remove credits" onClose={onClose} busy={busy} footer={<>
      <button className="ad-btn ad-btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
      <button className="ad-btn" onClick={send} disabled={busy || !valid}>{busy ? 'Saving…' : direction === 'add' ? `Add ${count(amount || 0)} credits` : `Remove ${count(amount || 0)} credits`}</button>
    </>}>
      <div className="ad-tabs">{[['add', 'Add'], ['remove', 'Remove']].map(([key, text]) => (
        <button key={key} className={direction === key ? 'is-active' : ''} onClick={() => setDirection(key)}>{text}</button>
      ))}</div>
      <Field label="Credits" hint="Whole credits or quarters (0.25)."><input type="number" min="0.25" step="0.25" value={credits} onChange={event => setCredits(event.target.value)} autoFocus /></Field>
      <Field label="Reason"><select value={reason} onChange={event => setReason(event.target.value)}>{REASONS.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></Field>
      <Field label="Private note (optional)" hint="Only in your audit log, not shown to the user."><input value={note} maxLength={300} onChange={event => setNote(event.target.value)} /></Field>
      <div className="ad-summary">
        They'll see <b>“{label}”</b> in their credit history.<br />
        Balance: {count(user.credits)} → <b className={after < 0 ? 'ad-bad' : ''}>{count(after)}</b>
        {after < 0 && <> · they don't have that many credits</>}
      </div>
      {error && <div className="ad-alert">{error}</div>}
    </Modal>
  );
}

function SaleDialog({ user, onClose, onDone }) {
  const [options, setOptions] = useState(null);
  const [planId, setPlanId] = useState('');
  const [credits, setCredits] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('UPI');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const requestId = useMemo(newId, []);
  const { busy, error, submit } = useSubmit(onDone);
  useEffect(() => { adminFetch('/sale-options').then(setOptions).catch(() => setOptions({ plans: [], methods: ['UPI', 'Bank transfer', 'Cash', 'Other'] })); }, []);
  const pick = id => {
    setPlanId(id);
    const plan = options.plans.find(item => item.id === id);
    if (plan) { setCredits(String(plan.credits)); setAmount(String(plan.price)); }
  };
  const valid = planId && Number(credits) > 0 && amount !== '' && Number(amount) >= 0;
  const send = () => submit(`/users/${user.id}/sale`, { planId, credits: Number(credits), amount: Number(amount), method, reference, note, requestId },
    `Sale recorded: ${count(credits)} credits, ${rupees(amount)}.`);
  return (
    <Modal title="Record a manual sale" onClose={onClose} busy={busy} footer={<>
      <button className="ad-btn ad-btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
      <button className="ad-btn" onClick={send} disabled={busy || !valid}>{busy ? 'Saving…' : 'Record sale'}</button>
    </>}>
      <p className="ad-muted ad-tight">For payments taken outside online checkout (UPI, bank transfer, cash). It counts in revenue and shows in their payments.</p>
      <Field label="Pack">
        <select value={planId} onChange={event => pick(event.target.value)} disabled={!options} autoFocus>
          <option value="" disabled>{options ? 'Choose a pack' : 'Loading…'}</option>
          {options?.plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} · {plan.credits} credits · {rupees(plan.price)}</option>)}
          <option value="custom">Custom (enterprise or personal deal)</option>
        </select>
      </Field>
      <div className="ad-field-row">
        <Field label="Credits"><input type="number" min="0.25" step="0.25" value={credits} onChange={event => setCredits(event.target.value)} /></Field>
        <Field label="Amount received (₹)"><input type="number" min="0" step="1" value={amount} onChange={event => setAmount(event.target.value)} /></Field>
      </div>
      <div className="ad-field-row">
        <Field label="Paid by"><select value={method} onChange={event => setMethod(event.target.value)}>{(options?.methods || ['UPI']).map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Reference (optional)" hint="UTR or transaction number."><input value={reference} maxLength={100} onChange={event => setReference(event.target.value)} /></Field>
      </div>
      <Field label="Private note (optional)"><input value={note} maxLength={300} onChange={event => setNote(event.target.value)} /></Field>
      {valid && <div className="ad-summary">Adds <b>{count(credits)} credits</b> to {user.name || user.email} and <b>{rupees(amount)}</b> to revenue.</div>}
      {error && <div className="ad-alert">{error}</div>}
    </Modal>
  );
}

function BlockDialog({ user, block, onClose, onDone }) {
  const { busy, error, submit } = useSubmit(onDone);
  return (
    <Modal title={block ? 'Block this user?' : 'Unblock this user?'} onClose={onClose} busy={busy} footer={<>
      <button className="ad-btn ad-btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
      <button className={`ad-btn ${block ? 'ad-btn-danger-solid' : ''}`} disabled={busy}
        onClick={() => submit(`/users/${user.id}/block`, { blocked: block }, block ? 'User blocked.' : 'User unblocked.')}>{busy ? 'Saving…' : block ? 'Block' : 'Unblock'}</button>
    </>}>
      <p className="ad-muted ad-tight">{block
        ? `${user.name || user.email} won't be able to sign in to the studio. Their reels, credits and payments stay, and you can unblock them any time.`
        : `${user.name || user.email} will be able to sign in and use their credits again.`}</p>
      {error && <div className="ad-alert">{error}</div>}
    </Modal>
  );
}
