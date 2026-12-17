// Overview: users, money, reels, credits and contact messages at a glance. Your own account is left out.
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { adminFetch, count, rupees, shortDate } from '../admin-api.js';

function Stat({ label, value, note, tone }) {
  return <div className={`ad-stat ${tone ? `is-${tone}` : ''}`}><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>;
}

function Group({ title, children, action }) {
  return <section className="ad-group"><div className="ad-group-head"><h2>{title}</h2>{action}</div><div className="ad-stats">{children}</div></section>;
}

export function Overview({ go }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try { setData(await adminFetch('/overview')); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <header className="ad-head">
        <div><h1>Overview</h1><p className="ad-muted">Your own account is left out of these numbers. Days are in Indian time.</p></div>
        <button className="ad-btn ad-btn-ghost" onClick={load} disabled={busy}><RefreshCw size={14} className={busy ? 'ad-spin' : ''} /> Refresh</button>
      </header>
      {error && <div className="ad-alert">{error}</div>}
      {!data && !error && <div className="ad-empty">Loading…</div>}
      {data && <>
        {data.paymentsMode !== 'live' && (
          <div className="ad-note"><AlertTriangle size={16} />
            {data.paymentsMode === 'test' ? 'Cashfree is in test mode: customers can only make test payments (switch in Payments).' : 'Payments are switched off (no Cashfree keys for the current mode).'}
          </div>
        )}
        {data.costAlert && (
          <div className="ad-note"><AlertTriangle size={16} />
            API cost today is ₹{Math.round(data.costAlert.cost).toLocaleString('en-IN')}, over your ₹{data.costAlert.limit.toLocaleString('en-IN')} daily limit
            {data.costAlert.unpricedCalls ? ` (and ${data.costAlert.unpricedCalls} calls have no price yet)` : ''}. <a href="/admin/usage" onClick={event => go('usage', event)}>Check API usage →</a>
          </div>
        )}
        <Group title="Money" action={<a href="/admin/payments" onClick={event => go('payments', event)}>Payments →</a>}>
          <Stat label="This month" value={rupees(data.revenue.month)} note={`${count(data.revenue.monthPayments)} payments`} tone="accent" />
          <Stat label="Today" value={rupees(data.revenue.today)} />
          <Stat label="All time" value={rupees(data.revenue.all)} note={`${count(data.revenue.payments)} payments`} />
          <Stat label="Paying users" value={count(data.users.paying)} note={data.users.total ? `${Math.round(data.users.paying / data.users.total * 100)}% of users` : null} />
        </Group>
        <Group title="Users">
          <Stat label="Total" value={count(data.users.total)} />
          <Stat label="New today" value={count(data.users.newToday)} />
          <Stat label="New in 7 days" value={count(data.users.newWeek)} />
          <Stat label="Blocked" value={count(data.users.blocked)} />
        </Group>
        <Group title="Reels">
          <Stat label="Created" value={count(data.reels.created)} note={`${count(data.reels.today)} today`} />
          <Stat label="Finished videos" value={count(data.reels.finished)} />
          <Stat label="Failed / refunded" value={`${count(data.reels.failed)} / ${count(data.reels.refunded)}`} tone={data.reels.failed ? 'warn' : null} />
          <Stat label="In the queue now" value={count(data.reels.planning + data.reels.rendering)} note={`${data.reels.planning} planning · ${data.reels.rendering} rendering`} />
        </Group>
        <Group title="Credits">
          <Stat label="Sold" value={count(data.credits.sold)} />
          <Stat label="Given free" value={count(data.credits.free)} note="Trials and gifts" />
          <Stat label="Used" value={count(data.credits.used)} />
          <Stat label="Unused (owed)" value={count(data.credits.owed)} note="Reels people can still make" />
        </Group>
        <Group title="Contact us" action={<a href="/admin/contact" onClick={event => go('contact', event)}>Open →</a>}>
          <Stat label="New messages" value={count(data.contact.new)} tone={data.contact.new ? 'accent' : null} />
        </Group>

        <div className="ad-two">
          <section className="ad-panel">
            <h2>Newest users</h2>
            {data.recentUsers.length ? <table className="ad-table"><thead><tr><th>User</th><th>Credits</th><th>Joined</th></tr></thead><tbody>
              {data.recentUsers.map(user => <tr key={user.id}><td><b>{user.name || '—'}</b><small>{user.email}</small></td><td>{count(user.credits)}</td><td>{shortDate(user.joinedAt)}</td></tr>)}
            </tbody></table> : <p className="ad-muted">No users yet.</p>}
          </section>
          <section className="ad-panel">
            <h2>Latest payments</h2>
            {data.recentPayments.length ? <table className="ad-table"><thead><tr><th>User</th><th>Pack</th><th>Amount</th><th>Paid</th></tr></thead><tbody>
              {data.recentPayments.map(payment => <tr key={payment.id}><td>{payment.email || '—'}</td><td>{payment.plan}</td><td>{rupees(payment.amount)}</td><td>{shortDate(payment.paidAt)}</td></tr>)}
            </tbody></table> : <p className="ad-muted">No payments yet.</p>}
          </section>
        </div>
      </>}
    </>
  );
}
