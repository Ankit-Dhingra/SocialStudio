// Cloudflare: R2 storage against the free tier (the app's own guard stops uploads before it runs out, since Cloudflare
// can't hard-cap R2) and Workers AI pictures (Flux) per day. Numbers from Cloudflare itself show when R2_ANALYTICS_TOKEN is set.
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { adminFetch, count } from '../admin-api.js';

const GB = 1024 ** 3;
export const size = bytes => bytes >= GB ? `${(bytes / GB).toFixed(2)} GB` : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
  : bytes >= 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${bytes || 0} B`;
export const dollars = value => value === 0 ? '$0' : value < 0.01 ? '< $0.01' : `$${value.toFixed(2)}`;
const short = value => value >= 1e6 ? `${(value / 1e6).toFixed(2)}M` : value >= 1e3 ? `${(value / 1e3).toFixed(1)}K` : String(value);

/** A bar from 0 to the free tier, with the warn and stop lines marked. */
function Meter({ label, used, free, warn, stop, format }) {
  const pct = value => `${Math.min(100, (value / free) * 100)}%`;
  const state = used >= stop ? 'is-stop' : warn != null && used >= warn ? 'is-warn' : '';
  return (
    <div className="ad-cf-meter">
      <div className="ad-cf-meter-top"><span>{label}</span><b>{format(used)} <small>of {format(free)} free</small></b></div>
      <div className={`ad-cf-bar ${state}`}>
        <i style={{ width: pct(used) }} />
        {warn != null && <em className="is-warn-line" style={{ left: pct(warn) }} title={`Warning at ${format(warn)}`} />}
        <em className="is-stop-line" style={{ left: pct(stop) }} title={`Uploads stop at ${format(stop)}`} />
      </div>
      <small className="ad-muted">{warn != null ? `Warning at ${format(warn)} · ` : ''}uploads stop at {format(stop)}</small>
    </div>
  );
}

function Storage({ data }) {
  const s = data.storage;
  const app = s.app;
  const cf = s.cloudflare;
  return (
    <>
      {!s.enabled && (
        <div className="ad-note"><AlertTriangle size={15} />
          <span>R2 isn’t switched on: reels are saved on this computer’s disk. Fill the R2_* values in .env and set PRIVATE_MEDIA_DRIVER=r2.</span>
        </div>
      )}
      {s.state === 'stopped' && (
        <div className="ad-alert">Uploads to R2 are stopped: the usage guard reached its limit. New reels can’t be saved until files are deleted, next month starts, or the R2_* limits in .env are raised.</div>
      )}
      {s.state === 'warning' && (
        <div className="ad-note"><AlertTriangle size={15} /><span>R2 storage passed the warning line ({size(s.limits.warnBytes)}). Uploads stop at {size(s.limits.stopBytes)}.</span></div>
      )}

      <div className="ad-stats ad-group">
        <div className="ad-stat is-accent"><span>Bill this month (estimate)</span><b>{dollars(s.bill.total)}</b><small>{s.bill.total === 0 ? 'Inside the free tier' : `Storage ${dollars(s.bill.storage)} · uploads ${dollars(s.bill.classA)} · reads ${dollars(s.bill.classB)}`}</small></div>
        <div className="ad-stat"><span>Stored</span><b>{size(cf?.bytes ?? app.bytes)}</b><small>{count(cf?.files ?? app.files)} files{s.bucket ? ` · bucket ${s.bucket}` : ''}</small></div>
        <div className="ad-stat"><span>Uploads this month</span><b>{count(app.uploads)}</b><small>{size(app.uploadedBytes)} uploaded · {count(app.deletes)} deleted</small></div>
        <div className="ad-stat"><span>Uploads refused by the guard</span><b>{count(app.blocked)}</b><small>this month ({s.month}, UTC)</small></div>
      </div>

      <section className="ad-panel ad-group">
        <h2>Free tier this month (counted by the app)</h2>
        <div className="ad-cf-meters">
          <Meter label="Storage" used={app.bytes} free={s.free.bytes} warn={s.limits.warnBytes} stop={s.limits.stopBytes} format={size} />
          <Meter label="Class A (uploads)" used={app.classA} free={s.free.classA} stop={s.limits.stopClassA} format={short} />
          <Meter label="Class B (reads and links)" used={app.classB} free={s.free.classB} stop={s.limits.stopClassB} format={short} />
        </div>
        <p className="ad-muted ad-hint">Cloudflare can’t stop R2 at a spending limit, so the app stops new uploads itself at these lines. Set a $1 budget alert on the R2 Cloudflare account (Billing → Budget alerts) for an email as well. Reads are counted per download and per link handed out, so they are an estimate.</p>
      </section>

      <section className="ad-panel ad-group">
        <h2>Cloudflare’s own numbers</h2>
        {cf ? (
          <table className="ad-table">
            <thead><tr><th>This month</th><th className="num">Cloudflare</th><th className="num">App’s count</th></tr></thead>
            <tbody>
              <tr><td>Stored</td><td className="num">{size(cf.bytes)} · {count(cf.files)} files</td><td className="num">{size(app.bytes)} · {count(app.files)} files</td></tr>
              <tr><td>Class A operations</td><td className="num">{count(cf.classA)}</td><td className="num">{count(app.classA)}</td></tr>
              <tr><td>Class B operations</td><td className="num">{count(cf.classB)}</td><td className="num">{count(app.classB)}</td></tr>
              <tr><td>Free operations (deletes)</td><td className="num">{count(cf.free)}</td><td className="num">{count(app.deletes)}</td></tr>
            </tbody>
          </table>
        ) : <p className="ad-muted">{s.cloudflareError === 'not-set'
          ? 'Add R2_ANALYTICS_TOKEN to .env (a Cloudflare API token with Account Analytics: Read on the R2 account) to see Cloudflare’s figures next to the app’s count.'
          : s.cloudflareError}</p>}
        <p className="ad-muted ad-hint">Cloudflare’s analytics can run a few hours behind.</p>
      </section>

      {s.history.length > 0 && (
        <section className="ad-panel ad-group">
          <h2>Past months (app’s count)</h2>
          <table className="ad-table">
            <thead><tr><th>Month</th><th className="num">Uploads</th><th className="num">Uploaded</th><th className="num">Class A</th><th className="num">Class B</th><th className="num">Deleted</th><th className="num">Refused</th></tr></thead>
            <tbody>{s.history.map(row => (
              <tr key={row.month}><td>{row.month}</td><td className="num">{count(row.uploads)}</td><td className="num">{size(row.uploadedBytes)}</td>
                <td className="num">{count(row.classA)}</td><td className="num">{count(row.classB)}</td><td className="num">{count(row.deletes)}</td><td className="num">{count(row.blocked)}</td></tr>
            ))}</tbody>
          </table>
        </section>
      )}
    </>
  );
}

function Pictures({ data }) {
  const p = data.pictures;
  const peak = Math.max(1, ...p.days.map(day => day.ok + day.failed));
  return (
    <section className="ad-panel ad-group">
      <h2>Workers AI pictures (Flux)</h2>
      {!p.enabled && <p className="ad-muted">CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN aren’t set, so pictures are off.</p>}
      <div className="ad-stats ad-group">
        <div className="ad-stat"><span>Today (UTC)</span><b>{count(p.today.ok)}</b><small>{p.today.failed ? `${count(p.today.failed)} failed` : 'none failed'}</small></div>
        <div className="ad-stat"><span>This month</span><b>{count(p.month.ok)}</b><small>{p.month.failed ? `${count(p.month.failed)} failed` : 'none failed'}</small></div>
        <div className="ad-stat"><span>Model</span><b className="ad-cf-model">{p.model.replace('@cf/', '')}</b><small>on the free Cloudflare account</small></div>
      </div>
      <div className="ad-cf-days" aria-label="Pictures per day, last 30 days">
        {p.days.map(day => (
          <div key={day.day} title={`${day.day}: ${day.ok} made${day.failed ? `, ${day.failed} failed` : ''}`}>
            <i style={{ height: `${(day.ok / peak) * 100}%` }} />
            {day.failed > 0 && <i className="is-failed" style={{ height: `${(day.failed / peak) * 100}%` }} />}
          </div>
        ))}
      </div>
      <p className="ad-muted ad-hint">Last 30 days. The free plan gives 10,000 neurons a day (reset 00:00 UTC), and pictures fail rather than being billed once that runs out. A failed picture usually means today’s free allowance is used up.</p>
    </section>
  );
}

export function Cloudflare() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await adminFetch('/cloudflare')); } catch (err) { setError(err.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <>
      <header className="ad-head">
        <div><h1>Cloudflare</h1><p className="ad-muted">R2 storage against the free tier, and Flux pictures from Workers AI.</p></div>
        <button className="ad-btn ad-btn-ghost" onClick={load} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </header>
      {error && <div className="ad-alert">{error}</div>}
      {!data ? (!error && <p className="ad-muted">Loading…</p>) : (
        <>
          <Storage data={data} />
          <Pictures data={data} />
        </>
      )}
    </>
  );
}
