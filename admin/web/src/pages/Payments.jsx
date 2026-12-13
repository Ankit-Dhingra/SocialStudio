// Payments: Cashfree and manual payments with date, status and source filters, totals for the filter, and a CSV export.
// On top, the Cashfree mode switch (test = sandbox, live = real money).
import React, { useEffect, useMemo, useState } from 'react';
import { CreditCard, Download, Search } from 'lucide-react';
import { adminDownload, adminFetch, count, rupees, shortDate } from '../admin-api.js';

const RANGES = [['today', 'Today'], ['7d', '7 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['all', 'All time'], ['custom', 'Custom']];
const STATUSES = [['all', 'All'], ['paid', 'Paid'], ['failed', 'Failed'], ['incomplete', 'Incomplete']];
const SOURCES = [['all', 'All'], ['online', 'Online'], ['manual', 'Manual'], ['test', 'Test']];
const TONE = { paid: 'is-good', failed: 'is-bad', cancelled: '', incomplete: '' };
const day = value => value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : null;

function Tabs({ options, value, onChange }) {
  return <div className="ad-tabs">{options.map(([id, label]) => (
    <button key={id} className={value === id ? 'is-active' : ''} onClick={() => onChange(id)}>{label}</button>
  ))}</div>;
}

const MODE_TEXT = {
  test: 'Test mode (Cashfree sandbox): payments are not real money and stay out of revenue.',
  live: 'Live mode: customers pay real money.',
};

/** Cashfree test / live switch. "Follow .env" goes back to CASHFREE_MODE. */
function GatewayMode() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { adminFetch('/payments/settings').then(setState).catch(err => setError(err.message)); }, []);

  const choose = async mode => {
    if (mode === 'live' && !window.confirm('Switch payments to LIVE? Customers will be charged real money from now on.')) return;
    setBusy(true); setError('');
    try { setState(await adminFetch('/payments/settings', { method: 'PUT', body: JSON.stringify({ mode }) })); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (!state) return error ? <div className="ad-alert">{error}</div> : null;
  return (
    <section className={`ad-panel ad-gateway is-${state.enabled ? state.mode : 'off'}`}>
      <div className="ad-gateway-text">
        <CreditCard size={18} />
        <div>
          <b>Cashfree · {state.mode === 'live' ? 'Live' : 'Test'}{!state.enabled && ' · switched off'}</b>
          <small>{state.enabled ? MODE_TEXT[state.mode] : `No ${state.mode} keys in .env, so customers can't pay.`}
            {' '}{state.source === 'admin' ? 'Set here.' : 'From CASHFREE_MODE in .env.'}</small>
        </div>
      </div>
      <div className="ad-gateway-actions">
        <div className="ad-tabs">
          {['test', 'live'].map(mode => (
            <button key={mode} className={state.mode === mode ? 'is-active' : ''} disabled={busy || state.mode === mode || !state.keys[mode]}
              title={state.keys[mode] ? '' : `Add CASHFREE_${mode.toUpperCase()}_APP_ID and CASHFREE_${mode.toUpperCase()}_SECRET_KEY to .env`}
              onClick={() => choose(mode)}>{mode === 'test' ? 'Test' : 'Live'}</button>
          ))}
        </div>
        {state.source === 'admin' && <button className="ad-btn ad-btn-ghost" disabled={busy} onClick={() => choose('env')}>Follow .env</button>}
      </div>
      {error && <div className="ad-alert">{error}</div>}
    </section>
  );
}

export function Payments({ go }) {
  const [range, setRange] = useState('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('all');
  const [source, setSource] = useState('all');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => { const timer = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(timer); }, [q]);
  const params = useMemo(() => {
    const p = new URLSearchParams({ range, status, source, q: query, mine: mine ? '1' : '0' });
    if (range === 'custom') { if (from) p.set('from', from); if (to) p.set('to', to); }
    return p;
  }, [range, from, to, status, source, query, mine]);
  useEffect(() => { setPage(1); }, [params]);
  useEffect(() => {
    let live = true;
    const withPage = new URLSearchParams(params); withPage.set('page', String(page));
    adminFetch(`/payments?${withPage}`).then(body => { if (live) { setData(body); setError(''); } }).catch(err => live && setError(err.message));
    return () => { live = false; };
  }, [params, page]);

  const download = async () => {
    setDownloading(true);
    try { await adminDownload(`/payments.csv?${params}`); } catch (err) { setError(err.message); } finally { setDownloading(false); }
  };
  const t = data?.totals;
  const rangeText = data ? (data.range.start || data.range.end ? `${day(data.range.start) ?? 'Start'} – ${day(data.range.end) ?? 'today'}` : 'All time') : '';

  return (
    <>
      <header className="ad-head">
        <div><h1>Payments</h1><p className="ad-muted">{rangeText}{mine ? '' : ' · your own test purchases left out'}</p></div>
        <button className="ad-btn ad-btn-ghost" onClick={download} disabled={downloading || !data?.total}><Download size={14} /> {downloading ? 'Preparing…' : 'Export CSV'}</button>
      </header>

      <GatewayMode />

      <div className="ad-toolbar">
        <Tabs options={RANGES} value={range} onChange={setRange} />
        {range === 'custom' && <div className="ad-dates">
          <input type="date" value={from} onChange={event => setFrom(event.target.value)} aria-label="From" />
          <span>to</span>
          <input type="date" value={to} onChange={event => setTo(event.target.value)} aria-label="To" />
        </div>}
      </div>
      <div className="ad-toolbar">
        <Tabs options={STATUSES} value={status} onChange={setStatus} />
        <Tabs options={SOURCES} value={source} onChange={setSource} />
        <label className="ad-search"><Search size={15} /><input value={q} onChange={event => setQ(event.target.value)} placeholder="Search email, pack, payment id or reference" /></label>
        <label className="ad-check"><input type="checkbox" checked={mine} onChange={event => setMine(event.target.checked)} /> Include mine</label>
      </div>
      {error && <div className="ad-alert">{error}</div>}

      {t && <div className="ad-stats ad-group">
        <div className="ad-stat is-accent"><span>Received</span><b>{rupees(t.paid)}</b><small>{count(t.paidCount)} paid · {count(t.credits)} credits</small></div>
        <div className="ad-stat"><span>Online (Cashfree)</span><b>{rupees(t.online)}</b><small>{count(t.onlineCount)} payments{t.testCount ? ` · ${count(t.testCount)} test left out` : ''}</small></div>
        <div className="ad-stat"><span>Manual</span><b>{rupees(t.manual)}</b><small>{count(t.manualCount)} sales</small></div>
        <div className="ad-stat"><span>Not completed</span><b>{count(t.failed + t.incomplete)}</b><small>{count(t.failed)} failed or cancelled · {count(t.incomplete)} incomplete</small></div>
      </div>}

      <section className="ad-panel">
        {!data ? <p className="ad-muted">Loading…</p> : data.payments.length === 0 ? <p className="ad-muted">No payments match these filters.</p> : (
          <table className="ad-table ad-table-click">
            <thead><tr><th>Date</th><th>User</th><th>Pack</th><th className="num">Amount</th><th>Status</th><th>Payment id / reference</th></tr></thead>
            <tbody>{data.payments.map(p => (
              <tr key={p.id} onClick={event => go('users', event, p.user.id)} title="Open this user">
                <td>{shortDate(p.date)}</td>
                <td><b>{p.user.name || '—'}</b><small>{p.user.email || p.user.id}</small></td>
                <td>{p.plan}<small>{count(p.credits)} credits</small></td>
                <td className="num">{rupees(p.amount)}</td>
                <td><span className={`ad-badge ${TONE[p.status] ?? ''}`}>{p.status}</span><span className="ad-badge">{p.source === 'manual' ? `Manual · ${p.method}` : p.method}</span>{p.test && <span className="ad-badge is-test">Test</span>}
                  {p.failureReason && p.status !== 'cancelled' && <small>{p.failureReason}</small>}</td>
                <td className="ad-mono">{p.reference || '—'}{p.orderId && <small>{p.orderId}</small>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
      {data && data.pages > 1 && (
        <div className="ad-pager">
          <button className="ad-btn ad-btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {data.page} of {data.pages} · {count(data.total)} payments</span>
          <button className="ad-btn ad-btn-ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </>
  );
}
