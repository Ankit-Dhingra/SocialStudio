import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Check, Copy, Download, Pencil, Play, Pause, Plus, RefreshCw, Settings2, SlidersHorizontal, Sparkles, Upload, Wand2, X,
} from 'lucide-react';
import { pipelineFetch } from '../lib/pipeline-api.js';
import { PublishDialog } from '../components/PublishDialog.jsx';
import { InstagramIcon } from '../lib/instagram.jsx';
import { KitVisualStage } from '../components/KitVisualStage.jsx';
import { useDialog } from '../components/AppDialog.jsx';
import { PostSteps } from '../components/PostSteps.jsx';
import { LanguagePicker, LookPicker, SpeedPicker, VoicePicker, voiceSummary } from '../components/ReelChoices.jsx';
import '../styles/create-reel.css';

// Create reel, the simple flow: Script → Voice → Visuals → Render.
// The user reads and edits Hinglish; the server keeps the Hindi-script text the voice reads.
// Admin sees extra tools (manual ChatGPT visuals, the advanced studio); everyone else gets one button per step.

const STEPS = [
  { id: 'script', label: 'Script' },
  { id: 'voice', label: 'Voice' },
  { id: 'visuals', label: 'Visuals' },
  { id: 'render', label: 'Render' },
];
const stepIndex = id => STEPS.findIndex(step => step.id === id);

