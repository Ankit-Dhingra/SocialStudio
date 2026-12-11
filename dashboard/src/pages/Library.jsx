import React from 'react';
import { Download, Edit3, Film, Play, PlusCircle, RefreshCw, Trash2 } from 'lucide-react';

// Finished reels with their video.
export function LibraryPage({ handleDeleteSession, libraryReels, loadSessions, openSimpleReel, setPreviewModalUrl }) {
  return (
    <div className="overview-container">
      <div className="overview-header">
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#fafafa', letterSpacing: -0.4, margin: '0 0 4px' }}>
            Reel Library ({libraryReels.length})
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            All exported 1080×1920 developer reels ready to preview, download, or remix in Studio.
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
                  {sess.angle || 'System Design Reel'}
                </p>
              </div>

              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                1080×1920 Full HD • MP4 Video • {sess.scenesCount || 12} Cuts
              </div>

              <div className="reel-card-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setPreviewModalUrl(sess.mediaUrl)}
                  style={{ flex: 1, gap: 6 }}
                >
                  <Play size={12} fill="#09090b" />
                  <span>Play Reel</span>
                </button>
                <a
                  href={sess.mediaUrl}
                  download={`${(sess.title || sess.topic).replace(/\s+/g, '_')}.mp4`}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '0 10px' }}
                  title="Download MP4"
                >
                  <Download size={13} />
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openSimpleReel(sess.id)}
                  style={{ padding: '0 10px' }}
                  title="Edit in Studio (Prefill all values)"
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
    </div>
  );
}
