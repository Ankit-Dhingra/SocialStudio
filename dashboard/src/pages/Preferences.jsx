import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { pipelineFetch } from '../lib/pipeline-api.js';
import '../styles/create-reel.css';

const formatCredits = value => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const REASONS = {
  trial: 'Free credits', purchase: 'Credit pack', reel: 'New reel', plan: 'Scenes planned again',
  image: 'Picture redrawn', render: 'Reel rendered again', refund: 'Refund', admin: 'Owner credits',
};

// The user's defaults for every new reel: genre, look and channel name (saved in MongoDB user_preferences).
export function Preferences({ preferences, reelOptions, onSave, credits, onBuyCredits }) {
  const [history, setHistory] = useState(null);
  useEffect(() => {
    pipelineFetch('/api/account/credits').then(res => res.ok ? res.json() : null).then(data => setHistory(data?.history ?? [])).catch(() => setHistory([]));
  }, [credits]);
  const [draft, setDraft] = useState({ genre: preferences.genre, theme: preferences.theme, channelName: preferences.channelName || '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => { setDraft({ genre: preferences.genre, theme: preferences.theme, channelName: preferences.channelName || '' }); }, [preferences]);

  const update = patch => { setSaved(false); setDraft(value => ({ ...value, ...patch })); };
  async function save() {
    if (draft.channelName.trim().length < 2) { setError('Add your channel name (2–24 characters).'); return; }
    setBusy(true);
    setError('');
    try { await onSave({ ...draft, channelName: draft.channelName.trim() }); setSaved(true); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="cr">
      <header className="cr-header">
        <div>
          <nav className="cr-crumbs" aria-label="Breadcrumb"><span>Studio</span><span aria-hidden="true">/</span><span className="current">Preferences</span></nav>
          <h1>Preferences</h1>
        </div>
      </header>
      <section className="cr-card">
        <p className="cr-sub" style={{ marginTop: 0 }}>These are selected for you every time you create a reel. You can still change them for a single reel.</p>
        <div className="pf-section">
          <h3>Channel name</h3>
          <p>Said in each reel's follow line and shown in its header.</p>
          <input className="cr-input" style={{ maxWidth: 320 }} maxLength={24} value={draft.channelName}
            placeholder="e.g. Paisa Wise" onChange={event => update({ channelName: event.target.value })} />
        </div>
        <div className="pf-section">
          <h3>Genre</h3>
          <p>Decides how the script is written and which scenes explain it.</p>
          <div className="cr-chips">
            {reelOptions?.genres.map(item => (
              <button key={item.id} type="button" title={item.description} className={`cr-chip ${draft.genre === item.id ? 'on' : ''}`}
                onClick={() => update({ genre: item.id })}>{item.label}</button>
            ))}
          </div>
        </div>
        <div className="pf-section">
          <h3>Look</h3>
          <p>Colours, fonts and picture style of your reels.</p>
          <div className="cr-chips">
            {reelOptions?.themes.map(item => (
              <button key={item.id} type="button" title={item.description} className={`cr-chip ${draft.theme === item.id ? 'on' : ''}`}
                onClick={() => update({ theme: item.id })}>
                <i style={{ background: `linear-gradient(135deg, ${item.preview.canvas} 55%, ${item.preview.accent} 55%)` }} />{item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="cr-actions">
          {saved && <span className="pf-saved"><Check size={14} /> Saved</span>}
          {error && <span className="cr-error-text" style={{ marginRight: 'auto' }}>{error}</span>}
          <button type="button" className="cr-btn cr-btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save preferences'}</button>
        </div>
      </section>

      <section className="cr-card">
        <div className="pf-section">
          <h3>Credits</h3>
          <p>1 credit makes a reel. Drawing a picture again, planning the scenes again or rendering again uses 0.25. Credits never expire.</p>
          <div className="pf-credits"><strong>{formatCredits(credits)}</strong><span className="cr-muted">credits left</span>
            <button type="button" className="cr-btn cr-btn-primary pf-credits-buy" onClick={onBuyCredits}>Buy credits</button></div>
        </div>
        {history?.length > 0 && (
          <table className="pf-ledger">
            <thead><tr><th>Date</th><th>What</th><th className="num">Change</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {history.map((line, index) => (
                <tr key={index}>
                  <td>{new Date(line.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td>{line.note || REASONS[line.reason] || line.reason}</td>
                  <td className={`num ${line.change > 0 ? 'plus' : ''}`}>{line.change > 0 ? `+${line.change}` : line.change}</td>
                  <td className="num">{formatCredits(line.balanceAfter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
