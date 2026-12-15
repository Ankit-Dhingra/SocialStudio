import React, { useEffect, useState } from 'react';
import { Download, Edit3, Film, Play, PlusCircle, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { pipelineFetch } from '../lib/pipeline-api.js';
import { PublishDialog } from '../components/PublishDialog.jsx';
import { CaptionCard } from './CreateReel.jsx';
import { InstagramIcon } from '../lib/instagram.jsx';

const fileName = (title, n) => `${(title || 'reel').replace(/[^\w-]+/g, '_')}${n ? `_v${n}` : ''}.mp4`;

/** One finished reel: its newest video, every kept version, and what can be done with it. */
function ReelPage({ reel, genre, onClose, onEdit, onDelete, onOpenInstagram, onCreditsChange }) {
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [captionBusy, setCaptionBusy] = useState('');
  useEffect(() => {
    let live = true;
    pipelineFetch(`/api/pipeline/status/${encodeURIComponent(reel.id)}`)
      .then(async response => { const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || 'Could not open the reel.'); return data; })
      .then(data => { if (live) setStatus(data); }).catch(failure => { if (live) setError(failure.message); });
    const onKey = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { live = false; window.removeEventListener('keydown', onKey); };
  }, [reel.id, onClose]);
  const versions = status?.versions?.length ? status.versions : reel.mediaUrl ? [{ n: 0, mediaUrl: reel.mediaUrl }] : [];
  const [shown, setShown] = useState(null);
  const current = versions.find(version => version.n === shown) ?? versions.at(-1);
  const renderStatus = status?.renderState?.status;

  /** A pack was bought since this reel was made: makes it again without the watermark, free. */
  async function removeWatermark() {
    setCaptionBusy('watermark');
    setError('');
    try {
      const response = await pipelineFetch(`/api/pipeline/kit/${encodeURIComponent(reel.id)}/render`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not start the render.');
      setStatus(prev => prev ? { ...prev, renderState: data.renderState, canRemoveWatermark: false } : prev);
    } catch (failure) { setError(failure.message); } finally { setCaptionBusy(''); }
  }

  async function updateCaption(path, options) {
    setCaptionBusy('caption');
    setError('');
    try {
      const response = await pipelineFetch(`/api/pipeline/reel/${encodeURIComponent(reel.id)}${path}`, options);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not update caption.');
      setStatus(prev => prev ? { ...prev, captionCost: data.captionCost, session: { ...prev.session, postCaption: data.caption ?? '' } } : prev);
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setCaptionBusy('');
      onCreditsChange?.();
    }
  }
  return (
    <div className="app-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="reel-page" role="dialog" aria-modal="true" aria-label={reel.title || reel.topic}>
        <div className="reel-page-head">
          <div>
            <h3>{reel.title || reel.topic}</h3>
            <p>{[genre, reel.duration].filter(Boolean).join(' · ')}</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <div className="reel-page-body">
          {current ? <video key={current.mediaUrl} src={current.mediaUrl} controls playsInline autoPlay preload="metadata" /> : <div className="reel-page-empty">No video yet.</div>}
          <div className="reel-page-side">
            {error && <p className="reel-page-note error">{error}</p>}
            {(renderStatus === 'queued' || renderStatus === 'rendering') && <p className="reel-page-note">A new version is rendering. The newest finished one is shown until it is ready.</p>}
            {current && (
              <a className="btn btn-primary btn-sm" href={current.mediaUrl} download={fileName(reel.title || reel.topic, current.n)}>
                <Download size={13} /><span>Download{versions.length > 1 && current.n ? ` version ${current.n}` : ''}</span>
              </a>
            )}
            {status?.canRemoveWatermark && renderStatus !== 'queued' && renderStatus !== 'rendering' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={removeWatermark} disabled={!!captionBusy}>
                <Sparkles size={13} /><span>Remove watermark (free)</span>
              </button>
            )}
            {status?.watermark && current?.watermark && <p className="reel-page-note">This reel has the free-trial watermark. Buy any credit pack to remove it.</p>}
            {current && status && (
              <button type="button" className="btn btn-secondary btn-sm ig-btn-soon" disabled title="Instagram publishing is launching soon">
                <InstagramIcon size={13} /><span>Publish to Instagram</span><span className="ig-soon-inline">Launching Soon</span>
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={onEdit}><Edit3 size={13} /><span>Edit visuals</span></button>
            <button type="button" className="btn-danger-ghost reel-page-delete" onClick={onDelete}><Trash2 size={13} /><span>Delete reel</span></button>
            {versions.length > 1 && (
              <div className="reel-page-versions">
                <span>Versions (the newest 3 are kept)</span>
                {[...versions].reverse().map(version => (
                  <button type="button" key={version.n} className={`reel-page-version${version.n === current?.n ? ' active' : ''}`} onClick={() => setShown(version.n)}>
                    <Play size={11} /><span>Version {version.n}{version.durationSec ? ` · ${version.durationSec}s` : ''}</span>
                    <small>{version.createdAt ? new Date(version.createdAt).toLocaleDateString() : ''}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {status && (
          <CaptionCard
            caption={status.session?.postCaption ?? ''}
            captionCost={status.captionCost ?? ((status.session?.postCaption || (status.session?.usage?.captions ?? 0) >= 1) ? 0.25 : 0)}
            busy={captionBusy}
            onSave={caption => updateCaption('/caption', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caption }) })}
            onWrite={() => updateCaption('/caption/write', { method: 'POST' })}
          />
        )}
      </div>
      {publishing && (
        <PublishDialog reel={{ id: reel.id, title: reel.title || reel.topic, caption: status?.session?.postCaption ?? '', versions: status?.versions?.length ? status.versions : [{ n: null, mediaUrl: current.mediaUrl }] }}
          onClose={() => setPublishing(false)} onOpenInstagram={() => { onClose(); onOpenInstagram?.(); }} />
      )}
    </div>
  );
}

// Finished reels with their video.
export function LibraryPage({ handleDeleteSession, libraryReels, loadSessions, openSimpleReel, reelOptions, setActiveNav, onCreditsChange }) {
  const [openId, setOpenId] = useState(null);
  const open = libraryReels.find(reel => reel.id === openId);
  const genreLabel = id => reelOptions?.genres?.find(genre => genre.id === id)?.label;
  const close = React.useCallback(() => setOpenId(null), []);
  return (
    <div className="overview-container">
      <div className="overview-header">
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#fafafa', letterSpacing: -0.4, margin: '0 0 4px' }}>
            Reel Library ({libraryReels.length})
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            Your finished reels. Open one to watch it, download any kept version, or change its visuals.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadSessions} title="Refresh Library">
            <RefreshCw size={13} />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openSimpleReel(null)}
            style={{ height: 38, padding: '0 18px', gap: 8 }}
          >
            <PlusCircle size={15} />
            <span>Create Reel</span>
          </button>
        </div>
      </div>

      {libraryReels.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-state-icon">
            <Film size={24} />
          </div>
          <h4 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#fafafa' }}>
            No Rendered Reels in Library
          </h4>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, maxWidth: 440 }}>
            Your finished video renders will be saved here automatically with instant MP4 downloads.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openSimpleReel(null)}
            style={{ marginTop: 6, gap: 6 }}
          >
            <PlusCircle size={13} />
            <span>Render Your First Reel</span>
          </button>
        </div>
      ) : (
        <div className="reels-grid">
          {libraryReels.map((sess) => (
            <div key={sess.id} className="reel-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="badge-mono" style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#4ade80', border: '1px solid rgba(34, 197, 94, 0.2)' }}>
                  Ready • {sess.duration || '~80s'}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {new Date(sess.updatedAt).toLocaleDateString()}
                </span>
              </div>

              <div>
                <h4 title={sess.title || sess.topic} style={{ fontSize: 14, fontWeight: 700, margin: '0 0 4px', color: '#fff' }}>
                  {sess.title || sess.topic}
                </h4>
                <p title={sess.angle} style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                  {genreLabel(sess.genre) || sess.angle || 'Reel'}
                </p>
              </div>

              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                1080×1920 MP4{sess.versions > 1 ? ` · ${sess.versions} versions` : ''}{sess.renderStatus === 'queued' || sess.renderStatus === 'rendering' ? ' · new version rendering' : ''}
              </div>

              <div className="reel-card-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setOpenId(sess.id)}
                  style={{ flex: 1, gap: 6 }}
                >
                  <Play size={12} fill="#09090b" />
                  <span>Open</span>
                </button>
                <a
                  href={sess.mediaUrl}
                  download={fileName(sess.title || sess.topic)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '0 10px' }}
                  title="Download MP4"
                >
                  <Download size={13} />
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openSimpleReel(sess.id, 'visuals')}
                  style={{ padding: '0 10px' }}
                  title="Edit visuals"
                >
                  <Edit3 size={13} />
                </button>
                <button
                  type="button"
                  className="btn-danger-ghost"
                  onClick={(e) => handleDeleteSession(sess.id, e)}
                  title="Delete Reel"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {open && (
        <ReelPage reel={open} genre={genreLabel(open.genre)} onClose={close}
          onEdit={() => { setOpenId(null); openSimpleReel(open.id, 'visuals'); }}
          onDelete={async () => { if (await handleDeleteSession(open.id)) setOpenId(null); }}
          onOpenInstagram={() => setActiveNav('instagram')}
          onCreditsChange={onCreditsChange} />
      )}
    </div>
  );
}
