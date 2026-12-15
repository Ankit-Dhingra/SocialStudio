// Stage 3 — real company logos for every brand in the plan. Found automatically (your uploads, then the Simple Icons
// library); missing ones can be uploaded once or pointed at a library logo, and are reused for every future reel.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Link2, RefreshCw, Upload } from 'lucide-react';
import { pipelineFetch } from '../lib/pipeline-api.js';

const box = { border: '1px solid var(--border)', borderRadius: 12, padding: 16, background: 'var(--bg-card)' };

export function LogosPanel({ sessionId, toApiUrl, planRevision }) {
  const [logos, setLogos] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [aliases, setAliases] = useState({});
  const inputs = useRef({});

  const load = useCallback(async () => {
    const response = await pipelineFetch(toApiUrl(`/api/pipeline/kit/${encodeURIComponent(sessionId)}/logos`), { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Could not check logos.');
    setLogos(data.logos);
  }, [sessionId, toApiUrl]);

  useEffect(() => { load().catch(err => setError(err.message)); }, [load, planRevision]);

  async function send(label, url, options) {
    setBusy(label);
    setError('');
    try {
      const response = await pipelineFetch(toApiUrl(url), options);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not save the logo.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  if (!logos?.length) return null;
  const missing = logos.filter(logo => logo.source === 'missing').length;
  const tag = source => source === 'custom' ? 'your upload' : source === 'library' ? 'library' : 'missing → icon';

  return (
    <section style={box}>
      <h4 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="badge-mono">2b</span>Company logos {missing > 0 && <span style={{ color: '#fbbf24', fontWeight: 600 }}>· {missing} missing</span>}
      </h4>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px' }}>
        Every brand in the plan gets its real logo. Missing ones show a neutral icon — upload the logo once (PNG/SVG from the company's site),
        or point the name at a library logo (e.g. Postgres → PostgreSQL). Saved for every future reel.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 230px), 1fr))', gap: 10 }}>
        {logos.map(logo => (
          <div key={logo.key} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 10, borderRadius: 10, background: 'var(--bg-surface)',
            border: `1px solid ${logo.source === 'missing' ? 'rgba(251,191,36,0.4)' : 'var(--border)'}` }}>
            <div style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', overflow: 'hidden',
              background: logo.source === 'custom' ? '#fff' : 'var(--bg-elevated)' }}>
              {logo.preview ? <img src={logo.preview} alt={logo.name} style={{ width: logo.source === 'custom' ? '82%' : '100%', height: logo.source === 'custom' ? '82%' : '100%', objectFit: 'contain' }} />
                : <span style={{ color: 'var(--text-muted)', fontSize: 18 }}>?</span>}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{logo.name}</div>
              <div style={{ fontSize: 11, color: logo.source === 'missing' ? '#fbbf24' : 'var(--status-emerald-text)' }}>
                {logo.source !== 'missing' && <Check size={10} style={{ verticalAlign: -1, marginRight: 3 }} />}{tag(logo.source)}{logo.title && logo.title !== logo.name ? ` · ${logo.title}` : ''}
              </div>
              {logo.source === 'missing' && (
                <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
                  <input value={aliases[logo.key] ?? ''} placeholder="library name…" onChange={event => setAliases(current => ({ ...current, [logo.key]: event.target.value }))}
                    style={{ flex: 1, minWidth: 0, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 11, padding: '3px 6px' }} />
                  <button type="button" className="btn btn-ghost btn-sm" title="Use a library logo" disabled={!!busy || !(aliases[logo.key] || '').trim()}
                    onClick={() => send(`alias:${logo.key}`, `/api/pipeline/kit/logos/${encodeURIComponent(logo.name)}/alias`, {
                      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ library: aliases[logo.key] }) })}>
                    <Link2 size={11} />
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} title={logo.source === 'missing' ? 'Upload logo' : 'Replace logo'}
              onClick={() => inputs.current[logo.key]?.click()}>
              {busy === `upload:${logo.key}` ? <RefreshCw size={12} className="animate-spin" /> : <Upload size={12} />}
            </button>
            <input ref={el => { inputs.current[logo.key] = el; }} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void send(`upload:${logo.key}`, `/api/pipeline/kit/logos/${encodeURIComponent(logo.name)}`, {
                  method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
              }} />
          </div>
        ))}
      </div>
      {error && <p style={{ color: '#f87171', fontSize: 12, margin: '10px 0 0' }}>{error}</p>}
    </section>
  );
}