async function api(url, options = {}) {
  const init = { ...options };
  if (options.body && typeof options.body !== 'string' && !(options.body instanceof Blob)) {
    init.body = JSON.stringify(options.body);
    init.headers = { 'Content-Type': 'application/json', ...options.headers };
  }
  const response = await pipelineFetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (HTTP ${response.status}).`);
    error.code = data.code;
    error.cost = data.cost;
    error.reelId = data.reelId;
    throw error;
  }
  return data;
}

function Stepper({ current, reached, onSelect }) {
  return (
    <ol className="cr-stepper">
      {STEPS.map((step, index) => {
        const state = index < stepIndex(current) ? 'done' : step.id === current ? 'active' : '';
        const open = index <= stepIndex(reached);
        return (
          <li key={step.id} className={`cr-step ${state}`}>
            <button type="button" disabled={!open} onClick={() => onSelect(step.id)}>
              <span className="cr-step-dot">{state === 'done' ? <Check size={12} strokeWidth={3} /> : index + 1}</span>
              <span>{step.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The reel's genre, look, channel, language and voice, with Change (this reel) and Save as my default. */
function PreferenceBar({ setup, options, locked, onChange, onSaveDefault }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(setup);
  const [saveDefault, setSaveDefault] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!open) setDraft(setup); }, [setup, open]);
  const genre = options?.genres.find(item => item.id === setup.genre);
  const theme = options?.themes.find(item => item.id === setup.theme);
  const language = options?.languages?.find(item => item.id === setup.language);
  const setLanguage = next => setDraft(value => ({ ...value, language: next, voice: next === setup.language ? setup.voice : options?.defaultVoice?.[next] }));

  async function apply() {
    if ((draft.brand || '').trim().length < 2) { setError('Add your channel name.'); return; }
    setError('');
    onChange({ ...draft, brand: draft.brand.trim() });
    if (saveDefault) {
      try { await onSaveDefault({ genre: draft.genre, theme: draft.theme, channelName: draft.brand.trim(), language: draft.language, voice: draft.voice, speed: draft.speed }); }
      catch (failure) { setError(failure.message); return; }
    }
    setOpen(false);
  }

  return (
    <div className="cr-prefs">
      <div className="cr-prefs-row">
        <div className="cr-prefs-items">
          <span><em>Genre</em>{genre?.label || setup.genre}</span>
          <span><em>Look</em>{theme?.label || setup.theme}</span>
          <span><em>Channel</em>{setup.brand || 'Not set'}</span>
          <span><em>Language</em>{language?.label || 'Hinglish'}</span>
          <span><em>Voice</em>{voiceSummary(options, setup.voice, setup.speed)}</span>
        </div>
        {locked
          ? <span className="cr-muted">Fixed for this reel</span>
          : <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setOpen(value => !value)}>{open ? 'Close' : 'Change'}</button>}
      </div>
      {open && !locked && (
        <div className="cr-prefs-edit">
          <label className="cr-field">
            <span>Genre</span>
            <div className="cr-chips">
              {options?.genres.map(item => (
                <button key={item.id} type="button" className={`cr-chip ${draft.genre === item.id ? 'on' : ''}`}
                  onClick={() => setDraft(value => ({ ...value, genre: item.id }))}>{item.label}</button>
              ))}
            </div>
          </label>
          <div className="cr-field">
            <span>Look</span>
            <LookPicker compact themes={options?.themes} value={draft.theme} onChange={value => setDraft(current => ({ ...current, theme: value }))} />
          </div>
          <div className="cr-field">
            <span>Language</span>
            <LanguagePicker languages={options?.languages} value={draft.language} onChange={setLanguage} />
          </div>
          <div className="cr-field">
            <span>Voice</span>
            <VoicePicker voices={options?.voices} language={draft.language} value={draft.voice} onChange={value => setDraft(current => ({ ...current, voice: value }))} />
          </div>
          <div className="cr-field">
            <span>Speed</span>
            <SpeedPicker speeds={options?.speeds} value={draft.speed} onChange={value => setDraft(current => ({ ...current, speed: value }))} />
          </div>
          <label className="cr-field">
            <span>Channel name</span>
            <input className="cr-input" maxLength={24} value={draft.brand || ''} placeholder="e.g. Paisa Wise"
              onChange={event => setDraft(value => ({ ...value, brand: event.target.value }))} />
          </label>
          <div className="cr-prefs-actions">
            <label className="cr-check">
              <input type="checkbox" checked={saveDefault} onChange={event => setSaveDefault(event.target.checked)} />
              Save as my default
            </label>
            {error && <span className="cr-error-text">{error}</span>}
            <button type="button" className="cr-btn cr-btn-primary" onClick={apply}>Apply</button>
          </div>
        </div>
      )}
    </div>
  );
}

function EditableText({ label, text, multiline = true, busy, onSave, footer }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(text);
  const [error, setError] = useState('');
  useEffect(() => { if (!editing) setValue(text); }, [text, editing]);
  async function save() {
    setError('');
    try { await onSave(value.trim()); setEditing(false); }
    catch (failure) { setError(failure.message); }
  }
  return (
    <div className={`cr-block ${editing ? 'editing' : ''}`}>
      <div className="cr-block-head">
        <span className="cr-block-label">{label}</span>
        {!editing && <button type="button" className="cr-icon-btn" onClick={() => setEditing(true)} title="Edit" aria-label={`Edit ${label}`}><Pencil size={14} /></button>}
      </div>
      {editing ? (
        <>
          {multiline
            ? <textarea className="cr-textarea" value={value} rows={Math.min(10, Math.max(3, Math.ceil(value.length / 90)))} onChange={event => setValue(event.target.value)} autoFocus />
            : <input className="cr-input" value={value} onChange={event => setValue(event.target.value)} autoFocus />}
          <div className="cr-block-actions">
            {error && <span className="cr-error-text">{error}</span>}
            <button type="button" className="cr-btn cr-btn-quiet" onClick={() => { setEditing(false); setError(''); }} disabled={busy}>Cancel</button>
            <button type="button" className="cr-btn cr-btn-primary" onClick={save} disabled={busy || !value.trim()}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </>
      ) : <p className="cr-block-text">{text}</p>}
      {footer}
    </div>
  );
}

function PlayButton({ src }) {
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => audio.current?.pause(), []);
  if (!src) return <span className="cr-icon-btn disabled" aria-hidden="true"><Play size={14} /></span>;
  function toggle() {
    if (!audio.current) {
      audio.current = new Audio(src);
      audio.current.onended = () => setPlaying(false);
    }
    if (playing) { audio.current.pause(); setPlaying(false); }
    else { audio.current.currentTime = 0; audio.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); }
  }
  return (
    <button type="button" className="cr-icon-btn" onClick={toggle} title={playing ? 'Pause' : 'Play this scene'} aria-label={playing ? 'Pause' : 'Play this scene'}>
      {playing ? <Pause size={14} /> : <Play size={14} />}
    </button>
  );
}

function Busy({ text }) {
  return <div className="cr-busy"><RefreshCw size={15} className="cr-spin" /><span>{text}</span></div>;
}

export function CreateReel({ reelId, starter, initialStep, onReelChange, isAdmin, preferences, onSavePreferences, reelOptions, onCreditsChange, onBuyCredits, onOpenAdvanced, onDone, onOpenInstagram }) {
  const [publishing, setPublishing] = useState(false);
  const [view, setView] = useState(null);
  const [step, setStep] = useState('script');
  const setupFrom = saved => ({ genre: saved.genre, theme: saved.theme, brand: saved.channelName || '', language: saved.language || 'hinglish', voice: saved.voice, speed: saved.speed || 'normal' });
  const [setup, setSetup] = useState(() => ({ ...setupFrom(preferences), ...(starter?.genre && { genre: starter.genre }) }));
  const [voiceEdit, setVoiceEdit] = useState(null);
  const [topic, setTopic] = useState(starter?.topic ?? '');
  const [angle, setAngle] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  // When another task of yours is running: the reel it is for, so the message can link to it.
  const [busyReel, setBusyReel] = useState(null);
  const { confirm } = useDialog();
  const [kit, setKit] = useState(null);
  const [render, setRender] = useState(null);
  const [manualVisuals, setManualVisuals] = useState(false);

  const base = reelId ? `/api/pipeline/reel/${encodeURIComponent(reelId)}` : null;
  const kitBase = reelId ? `/api/pipeline/kit/${encodeURIComponent(reelId)}` : null;

  const loadView = useCallback(async () => {
    if (!base) return null;
    const data = await api(`${base}/view`);
    setView(data);
    return data;
  }, [base]);

  // Open a reel: show it at the step it reached.
  useEffect(() => {
    setError('');
    setKit(null);
    setRender(null);
    if (!reelId) { setView(null); setStep('script'); return; }
    loadView().then(data => {
      if (!data) return;
      // From the Library's Edit visuals: open at Visuals when the reel has its voice.
      setStep(initialStep === 'visuals' && data.voiced ? 'visuals' : initialStep === 'render' && data.step === 'render' ? 'render' : data.step);
    }).catch(failure => {
      if (/not found/i.test(failure.message)) onReelChange(null); else setError(failure.message);
    });
  }, [reelId, loadView]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!reelId) setSetup({ ...setupFrom(preferences), ...(starter?.genre && { genre: starter.genre }) });
  }, [preferences, reelId]);

  const reached = view ? view.step : 'script';
  const genre = reelOptions?.genres.find(item => item.id === (view?.genre || setup.genre));
  const shownSetup = view ? { genre: view.genre, theme: view.theme, brand: view.brand || '', language: view.language, voice: view.voice, speed: view.speed } : setup;

  async function run(label, task) {
    setBusy(label);
    setError('');
    try { setBusyReel(null); return await task(); }
    catch (failure) {
      setError(failure.message);
      if (failure.code === 'busy' && failure.reelId && failure.reelId !== reelId) setBusyReel(failure.reelId);
      return undefined;
    }
    finally { setBusy(''); onCreditsChange?.(); }
  }

  // ---------- Script
  async function generateScript() {
    if (topic.trim().length < 3) { setError('Write a topic first.'); return; }
    if ((setup.brand || '').trim().length < 2) { setError('Add your channel name: click Change above.'); return; }
    const session = await run('script', () => api('/api/pipeline/script/start', {
      method: 'POST', body: { topic: topic.trim(), angle: angle.trim(), genre: setup.genre, theme: setup.theme, brand: setup.brand.trim(),
        language: setup.language, voice: setup.voice, speed: setup.speed },
    }));
    if (session?.id) onReelChange(session.id);
  }
  const saveBlock = key => text => run(`block:${key}`, async () => setView(await api(`${base}/script/${key}`, { method: 'PUT', body: { text } })));

  // ---------- Voice
  async function makeVoice(sceneIndices) {
    await run(sceneIndices ? `voice:${sceneIndices.join(',')}` : 'voice', async () => {
      if (!view?.finalized) await api('/api/pipeline/script/finalize', { method: 'POST', body: { sessionId: reelId } });
      await api('/api/pipeline/audio/synthesize', { method: 'POST', body: { sessionId: reelId, ...(sceneIndices && { sceneIndices }) } });
      await loadView();
    });
  }
  // A new voice or speed for this reel: when the voice is already made, every scene is made again with it.
  async function applyVoice() {
    const choice = voiceEdit;
    if (!choice) return;
    if (choice.voice === view.voice && choice.speed === view.speed) { setVoiceEdit(null); return; }
    const updated = await run('voice-choice', () => api(`${base}/voice`, { method: 'PUT', body: choice }));
    if (!updated) return;
    setView(updated);
    setVoiceEdit(null);
    if (updated.voiced) await makeVoice(updated.scenes.map(scene => scene.index));
  }
  async function goToVoice() {
    setStep('voice');
    if (!view?.voiced) await makeVoice();
  }
  const saveScene = index => text => run(`scene:${index}`, async () => setView(await api(`${base}/scenes/${index}`, { method: 'PUT', body: { text } })));
  const pendingScenes = view?.voiced ? view.scenes.filter(scene => scene.needsVoice).map(scene => scene.index) : [];

  // ---------- Visuals
  const loadKit = useCallback(async () => {
    if (!kitBase) return null;
    const data = await api(kitBase);
    setKit(data);
    return data;
  }, [kitBase]);
  useEffect(() => { if (step === 'visuals' && reelId) loadKit().catch(failure => setError(failure.message)); }, [step, reelId, loadKit]);
  useEffect(() => {
    if (kit?.auto?.status !== 'running') return undefined;
    const timer = setInterval(() => { loadKit().catch(() => {}); }, 2000);
    return () => clearInterval(timer);
  }, [kit?.auto?.status, loadKit]);
  useEffect(() => { if (kit?.auto?.status === 'done' || kit?.auto?.status === 'failed') { loadView().catch(() => {}); onCreditsChange?.(); } }, [kit?.auto?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // A re-voiced scene changes the timing: redraw the preview stills (free) instead of leaving the old ones.
  const redrawn = useRef('');
  useEffect(() => {
    if (!kit?.kit || kit.stillsCurrent || kit.missingAssets?.length || kit.auto?.status === 'running' || kit.busy || busy) return;
    if (redrawn.current === kit.revision) return;
    redrawn.current = kit.revision;
    run('stills', async () => { await api(`${kitBase}/stills`, { method: 'POST' }); await loadKit(); });
  }, [kit]); // eslint-disable-line react-hooks/exhaustive-deps

  async function generateScenes() {
    const cost = kit?.costs?.plan ?? 0;
    if (cost > 0 && !(await confirm({
      title: kit?.draft ? 'Finish the scenes?' : 'Plan the scenes again?',
      message: `A new plan uses ${cost} credit. Your current scenes are replaced when it is ready. If it fails, the credit is put back.`,
      confirmLabel: `Plan for ${cost} credit`,
    }))) return;
    await run('scenes', async () => {
      await api(`${kitBase}/auto`, { method: 'POST' });
      await loadKit();
    });
  }
  /** A refunded reel takes its credit again to be finished: ask first. Returns the query to send, or null to stop. */
  async function finishRefunded() {
    if (!kit?.pictures?.refunded) return '';
    return (await confirm({
      title: 'Finish this reel?',
      message: `Your credit for this reel was put back because its pictures couldn't be made. Finishing it now uses ${kit.pictures.cost} credit (put back if the pictures still can't be made).`,
      confirmLabel: `Use ${kit.pictures.cost} credit`,
    })) ? '?confirm=1' : null;
  }
  async function retryImages() {
    const again = await finishRefunded();
    if (again === null) return;
    await run('images', async () => {
      try {
        let query = again;
        for (const assetId of kit?.missingAssets ?? []) {
          await api(`${kitBase}/assets/${encodeURIComponent(assetId)}/generate${query}`, { method: 'POST' });
          query = '';
        }
      } catch (failure) {
        // The note under the pictures says what happened; an error line is only needed if it could not be loaded.
        const fresh = await loadKit().catch(() => null);
        if (fresh?.kit?.imageError || failure.code === 'image') return;
        throw failure;
      }
      await api(`${kitBase}/stills`, { method: 'POST' });
      await loadKit();
    });
  }
  async function uploadPicture(assetId, file) {
    if (!file) return;
    const again = await finishRefunded();
    if (again === null) return;
    await run('images', async () => {
      const state = await api(`${kitBase}/assets/${encodeURIComponent(assetId)}${again}`, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
      if (!state.missingAssets?.length) await api(`${kitBase}/stills`, { method: 'POST' });
      await loadKit();
    });
  }
  async function changeLook(theme) {
    await run('look', async () => {
      await api(`${kitBase}/theme`, { method: 'PUT', body: { theme } });
      if (kit?.kit && !kit.missingAssets?.length) await api(`${kitBase}/stills`, { method: 'POST' });
      await Promise.all([loadKit(), loadView()]);
    });
  }

  // ---------- Render
  const loadRender = useCallback(async () => {
    if (!reelId) return null;
    const data = await api(`/api/pipeline/status/${encodeURIComponent(reelId)}`);
    setRender(previous => ({ state: data.renderState, queue: data.renderJob, mediaUrl: data.mediaUrl, versions: data.versions ?? [], upToDate: !!data.upToDate,
      watermark: !!data.watermark, canRemoveWatermark: !!data.canRemoveWatermark,
      note: previous?.note && data.renderState?.status === 'completed' ? previous.note : '' }));
    return data;
  }, [reelId]);
  useEffect(() => { if (step === 'render' && reelId) loadRender().catch(failure => setError(failure.message)); }, [step, reelId, loadRender]);
  useEffect(() => {
    const status = render?.state?.status;
    if (status !== 'queued' && status !== 'rendering') return undefined;
    const timer = setInterval(() => {
      loadRender().then(data => {
        const next = data?.renderState?.status;
        if (next === 'completed' || next === 'failed') { loadView().catch(() => {}); onCreditsChange?.(); onDone?.(); }
      }).catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [render?.state?.status, loadRender]); // eslint-disable-line react-hooks/exhaustive-deps

  async function generateReel() {
    const started = await run('render', async () => {
      try { return await api(`${kitBase}/render`, { method: 'POST', body: {} }); } catch (failure) {
        if (failure.code !== 'confirm') throw failure;
        // Something changed since the last version: a new one is a paid extra.
        if (!(await confirm({
          title: 'Make a new version?',
          message: `Something changed since your last version, so this makes a new one for ${failure.cost} credit. Your earlier versions stay in the Library (the newest 3 are kept). If the render fails, the credit is put back.`,
          confirmLabel: `Render for ${failure.cost} credit`,
        }))) return undefined;
        return api(`${kitBase}/render`, { method: 'POST', body: { confirm: true } });
      }
    });
    if (!started) return;
    setStep('render');
    await loadRender();
    if (started.unchanged) setRender(previous => previous && { ...previous, note: `Nothing changed since version ${started.version.n}, so here it is again. No credit was used.` });
    await loadView();
  }

  // ---------- Layout
  const stills = kit?.stillsCurrent ? kit.kit?.stills ?? [] : [];
  const autoRunning = kit?.auto?.status === 'running';
  const renderStatus = render?.state?.status;

  return (
    <div className="cr">
      <header className="cr-header">
        <div>
          <nav className="cr-crumbs" aria-label="Breadcrumb"><span>Studio</span><span aria-hidden="true">/</span><span className="current">Create reel</span></nav>
          <h1>{view?.title || 'New reel'}</h1>
        </div>
        <div className="cr-header-actions">
          {isAdmin && (
            <button type="button" className="cr-btn cr-btn-quiet" onClick={() => onOpenAdvanced(reelId)} title="Paste scripts, manual prompts, pronunciation list and logos">
              <Settings2 size={14} /><span>Advanced studio</span>
            </button>
          )}
          <button type="button" className="cr-btn cr-btn-secondary" onClick={() => onReelChange(null)}>
            <Plus size={14} /><span>New reel</span>
          </button>
        </div>
      </header>

      <PreferenceBar setup={shownSetup} options={reelOptions} locked={!!view} onChange={next => { setSetup(next); setError(current => (/channel name/i.test(current) ? '' : current)); }} onSaveDefault={onSavePreferences} />

      <Stepper current={step} reached={reached} onSelect={setStep} />

      {error && (
        <div className="cr-alert" role="alert">
          <span>{/Buy more credits/.test(error) ? "You're out of credits. " + error.replace(' Buy more credits to continue.', '') : error}</span>
          <span className="cr-alert-actions">
            {busyReel && (
              <button type="button" className="cr-btn cr-btn-secondary" onClick={() => { setError(''); onReelChange(busyReel); }}>Open that reel</button>
            )}
            {/Buy more credits/.test(error) && onBuyCredits && (
              <button type="button" className="cr-btn cr-btn-primary" onClick={onBuyCredits}>Buy credits</button>
            )}
            <button type="button" className="cr-icon-btn" onClick={() => setError('')} aria-label="Dismiss"><X size={14} /></button>
          </span>
        </div>
      )}

      {/* SCRIPT */}
      {step === 'script' && !view && (
        <section className="cr-card">
          <h2>What is the reel about?</h2>
          <p className="cr-sub">Write a topic. The angle is optional: leave it empty and the story is picked for you.</p>
          <div className="cr-form">
            <label className="cr-field">
              <span>Topic</span>
              <input className="cr-input" value={topic} onChange={event => setTopic(event.target.value)} maxLength={200}
                placeholder={genre?.examples?.[0] ? `e.g. ${genre.examples[0]}` : 'e.g. How UPI works when the bank server is down'}
                onKeyDown={event => event.key === 'Enter' && !busy && generateScript()} />
            </label>
            <label className="cr-field">
              <span>Angle <em>optional</em></span>
              <input className="cr-input" value={angle} onChange={event => setAngle(event.target.value)} maxLength={300}
                placeholder="A situation or focus, e.g. late-night rain in Mumbai" />
            </label>
          </div>
          {!!genre?.examples?.length && (
            <div className="cr-examples">
              <span>Try</span>
              {genre.examples.map(example => <button key={example} type="button" className="cr-chip" onClick={() => setTopic(example)}>{example}</button>)}
            </div>
          )}
          <div className="cr-actions">
            <span className="cr-muted">Uses 1 credit</span>
            {busy === 'script'
              ? <Busy text="Writing your script…" />
              : <button type="button" className="cr-btn cr-btn-primary" onClick={generateScript} disabled={!!busy || topic.trim().length < 3}><Wand2 size={14} /><span>Generate script</span></button>}
          </div>
        </section>
      )}

      {step === 'script' && view && (
        <section className="cr-card">
          <div className="cr-card-head">
            <div>
              <h2>Script</h2>
              <p className="cr-sub">Read it through and edit any part. Changing the script after the voice is made means making the voice again.</p>
            </div>
          </div>
          <EditableText label="Title" text={view.title} multiline={false} busy={busy === 'block:title'} onSave={saveBlock('title')} />
          {view.script.map(block => (
            <EditableText key={block.key} label={block.label} text={block.hinglish} busy={busy === `block:${block.key}`} onSave={saveBlock(block.key)} />
          ))}
          <div className="cr-actions">
            <button type="button" className="cr-btn cr-btn-primary" onClick={goToVoice} disabled={!!busy}>
              <span>{view.voiced ? 'Continue to voice' : 'Make the voice'}</span><ArrowRight size={14} />
            </button>
          </div>
        </section>
      )}

      {/* VOICE */}
      {step === 'voice' && view && (
        <section className="cr-card">
          <div className="cr-card-head">
            <div>
              <h2>Voice</h2>
              <p className="cr-sub">Play any scene. If a line or a word sounds wrong, edit the scene (spell the word the way it should sound) and make that scene again.</p>
            </div>
            {view.fullAudioUrl && view.voiced && <audio className="cr-audio" controls preload="none" src={view.fullAudioUrl} />}
          </div>
          {voiceEdit ? (
            <div className="cr-voice-edit">
              <div className="cr-field">
                <span>Voice</span>
                <VoicePicker voices={reelOptions?.voices} language={view.language} value={voiceEdit.voice} onChange={voice => setVoiceEdit(current => ({ ...current, voice }))} />
              </div>
              <div className="cr-field">
                <span>Speed</span>
                <SpeedPicker speeds={reelOptions?.speeds} value={voiceEdit.speed} onChange={speed => setVoiceEdit(current => ({ ...current, speed }))} />
              </div>
              <div className="cr-prefs-actions">
                {view.voiced && <span className="cr-muted" style={{ marginRight: 'auto' }}>Every scene is made again with the new voice. Free.</span>}
                <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setVoiceEdit(null)} disabled={!!busy}>Cancel</button>
                <button type="button" className="cr-btn cr-btn-primary" onClick={applyVoice} disabled={!!busy}>{view.voiced ? 'Use this voice' : 'Apply'}</button>
              </div>
            </div>
          ) : (
            <div className="cr-voice-choice">
              <span><em>Voice</em>{voiceSummary(reelOptions, view.voice, view.speed)}</span>
              <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setVoiceEdit({ voice: view.voice, speed: view.speed })} disabled={!!busy}>Change voice</button>
            </div>
          )}
          {busy === 'voice' && <Busy text="Making the voice for every scene… this takes about a minute." />}
          {!view.voiced && busy !== 'voice' && (
            <div className="cr-empty">
              <p>The voice is not made yet.</p>
              <button type="button" className="cr-btn cr-btn-primary" onClick={() => makeVoice()} disabled={!!busy}><Sparkles size={14} /><span>Make the voice</span></button>
            </div>
          )}
          {pendingScenes.length > 1 && (
            <div className="cr-note">
              <span>{pendingScenes.length} edited scenes need a new voice.</span>
              <button type="button" className="cr-btn cr-btn-secondary" onClick={() => makeVoice(pendingScenes)} disabled={!!busy}><RefreshCw size={14} /><span>Make them again</span></button>
            </div>
          )}
          <div className="cr-scenes">
            {view.scenes.map(scene => (
              <div key={scene.index} className="cr-scene">
                <div className="cr-scene-side">
                  <PlayButton src={scene.needsVoice ? null : scene.audioUrl} />
                </div>
                <EditableText label={`Scene ${scene.index + 1}${scene.durationSec && !scene.needsVoice ? ` · ${Math.round(scene.durationSec)}s` : ''}`}
                  text={scene.hinglish} busy={busy === `scene:${scene.index}`} onSave={saveScene(scene.index)}
                  footer={view.voiced && scene.needsVoice ? (
                    <div className="cr-scene-redo">
                      {busy === `voice:${scene.index}`
                        ? <Busy text="Making this scene again…" />
                        : <button type="button" className="cr-btn cr-btn-secondary" onClick={() => makeVoice([scene.index])} disabled={!!busy}><RefreshCw size={14} /><span>Make this scene again</span></button>}
                    </div>
                  ) : null} />
              </div>
            ))}
          </div>
          <div className="cr-actions">
            <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setStep('script')}>Back to script</button>
            <button type="button" className="cr-btn cr-btn-primary" onClick={() => setStep('visuals')} disabled={!!busy || !view.voiced || pendingScenes.length > 0}>
              <span>Continue to visuals</span><ArrowRight size={14} />
            </button>
          </div>
        </section>
      )}

      {/* VISUALS */}
      {step === 'visuals' && view && (
        <section className="cr-card">
          <div className="cr-card-head">
            <div>
              <h2>Visuals</h2>
              <p className="cr-sub">The scenes are planned and drawn for your voice. Check the preview, then generate the reel.</p>
            </div>
            <div className="cr-head-tools">
              {reelOptions && kit?.kit && (
                <label className="cr-inline">
                  <span>Look</span>
                  <select className="cr-select" value={view.theme} disabled={!!busy || autoRunning} onChange={event => changeLook(event.target.value)}>
                    {reelOptions.themes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
              )}
              {isAdmin && (
                <button type="button" className={`cr-btn cr-btn-quiet ${manualVisuals ? 'on' : ''}`} onClick={() => setManualVisuals(value => !value)}>
                  <SlidersHorizontal size={14} /><span>{manualVisuals ? 'Simple view' : 'Copy prompt / paste plan'}</span>
                </button>
              )}
            </div>
          </div>

          {isAdmin && manualVisuals ? (
            <KitVisualStage sessionId={reelId} toApiUrl={path => path} onReadyChange={() => {}} onRender={generateReel}
              onCreditsChange={() => { onCreditsChange?.(); loadKit().catch(() => {}); }} />
          ) : (
            <>
              {!kit && <Busy text="Loading…" />}
              {kit && !kit.kit && !kit.draft && !autoRunning && busy !== 'scenes' && (
                <div className="cr-empty">
                  <p>Turn your script and voice into animated scenes.</p>
                  <button type="button" className="cr-btn cr-btn-primary" onClick={generateScenes} disabled={!!busy}><Sparkles size={14} /><span>Generate scenes</span></button>
                </div>
              )}
              {(autoRunning || busy === 'scenes') && <Busy text={kit?.auto?.progress?.message ? kit.auto.progress.message.replace(/\s*\((OpenAI|Groq|Gemini|Cloudflare)[^)]*\)/gi, '') : 'Planning your scenes…'} />}
              {!autoRunning && kit?.draft && (
                <div className="cr-note error">
                  <span>{kit.draft.done} of {kit.draft.total} scenes are ready. {kit.draft.total - kit.draft.done === 1 ? 'One scene' : `${kit.draft.total - kit.draft.done} scenes`} couldn't be made this time. Your credit was not used. Try again to finish only {kit.draft.total - kit.draft.done === 1 ? 'that scene' : 'those scenes'}.</span>
                  <button type="button" className="cr-btn cr-btn-secondary" onClick={generateScenes} disabled={!!busy}><RefreshCw size={14} /><span>Finish scenes</span></button>
                </div>
              )}
              {kit?.auto?.status === 'failed' && !autoRunning && !kit?.draft && (
                <div className="cr-note error">
                  <span>The scenes could not be made this time. Your credit was not used. Try again.</span>
                  <button type="button" className="cr-btn cr-btn-secondary" onClick={generateScenes} disabled={!!busy}><RefreshCw size={14} /><span>Try again</span></button>
                </div>
              )}
              {kit?.kit && !autoRunning && kit.missingAssets?.length > 0 && (
                <div className="cr-note cr-pictures">
                  <span>{picturesNote(kit)}</span>
                  {busy === 'images'
                    ? <Busy text="Working on the pictures…" />
                    : <button type="button" className="cr-btn cr-btn-secondary" onClick={retryImages} disabled={!!busy}>
                        <RefreshCw size={14} /><span>{kit.kit.imageError || kit.pictures ? 'Try again' : 'Draw them'}</span>
                      </button>}
                  {busy !== 'images' && kit.missingPictures?.length > 0 && !kit.pictures?.refunded && (
                    <span className="cr-muted cr-upload-note">Uploading your own pictures is free. Your reel's credit already covers the script, voice and animation.</span>
                  )}
                  {busy !== 'images' && (kit.missingPictures ?? []).map(picture => (
                    <label key={picture.id} className={`cr-upload${busy ? ' disabled' : ''}`}>
                      <span className="cr-muted">{picture.about || picture.id}</span>
                      <span className="cr-btn cr-btn-quiet"><Upload size={14} /><span>Upload your own</span></span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={!!busy}
                        onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; uploadPicture(picture.id, file); }} />
                    </label>
                  ))}
                </div>
              )}
              {busy === 'look' && <Busy text="Updating the look…" />}
              {busy === 'stills' && <Busy text="Drawing the preview…" />}
              {stills.length > 0 && !autoRunning && (
                <div className="cr-stills">
                  {stills.map((still, index) => (
                    <figure key={`${still.shot}-${still.url}`}>
                      <img src={still.url} alt={`Shot ${index + 1}`} loading="lazy" />
                      <figcaption>Shot {index + 1}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {kit?.kit && !autoRunning && (
                <div className="cr-actions">
                  <button type="button" className="cr-btn cr-btn-quiet" onClick={generateScenes} disabled={!!busy}>Plan the scenes again</button>
                  <button type="button" className="cr-btn cr-btn-primary" onClick={generateReel} disabled={!!busy || !stills.length || kit.missingAssets?.length > 0}>
                    <Sparkles size={14} /><span>Generate reel</span>
                  </button>
                </div>
              )}
              {kit?.kit && !autoRunning && kit.watermark && (
                <p className="cr-muted cr-watermark-note">Free reels carry a moving DYC Studio watermark. Buy any credit pack and all your reels are made without it.</p>
              )}
            </>
          )}
        </section>
      )}

      {/* RENDER */}
      {step === 'render' && view && (
        <section className="cr-card">
          <h2>Your reel</h2>
          {(renderStatus === 'queued' || renderStatus === 'rendering') && (
            <div className="cr-progress">
              <div className="cr-progress-top">
                <span>{renderStatus === 'queued'
                  ? (render?.queue?.position > 1 ? `Waiting in line · ${render.queue.position - 1} reel${render.queue.position === 2 ? '' : 's'} ahead` : 'Starting…')
                  : 'Rendering your reel'}</span>
                <strong>{render?.state?.progress ?? 0}%</strong>
              </div>
              <div className="cr-progress-bar"><div style={{ width: `${render?.state?.progress ?? 0}%` }} /></div>
              <p className="cr-muted">You can leave this page; the reel keeps rendering and appears in your Library.
                {render?.versions?.length > 0 && ` Version ${render.versions.at(-1).n} stays below until the new one is ready.`}</p>
            </div>
          )}
          {(renderStatus === 'queued' || renderStatus === 'rendering' || renderStatus === 'failed') && render?.versions?.length > 0 && (
            <div className="cr-result">
              <video src={render.versions.at(-1).mediaUrl} controls playsInline preload="metadata" />
              <div className="cr-result-side">
                <p className="cr-muted">Version {render.versions.at(-1).n}</p>
                <VersionList versions={render.versions} title={view.title} />
              </div>
            </div>
          )}
          {renderStatus === 'failed' && (
            <div className="cr-note error">
              <span>{render.state.error || 'The render failed.'} Your credit was put back.</span>
              <button type="button" className="cr-btn cr-btn-secondary" onClick={generateReel} disabled={!!busy}><RefreshCw size={14} /><span>Try again</span></button>
            </div>
          )}
          {renderStatus === 'completed' && render?.mediaUrl && (
            <div className="cr-result">
              <video src={render.mediaUrl} controls playsInline preload="metadata" />
              <div className="cr-result-side ps-side">
                <p className="cr-done"><Check size={16} /> Ready to post{render.versions?.length > 1 ? ` · version ${render.versions.at(-1).n}` : ''}</p>
                {render.note && <p className="cr-muted">{render.note}</p>}
                {render.canRemoveWatermark && (
                  <div className="cr-note">
                    <span>You have a credit pack now, so this reel can be made without the watermark, free.</span>
                    <button type="button" className="cr-btn cr-btn-secondary" onClick={generateReel} disabled={!!busy}><Sparkles size={14} /><span>Remove watermark</span></button>
                  </div>
                )}
                {render.watermark && render.versions?.at(-1)?.watermark && (
                  <div className="cr-note">
                    <span>This reel has the free-trial watermark. Buy any credit pack to make it again without one, free.</span>
                    {onBuyCredits && <button type="button" className="cr-btn cr-btn-secondary" onClick={onBuyCredits}><span>Buy credits</span></button>}
                  </div>
                )}
                <PostSteps mediaUrl={render.mediaUrl} fileName={`${(view.title || 'reel').replace(/[^\w-]+/g, '_')}.mp4`} caption={view.caption}
                  versionLabel={render.versions?.length > 1 ? `version ${render.versions.at(-1).n}` : ''} />
                {render.versions?.length > 1 && <VersionList versions={render.versions.slice(0, -1)} title={view.title} label="Earlier versions" />}
                <button type="button" className="cr-btn cr-btn-secondary" onClick={() => onReelChange(null)}><Plus size={14} /><span>Create another reel</span></button>
                <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setStep('visuals')}>Back to visuals</button>
              </div>
            </div>
          )}
          {(renderStatus === 'completed' || render?.versions?.length > 0) && (
            <CaptionCard caption={view.caption} captionCost={view.captionCost} busy={busy}
              onSave={caption => run('caption', async () => { setView(await api(`${base}/caption`, { method: 'PUT', body: { caption } })); return true; })}
              onWrite={() => run('caption', async () => setView(await api(`${base}/caption/write`, { method: 'POST' })))} />
          )}
          {publishing && render?.mediaUrl && (
            <PublishDialog reel={{ id: reelId, title: view.title, caption: view.caption, versions: render.versions?.length ? render.versions : [{ n: null, mediaUrl: render.mediaUrl }] }}
              onClose={() => setPublishing(false)} onOpenInstagram={onOpenInstagram} />
          )}
          {!render && <Busy text="Loading…" />}
          {render && (!renderStatus || renderStatus === 'idle') && (
            <div className="cr-empty">
              <p>This reel has not been rendered yet.</p>
              <button type="button" className="cr-btn cr-btn-primary" onClick={() => setStep('visuals')}><span>Go to visuals</span><ArrowRight size={14} /></button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** The Instagram caption under the finished reel: read, copy, edit, or have it written again. */
export function CaptionCard({ caption, captionCost, busy, onSave, onWrite }) {
  const { confirm } = useDialog();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(caption ?? '');
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!editing) setDraft(caption ?? ''); }, [caption, editing]);
  const tags = (draft.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  const tooLong = draft.length > 2200 || tags > 30;
  const cost = captionCost ?? (caption ? 0.25 : 0);
  async function writeWithConfirm() {
    if (cost > 0 && !(await confirm({
      title: 'Write a new caption?',
      message: `Writing a new caption uses ${cost} credit. Your current caption is replaced when it is ready. If it fails, the credit is put back.`,
      confirmLabel: `Write for ${cost} credit`,
    }))) return;
    onWrite?.();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(caption); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the text is selectable */ }
  }
  return (
    <div className="cr-caption">
      <div className="cr-caption-head">
        <h3>Caption</h3>
        {!editing && caption && (
          <span className="cr-caption-actions">
            <button type="button" className="cr-btn cr-btn-quiet" onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />}<span>{copied ? 'Copied' : 'Copy'}</span></button>
            <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setEditing(true)} disabled={!!busy}><Pencil size={14} /><span>Edit</span></button>
            <button type="button" className="cr-btn cr-btn-quiet" onClick={writeWithConfirm} disabled={!!busy}><RefreshCw size={14} /><span>Write again</span></button>
          </span>
        )}
      </div>
      {busy === 'caption' && <Busy text="Working on the caption…" />}
      {busy !== 'caption' && !editing && (caption
        ? <p className="cr-caption-text">{caption}</p>
        : (
          <div className="cr-caption-empty">
            <span className="cr-muted">This reel has no caption yet.</span>
            <button type="button" className="cr-btn cr-btn-secondary" onClick={writeWithConfirm} disabled={!!busy}><Sparkles size={14} /><span>Write a caption</span></button>
            <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setEditing(true)} disabled={!!busy}><Pencil size={14} /><span>Write my own</span></button>
          </div>
        ))}
      {busy !== 'caption' && editing && (
        <>
          <textarea className="cr-caption-input" value={draft} onChange={event => setDraft(event.target.value)} rows={9} autoFocus />
          <div className="cr-caption-foot">
            <span className={`cr-muted${tooLong ? ' cr-over' : ''}`}>{draft.length.toLocaleString('en-IN')} / 2,200 characters · {tags} / 30 hashtags</span>
            <span className="cr-caption-actions">
              <button type="button" className="cr-btn cr-btn-quiet" onClick={() => { setEditing(false); setDraft(caption ?? ''); }}>Cancel</button>
              <button type="button" className="cr-btn cr-btn-primary" disabled={!!busy || tooLong}
                onClick={async () => { if (await onSave(draft)) setEditing(false); }}><Check size={14} /><span>Save caption</span></button>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

/** Download links for kept versions (newest last; the studio keeps the latest 3). */
function VersionList({ versions, title, label = 'Versions' }) {
  const name = (title || 'reel').replace(/[^\w-]+/g, '_');
  return (
    <div className="cr-versions">
      <span className="cr-muted">{label}</span>
      {[...versions].reverse().map(version => (
        <a key={version.n} className="cr-btn cr-btn-quiet" href={version.mediaUrl} download={`${name}_v${version.n}.mp4`}>
          <Download size={14} /><span>Version {version.n}{version.durationSec ? ` · ${version.durationSec}s` : ''}</span>
        </a>
      ))}
    </div>
  );
}

/** What the creator needs to know about missing story pictures (no provider or billing terms). */
function picturesNote(kit) {
  const count = kit.missingAssets.length;
  if (kit.pictures?.refunded) return "The pictures couldn't be made within a day, so your credit was put back. Your reel is still saved: try again or upload your own pictures to finish it.";
  if (kit.kit.imageError || kit.pictures?.waiting) return "Pictures couldn't be made right now. Your reel is saved, and we'll keep trying in the background. You can also try again now or upload your own.";
  return `${count} story picture${count === 1 ? ' is' : 's are'} still missing.`;
}
