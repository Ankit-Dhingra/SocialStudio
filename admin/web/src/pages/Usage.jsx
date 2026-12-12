// API usage: what the AI services cost, per day, per service, per reel and per user, against the price of a reel in each
// pack. Three tabs: Overview, Calls (every call) and Prices (what each service charges; costs are worked out from these).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { adminFetch, count, rupees, shortDate } from '../admin-api.js';

const RANGES = [['today', 'Today'], ['7d', '7 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['all', 'All time'], ['custom', 'Custom']];
const PROVIDERS = { gemini: 'Gemini', groq: 'Groq', sarvam: 'Sarvam', elevenlabs: 'ElevenLabs', cloudflare: 'Cloudflare' };
const KINDS = { text: 'Script & plan', voice: 'Voice', transliterate: 'Hinglish spelling', transcribe: 'Voice timing', image: 'Pictures' };
const providerName = id => PROVIDERS[id] ?? id;

/** Small API costs need paise: ₹0.042 → "₹0.042", ₹12.5 → "₹12.50". */
export function inr(value) {
  if (value === null || value === undefined) return '—';
  if (value === 0) return '₹0';
  const digits = Math.abs(value) < 1 ? 3 : 2;
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: Math.abs(value) < 1 ? 0 : 2, maximumFractionDigits: digits })}`;
}

/** The units of a service in words: tokens, characters, audio minutes or pictures. */
export function unitsText(kind, units) {
  const k = value => value >= 1e6 ? `${(value / 1e6).toFixed(2)}M` : value >= 1e3 ? `${(value / 1e3).toFixed(1)}K` : String(Math.round(value));
  if (kind === 'text') return `${k(units.inputTokens || 0)} in · ${k(units.outputTokens || 0)} out tokens`;
  if (kind === 'voice' || kind === 'transliterate') return `${k(units.characters || 0)} characters`;
  if (kind === 'transcribe') return `${((units.seconds || 0) / 60).toFixed(1)} min audio`;
  if (kind === 'image') return `${count(units.images || 0)} pictures`;
  return '';
}

function Tabs({ options, value, onChange }) {
  return <div className="ad-tabs">{options.map(([id, label]) => (
    <button type="button" key={id} className={value === id ? 'is-active' : ''} onClick={() => onChange(id)}>{label}</button>
  ))}</div>;
}
const who = user => user?.email || (user?.id ? user.id : 'Not tied to a user');

// ---------- Overview ----------

function Overview({ data, onReel, onPrices }) {
  const t = data.totals;
  return (
    <>
      {(data.pricesMissing > 0) && (
        <div className="ad-note ad-note-row"><AlertTriangle size={15} />
          <span>{count(data.pricesMissing)} calls have no price yet, so the cost below leaves them out.</span>
          <button className="ad-btn ad-btn-ghost" onClick={onPrices}>Enter prices</button>
        </div>
      )}
      <div className="ad-stats ad-group">
        <div className="ad-stat is-accent"><span>API cost</span><b>{t.calls && data.pricesMissing === t.calls - t.failed ? '—' : inr(t.cost)}</b><small>{count(t.calls)} calls{t.failed ? ` · ${count(t.failed)} failed` : ''}{data.pricesMissing ? ` · ${count(data.pricesMissing)} not priced` : ''}</small></div>
        <div className="ad-stat"><span>Average per reel</span><b>{t.perReel?.cost != null ? inr(t.perReel.cost) : '—'}</b><small>{!t.perReel ? 'No reels yet' : t.perReel.cost == null ? `${t.perReel.calls.toFixed(1)} calls a reel · enter prices to see cost` : `${t.perReel.calls.toFixed(1)} calls a reel`}</small></div>
        <div className="ad-stat"><span>Reels made</span><b>{count(t.reelsMade)}</b><small>{count(t.reelsFinished)} finished · {count(t.reelsWithCalls)} with recorded calls</small></div>
        <div className="ad-stat"><span>Calls not for a reel</span><b>{count(t.unattributedCalls)}</b><small>e.g. pronunciation previews</small></div>
      </div>

      <section className="ad-panel ad-group">
        <h2>Price of a reel vs what it costs</h2>
        {t.perReel?.cost != null ? (
          <table className="ad-table">
            <thead><tr><th>Pack</th><th className="num">Price per reel</th><th className="num">API cost per reel</th><th className="num">Left per reel</th><th className="num">Margin</th></tr></thead>
            <tbody>{data.packs.map(pack => (
              <tr key={pack.id}>
                <td><b>{pack.name}</b><small>{rupees(pack.price)} · {count(pack.credits)} credits</small></td>
                <td className="num">{inr(pack.pricePerReel)}</td>
                <td className="num">{inr(t.perReel.cost)}</td>
                <td className={`num ${pack.margin < 0 ? 'is-bad-text' : ''}`}>{inr(pack.margin)}</td>
                <td className={`num ${pack.margin < 0 ? 'is-bad-text' : ''}`}>{pack.marginPct === null ? '—' : `${pack.marginPct.toFixed(1)}%`}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="ad-muted">{t.perReel ? 'Shows once every service used by these reels has a price (Prices tab).' : 'Shows once reels have recorded calls in this period.'}</p>}
        <p className="ad-muted ad-hint">One credit makes one reel. Uses the average API cost per reel in this period; the server, rendering and Cloudinary aren’t included, and free trial reels earn nothing.</p>
      </section>

      <section className="ad-panel ad-group">
        <h2>By service</h2>
        {data.services.length === 0 ? <p className="ad-muted">No calls in this period.</p> : (
          <table className="ad-table">
            <thead><tr><th>Service</th><th>Model</th><th className="num">Calls</th><th>Usage</th><th className="num">Cost</th></tr></thead>
            <tbody>{data.services.map(row => (
              <tr key={`${row.provider}|${row.kind}|${row.model}`}>
                <td><b>{providerName(row.provider)}</b><small>{KINDS[row.kind] ?? row.kind}</small></td>
                <td className="ad-mono">{row.model}</td>
                <td className="num">{count(row.calls)}{row.failed > 0 && <small>{count(row.failed)} failed</small>}</td>
                <td>{unitsText(row.kind, row)}</td>
                <td className="num">{row.cost === null ? <span className="ad-badge">no price</span> : inr(row.cost)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <div className="ad-two ad-group">
        <section className="ad-panel">
          <h2>By day</h2>
          {data.days.length === 0 ? <p className="ad-muted">No calls in this period.</p> : (
            <table className="ad-table">
              <thead><tr><th>Day</th><th className="num">Calls</th><th className="num">Cost</th></tr></thead>
              <tbody>{data.days.map(row => (
                <tr key={row.day}>
                  <td>{new Date(`${row.day}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}
                    <small>{Object.entries(row.providers).sort((a, b) => b[1] - a[1]).map(([id, value]) => `${providerName(id)} ${inr(value)}`).join(' · ') || ' '}</small></td>
                  <td className="num">{count(row.calls)}</td>
                  <td className="num">{inr(row.cost)}{row.unpriced > 0 && <small>+{count(row.unpriced)} unpriced</small>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </section>
        <section className="ad-panel">
          <h2>Costliest reels</h2>
          {data.reels.length === 0 ? <p className="ad-muted">No reels with calls in this period.</p> : (
            <table className="ad-table ad-table-click">
              <thead><tr><th>Reel</th><th className="num">Calls</th><th className="num">Cost</th></tr></thead>
              <tbody>{data.reels.map(reel => (
                <tr key={reel.reelId} onClick={() => onReel(reel.reelId)} title="See this reel's calls">
                  <td><b>{reel.title || 'Untitled reel'}</b><small>{who(reel.user)}{reel.finished ? '' : ' · not finished'}</small></td>
                  <td className="num">{count(reel.calls)}</td>
                  <td className="num">{reel.unpriced ? '—' : inr(reel.cost)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </section>
      </div>

      <section className="ad-panel ad-group">
        <h2>By user</h2>
        {data.users.length === 0 ? <p className="ad-muted">No users with reels or calls in this period.</p> : (
          <table className="ad-table">
            <thead><tr><th>User</th><th className="num">Reels made</th><th className="num">Calls</th><th className="num">API cost</th><th className="num">Per reel</th></tr></thead>
            <tbody>{data.users.map(row => (
              <tr key={String(row.user.id)}>
                <td><b>{row.user.name || who(row.user)}</b><small>{row.user.name ? row.user.email : ''}{row.user.owner ? ' (you)' : ''}</small></td>
                <td className="num">{count(row.reelsMade)}<small>{count(row.finished)} finished</small></td>
                <td className="num">{count(row.calls)}</td>
                <td className="num">{inr(row.cost)}</td>
                <td className="num">{row.reelsWithCalls ? inr(row.cost / row.reelsWithCalls) : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </>
  );
}

// ---------- Calls ----------

function Calls({ reel, setReel }) {
  const [provider, setProvider] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { setPage(1); }, [provider, status, reel]);
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ provider, status, reel, page: String(page) });
    adminFetch(`/usage/calls?${params}`).then(body => { if (live) { setData(body); setError(''); } }).catch(err => live && setError(err.message));
    return () => { live = false; };
  }, [provider, status, reel, page]);
  return (
    <>
      <div className="ad-toolbar">
        <Tabs options={[['all', 'All services'], ...(data?.providers ?? []).map(id => [id, providerName(id)])]} value={provider} onChange={setProvider} />
        <Tabs options={[['all', 'All'], ['ok', 'Worked'], ['failed', 'Failed']]} value={status} onChange={setStatus} />
        {reel && <button className="ad-chip" onClick={() => setReel('')}>Reel {reel.slice(8, 16)}… <X size={13} /></button>}
      </div>
      {error && <div className="ad-alert">{error}</div>}
      <section className="ad-panel">
        {!data ? <p className="ad-muted">Loading…</p> : data.calls.length === 0 ? <p className="ad-muted">No calls recorded yet.</p> : (
          <table className="ad-table">
            <thead><tr><th>Time</th><th>Service</th><th>Usage</th><th>User · reel</th><th className="num">Took</th><th className="num">Cost</th></tr></thead>
            <tbody>{data.calls.map(call => (
              <tr key={call.id}>
                <td>{shortDate(call.at)}</td>
                <td><b>{providerName(call.provider)}</b> <span className="ad-muted">{KINDS[call.kind] ?? call.kind}</span><small className="ad-mono">{call.model}</small></td>
                <td>{call.ok ? unitsText(call.kind, call.units) : <span className="ad-badge is-bad">failed{call.status ? ` · HTTP ${call.status}` : ''}</span>}</td>
                <td>{call.user?.email ?? '—'}<small className="ad-mono">{call.reelId ? <button className="ad-link" onClick={() => setReel(call.reelId)}>{call.reelId.slice(0, 20)}…</button> : 'not for a reel'}</small></td>
                <td className="num">{call.ms >= 1000 ? `${(call.ms / 1000).toFixed(1)} s` : `${call.ms} ms`}</td>
                <td className="num">{call.cost === null ? <span className="ad-badge">no price</span> : inr(call.cost)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
      {data && data.pages > 1 && (
        <div className="ad-pager">
          <button className="ad-btn ad-btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {data.page} of {data.pages} · {count(data.total)} calls</span>
          <button className="ad-btn ad-btn-ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </>
  );
}

// ---------- Prices ----------

const FIELDS = {
  text: [['input', 'Input, per 1M tokens'], ['output', 'Output, per 1M tokens']],
  voice: [['characters', 'Per 10,000 characters']],
  transliterate: [['characters', 'Per 10,000 characters']],
  transcribe: [['hours', 'Per hour of audio']],
  image: [['image', 'Per picture']],
};
const asText = value => (value === null || value === undefined ? '' : String(value));
const asNumber = text => (text.trim() === '' ? null : Number(text));

function Prices({ onSaved }) {
  const [rate, setRate] = useState('');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [busy, setBusy] = useState(false);
  const fill = body => {
    setRate(asText(body.usdToInr));
    setRows(body.rows.map(row => ({ ...row, input: asText(row.input), output: asText(row.output), characters: asText(row.characters), hours: asText(row.hours), image: asText(row.image) })));
  };
  useEffect(() => { adminFetch('/usage/prices').then(fill).catch(err => setError(err.message)); }, []);
  if (!rows) return error ? <div className="ad-alert">{error}</div> : <p className="ad-muted">Loading…</p>;

  const change = (index, key, value) => setRows(current => current.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const save = async () => {
    const payload = { usdToInr: asNumber(rate), rows: rows.map(row => ({
      provider: row.provider, kind: row.kind, model: row.model, currency: row.currency,
      input: asNumber(row.input), output: asNumber(row.output), characters: asNumber(row.characters), hours: asNumber(row.hours), image: asNumber(row.image),
    })) };
    if ([payload.usdToInr, ...payload.rows.flatMap(row => [row.input, row.output, row.characters, row.hours, row.image])].some(value => value !== null && !Number.isFinite(value))) {
      setError('Prices must be numbers, like 0.30.'); return;
    }
    setBusy(true); setError('');
    try { fill(await adminFetch('/usage/prices', { method: 'PUT', body: JSON.stringify(payload) })); setFlash('Prices saved. Costs everywhere now use them, older calls too.'); setTimeout(() => setFlash(''), 5000); onSaved(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const usesUsd = rows.some(row => row.currency === 'USD');
  return (
    <>
      <section className="ad-panel ad-group ad-prices-rate">
        <label className="ad-field"><span>Dollar rate (₹ for $1)</span>
          <input inputMode="decimal" value={rate} onChange={event => setRate(event.target.value)} placeholder="e.g. what your card was charged" />
          <small>{usesUsd && !rate ? 'Needed to turn dollar prices into rupees.' : 'Used for every price in dollars.'}</small>
        </label>
      </section>
      <section className="ad-panel ad-group">
        <table className="ad-table ad-prices">
          <thead><tr><th>Service</th><th>Model</th><th>Currency</th><th>Price</th><th className="num">Calls so far</th></tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={`${row.provider}|${row.kind}|${row.model}`}>
              <td><b>{providerName(row.provider)}</b><small>{KINDS[row.kind] ?? row.kind}</small></td>
              <td className="ad-mono">{row.model}</td>
              <td><select className="ad-select ad-select-sm" value={row.currency} onChange={event => change(index, 'currency', event.target.value)}><option value="USD">$ USD</option><option value="INR">₹ INR</option></select></td>
              <td><div className="ad-price-fields">{(FIELDS[row.kind] ?? []).map(([key, label]) => (
                <label key={key}><span>{label}</span>
                  <input inputMode="decimal" value={row[key]} onChange={event => change(index, key, event.target.value)} placeholder={row.currency === 'USD' ? '$' : '₹'} />
                </label>
              ))}</div></td>
              <td className="num">{count(row.calls)}{row.lastAt && <small>last {shortDate(row.lastAt)}</small>}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="ad-muted ad-hint">Enter what each service charges you (0 for a free tier). Leave a price empty if you don’t know it yet; those calls show as “no price”. New models appear here by themselves once they’re used.</p>
      </section>
      {error && <div className="ad-alert">{error}</div>}
      {flash && <div className="ad-success">{flash}</div>}
      <div className="ad-actions"><button className="ad-btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save prices'}</button></div>
    </>
  );
}

// ---------- Page ----------

export function Usage() {
  const [tab, setTab] = useState('overview');
  const [range, setRange] = useState('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [leaveOutMine, setLeaveOutMine] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reel, setReel] = useState('');
  const [reload, setReload] = useState(0);
  const params = useMemo(() => {
    const p = new URLSearchParams({ range, mine: leaveOutMine ? '0' : '1' });
    if (range === 'custom') { if (from) p.set('from', from); if (to) p.set('to', to); }
    return p;
  }, [range, from, to, leaveOutMine]);
  const load = useCallback(() => adminFetch(`/usage?${params}`).then(body => { setData(body); setError(''); }).catch(err => setError(err.message)), [params]);
  useEffect(() => { load(); }, [load, reload]);
  const day = value => value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : null;
  const rangeText = data ? (data.range.start || data.range.end ? `${day(data.range.start) ?? 'Start'} – ${day(data.range.end) ?? 'today'}` : 'All time') : '';

  return (
    <>
      <header className="ad-head">
        <div><h1>API usage</h1><p className="ad-muted">{tab === 'overview' ? `${rangeText} · AI services only (no server, rendering or Cloudinary)` : tab === 'calls' ? 'Every AI call, newest first' : 'What each service charges you'}</p></div>
        <Tabs options={[['overview', 'Overview'], ['calls', 'Calls'], ['prices', 'Prices']]} value={tab} onChange={setTab} />
      </header>
      {tab === 'overview' && (
        <>
          <div className="ad-toolbar">
            <Tabs options={RANGES} value={range} onChange={setRange} />
            {range === 'custom' && <div className="ad-dates">
              <input type="date" value={from} onChange={event => setFrom(event.target.value)} aria-label="From" /><span>to</span>
              <input type="date" value={to} onChange={event => setTo(event.target.value)} aria-label="To" />
            </div>}
            <label className="ad-check"><input type="checkbox" checked={leaveOutMine} onChange={event => setLeaveOutMine(event.target.checked)} /> Leave out my reels</label>
          </div>
          {error && <div className="ad-alert">{error}</div>}
          {!data ? <p className="ad-muted">Loading…</p> : <Overview data={data} onReel={id => { setReel(id); setTab('calls'); }} onPrices={() => setTab('prices')} />}
        </>
      )}
      {tab === 'calls' && <Calls reel={reel} setReel={setReel} />}
      {tab === 'prices' && <Prices onSaved={() => setReload(value => value + 1)} />}
    </>
  );
}
