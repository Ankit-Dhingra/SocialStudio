import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import '../styles/create-reel.css';

const formatCredits = value => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });


// The user's defaults for every new reel: genre, look and channel name (saved in MongoDB user_preferences).
export function Preferences({ preferences, reelOptions, onSave, credits, onOpenCredits }) {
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

      <section className="cr-card pf-credits-line">
        <div>
          <h3>Credits</h3>
          <p className="cr-muted"><strong>{formatCredits(credits)}</strong> credits left · 1 credit makes 1 reel</p>
        </div>
        <div className="pf-credits-actions">
          <button type="button" className="cr-btn cr-btn-quiet" onClick={() => onOpenCredits('history')}>View history</button>
          <button type="button" className="cr-btn cr-btn-primary" onClick={() => onOpenCredits('buy')}>Buy credits</button>
        </div>
      </section>
    </div>
  );
}
