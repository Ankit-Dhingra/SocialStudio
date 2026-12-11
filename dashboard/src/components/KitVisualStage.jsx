// Stage 3 — Visual story (scene kit). Automatic (Groq + Cloudflare) or Manual (ChatGPT prompts → paste JSON / upload images).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Camera, Check, Copy, Crosshair, Download, ImagePlus, Play, RefreshCw, Sparkles, TriangleAlert, Upload, Wand2, X } from 'lucide-react';
import { pipelineFetch } from '../lib/pipeline-api.js';
import { cleanPastedText } from '../lib/paste-clean.js';
import { LogosPanel } from './LogosPanel.jsx';

const kindLabel = { story: 'Story', phone: 'Phone', cards: 'Cards', flow: 'Flow', record: 'Record', window: 'Window', cta: 'CTA' };

function download(name, content, type) {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function useCopy() {
  const [copied, setCopied] = useState('');
  const copy = async (key, text) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(current => (current === key ? '' : current)), 2000);
  };
  return [copied, copy];
}

const box = { border: '1px solid var(--border)', borderRadius: 12, padding: 16, background: 'var(--bg-card)' };
const stepTitle = { fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 8 };
const hint = { fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px' };

export function KitVisualStage({ sessionId, toApiUrl, onReadyChange, onRender, onCreditsChange }) {
  const base = `/api/pipeline/kit/${encodeURIComponent(sessionId)}`;
  const [state, setState] = useState(null);
  const [mode, setMode] = useState('manual');
  const [text, setText] = useState('');
  const [issues, setIssues] = useState([]);
  const [repair, setRepair] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [enlarged, setEnlarged] = useState(null);
  const [copied, copy] = useCopy();
  const fileInputs = useRef({});

  const load = useCallback(async () => {
    const response = await pipelineFetch(toApiUrl(base), { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Could not load the visual plan (HTTP ${response.status}).`);
    setState(data);
    if (data.kit?.source) setMode(data.kit.source);
    return data;
  }, [base, toApiUrl]);

  useEffect(() => { load().catch(err => setError(err.message)); }, [load]);
  useEffect(() => {
    onReadyChange?.(Boolean(state?.kit && !state.missingAssets?.length));
  }, [state, onReadyChange]);

  // Poll the automatic director while it runs.
  useEffect(() => {
    if (state?.auto?.status !== 'running') return undefined;
    const timer = setInterval(() => { load().catch(() => {}); }, 2000);
    return () => clearInterval(timer);
  }, [state?.auto?.status, load]);

  async function call(label, url, options = {}) {
    setBusy(label);
    setError('');
    try {
      const response = await pipelineFetch(toApiUrl(url), options);
      const data = await response.json().catch(() => ({}));
      if (options.method === 'POST') onCreditsChange?.();
      if (!response.ok) {
        if (data.issues) { setIssues(data.issues); setRepair(data.repairPrompt || ''); }
        throw new Error(data.error || (data.issues ? `${data.issues.length} problem(s) found — fix them in ChatGPT with the repair prompt.` : `Request failed (HTTP ${response.status}).`));
      }
      if ('kit' in data) setState(current => ({ ...current, ...data }));
      return data;
    } catch (err) {
      setError(err.message);
      return undefined;
    } finally {
      setBusy('');
    }
  }

  async function saveSpec() {
    setIssues([]);
    setRepair('');
    const data = await call('spec', `${base}/spec`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: cleanPastedText(text) });
    if (data?.ok) { setText(''); await load(); }
  }

  async function startAuto() {
    setIssues([]);
    const data = await call('auto', `${base}/auto`, { method: 'POST' });
    if (data) await load();
  }

  async function upload(assetId, file) {
    if (!file) return;
    await call(`upload:${assetId}`, `${base}/assets/${assetId}`, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  }

  async function setFocus(assetId, event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    await call(`focus:${assetId}`, `${base}/assets/${assetId}/focus`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ x, y }) });
  }

  async function sourcePack() {
    const data = await call('pack', `/api/pipeline/kit/source-pack?genre=${encodeURIComponent(state?.genre || '')}`);
    for (const file of data?.files ?? []) download(file.name, file.body, file.type);
  }

  if (!state) {
    return <div style={box}>{error ? <p style={{ color: '#f87171', margin: 0 }}>{error}</p> : <p style={{ margin: 0, color: 'var(--text-muted)' }}>Loading the visual plan…</p>}</div>;
  }
  if (state.blocked) return <div style={box}><p style={{ margin: 0, color: '#fbbf24' }}>{state.blocked}</p></div>;

  const kit = state.kit;
  const shots = kit ? kit.spec.beats.flatMap(beat => beat.shots.map(shot => ({ kind: shot.scene.kind, scenes: beat.scenes }))) : [];
  const running = state.auto?.status === 'running';
  const locked = Boolean(busy) || running || state.busy;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* MODE */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div className="visual-mode-switch" role="group" aria-label="Visual generation mode" style={{ marginTop: 0 }}>
          <button type="button" aria-pressed={mode === 'automatic'} disabled={locked} onClick={() => setMode('automatic')}>
            <Bot size={13} style={{ marginRight: 6, verticalAlign: -2 }} />Automatic (Groq + Cloudflare)
          </button>
          <button type="button" aria-pressed={mode === 'manual'} disabled={locked} onClick={() => setMode('manual')}>
            <Sparkles size={13} style={{ marginRight: 6, verticalAlign: -2 }} />Manual (ChatGPT)
          </button>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" disabled={locked} onClick={sourcePack} title="Files for your ChatGPT Project sources">
          <Download size={12} /><span>ChatGPT source pack</span>
        </button>
      </div>

      {error && <p role="alert" style={{ color: '#f87171', fontSize: 13, margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><TriangleAlert size={14} />{error}</p>}

      {/* STEP 1: PLAN */}
      <section style={box}>
        <h4 style={stepTitle}><span className="badge-mono">1</span>Visual plan (visual director)</h4>
        {mode === 'automatic' ? (
          <>
            <p style={hint}>The director plans the story hook, tech scenes and payoff from your voiceover, then Cloudflare draws the story image(s) and the stills render. Takes a few minutes on free tiers.</p>
            <button type="button" className="btn btn-primary" disabled={locked} onClick={startAuto} style={{ gap: 8 }}>
              {running ? <RefreshCw size={13} className="animate-spin" /> : <Wand2 size={13} />}
              <span>{running ? 'Directing…' : kit ? 'Regenerate everything automatically' : 'Generate visuals automatically'}</span>
            </button>
            {state.auto && (
              <p role="status" style={{ fontSize: 12.5, color: state.auto.status === 'failed' ? '#f87171' : 'var(--text-secondary)', margin: '10px 0 0' }}>
                {state.auto.status === 'failed' ? `Automatic director failed: ${state.auto.error}. Try again or use Manual.` : state.auto.progress?.message}
              </p>
            )}
          </>
        ) : (
          <>
            <p style={hint}>Copy the prompt → paste in ChatGPT → paste the returned JSON here. Use <b>short</b> if your ChatGPT Project has the source pack; <b>full</b> works in any chat.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <button type="button" className="btn btn-secondary btn-sm" disabled={!state.prompts} onClick={() => copy('short', state.prompts.short)}>
                {copied === 'short' ? <Check size={12} /> : <Copy size={12} />}<span>Copy director prompt (short)</span>
              </button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={!state.prompts} onClick={() => copy('full', state.prompts.full)}>
                {copied === 'full' ? <Check size={12} /> : <Copy size={12} />}<span>Copy full prompt</span>
              </button>
            </div>
            <textarea className="paste-script-textarea" style={{ minHeight: 140 }} value={text} onChange={event => setText(event.target.value)}
              placeholder='Paste the reel JSON from ChatGPT here ({ "version": "kit/1", ... })' />
            <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
              <button type="button" className="btn btn-primary" disabled={locked || !text.trim()} onClick={saveSpec} style={{ gap: 8 }}>
                {busy === 'spec' ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}<span>Validate & save plan</span>
              </button>
              {repair && <button type="button" className="btn btn-secondary" onClick={() => copy('repair', repair)} style={{ gap: 8 }}>
                {copied === 'repair' ? <Check size={13} /> : <Copy size={13} />}<span>Copy repair prompt</span>
              </button>}
            </div>
            {!!issues.length && <ul style={{ margin: '12px 0 0', paddingLeft: 18, fontSize: 12, color: '#fbbf24', maxHeight: 220, overflow: 'auto' }}>
              {issues.map((issue, index) => <li key={index} style={{ marginBottom: 4, wordBreak: 'break-word' }}>{issue}</li>)}
            </ul>}
          </>
        )}
        {kit && (
          <div style={{ marginTop: 14, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--status-emerald-text)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Check size={13} />Plan saved · {kit.spec.header.topic} · {shots.length} shots · {kit.source === 'automatic' ? kit.model : 'manual'}
            </span>
            {shots.map((shot, index) => <span key={index} className="badge-mono" title={`scenes ${shot.scenes.join('–')}`}>{index + 1}·{kindLabel[shot.kind] ?? shot.kind}</span>)}
          </div>
        )}
        {!!state.warnings?.length && <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--text-secondary)' }}>
          {state.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
        </ul>}
        {!!kit?.issues?.length && <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 12, color: '#fbbf24' }}>
          {kit.issues.map((issue, index) => <li key={index}>{issue}</li>)}
        </ul>}
      </section>

      {/* STEP 2: IMAGES */}
      {kit && (
        <section style={box}>
          <h4 style={stepTitle}><span className="badge-mono">2</span>Story image{kit.spec.assets.length > 1 ? 's' : ''}</h4>
          <p style={hint}>Generate with Cloudflare, or copy the prompt into ChatGPT (portrait), download and upload it. Then <b>click on the key prop</b> (phone, car, counter…) — the overlays and the dive into the tech scenes start there.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
            {state.imagePrompts.map(item => {
              const asset = kit.assets[item.id] || {};
              const focus = asset.focus || kit.spec.beats.flatMap(b => b.shots).map(s => s.scene).find(s => s.kind === 'story' && s.image === item.id)?.focus;
              return (
                <div key={item.id} style={{ ...box, padding: 12, background: 'var(--bg-surface)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>{item.id}</span>
                    <span style={{ fontSize: 11, color: asset.url ? 'var(--status-emerald-text)' : '#fbbf24' }}>{asset.url ? (asset.focus ? 'ready · focus set' : 'ready') : 'needed'}</span>
                  </div>
                  {asset.url ? (
                    <div style={{ position: 'relative', cursor: 'crosshair', borderRadius: 8, overflow: 'hidden', aspectRatio: '9 / 16', background: '#000' }}
                      onClick={event => !locked && setFocus(item.id, event)} title="Click the key prop to set the focus point">
                      <img src={toApiUrl(asset.url)} alt={item.id} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      {focus && <div style={{ position: 'absolute', left: `${focus.x * 100}%`, top: `${focus.y * 100}%`, transform: 'translate(-50%, -50%)', color: '#67E8F9', pointerEvents: 'none' }}>
                        <Crosshair size={34} strokeWidth={2.5} />
                      </div>}
                    </div>
                  ) : (
                    <div style={{ aspectRatio: '9 / 16', borderRadius: 8, border: '1px dashed var(--border-active)', display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: 12, padding: 12, textAlign: 'center' }}>
                      {item.scene}
                    </div>
                  )}
                  <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => copy(`img:${item.id}`, item.prompt)}>
                      {copied === `img:${item.id}` ? <Check size={12} /> : <Copy size={12} />}<span>Copy image prompt</span>
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={locked} onClick={() => fileInputs.current[item.id]?.click()}>
                      {busy === `upload:${item.id}` ? <RefreshCw size={12} className="animate-spin" /> : <Upload size={12} />}<span>Upload image</span>
                    </button>
                    <input ref={el => { fileInputs.current[item.id] = el; }} type="file" accept="image/png,image/jpeg,image/webp" hidden
                      onChange={event => { void upload(item.id, event.target.files?.[0]); event.target.value = ''; }} />
                    <button type="button" className="btn btn-ghost btn-sm" disabled={locked}
                      onClick={() => call(`gen:${item.id}`, `${base}/assets/${item.id}/generate`, { method: 'POST' })}>
                      {busy === `gen:${item.id}` ? <RefreshCw size={12} className="animate-spin" /> : <ImagePlus size={12} />}<span>Generate with Cloudflare</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {kit && <LogosPanel sessionId={sessionId} toApiUrl={toApiUrl} planRevision={state.revision} />}

      {/* STEP 3: STILLS + RENDER */}
      {kit && (
        <section style={box}>
          <h4 style={stepTitle}><span className="badge-mono">3</span>Preview stills & render</h4>
          <p style={hint}>Stills show the end state of every shot. Happy? Render the final 1080×1920 reel. Not happy? Fix the JSON in ChatGPT and save it again — images and focus points are kept.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-primary" disabled={locked || !!state.missingAssets.length}
              onClick={() => call('stills', `${base}/stills`, { method: 'POST' })} style={{ gap: 8 }}>
              {busy === 'stills' ? <RefreshCw size={13} className="animate-spin" /> : <Camera size={13} />}
              <span>{busy === 'stills' ? 'Rendering stills…' : 'Generate stills'}</span>
            </button>
            <button type="button" className="btn btn-emerald" disabled={locked || !!state.missingAssets.length} onClick={onRender} style={{ gap: 8 }}>
              <Play size={13} /><span>Render final reel</span>
            </button>
            {!!state.missingAssets.length && <span style={{ fontSize: 12, color: '#fbbf24' }}>Add image: {state.missingAssets.join(', ')}</span>}
            {kit.stills?.length > 0 && !state.stillsCurrent && <span style={{ fontSize: 12, color: '#fbbf24' }}>Stills are older than the current plan — regenerate.</span>}
          </div>
          {kit.stills?.length > 0 && (
            <div className="stills-gallery-grid" style={{ marginTop: 16 }}>
              {kit.stills.map(still => (
                <div key={still.url} className="still-card-wrapper" onClick={() => setEnlarged(still)}>
                  <div className="still-thumbnail-box">
                    <img src={toApiUrl(still.url)} alt={still.label} />
                    <span className="still-thumbnail-badge">{still.label}</span>
                    <span className="still-thumbnail-frame">{(still.frame / 30).toFixed(1)}s</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {enlarged && (
        <div className="still-lightbox-overlay" onClick={() => setEnlarged(null)} style={{ zIndex: 100 }}>
          <div style={{ position: 'relative', height: '92vh' }} onClick={event => event.stopPropagation()}>
            <img src={toApiUrl(enlarged.url)} alt={enlarged.label} style={{ height: '100%', borderRadius: 12 }} />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEnlarged(null)} style={{ position: 'absolute', top: 10, right: 10 }}><X size={12} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
