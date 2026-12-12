import React from 'react';
import { FileText, PlusCircle, RefreshCw, Trash2, Wand2 } from 'lucide-react';

// Reels in progress (no video yet).
export function DraftsPage({ draftsList, handleDeleteSession, loadSessions, openSimpleReel }) {
  return (
    <div className="overview-container">
      <div className="overview-header">
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#fafafa', letterSpacing: -0.4, margin: '0 0 4px' }}>
            Saved Drafts ({draftsList.length})
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            Resume your unfinished scripts, voiceovers, or storyboard cuts anytime.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadSessions} title="Refresh Drafts">
            <RefreshCw size={13} />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openSimpleReel(null)}
            style={{ height: 38, padding: '0 18px', gap: 8 }}
          >
            <PlusCircle size={15} />
            <span>New Reel</span>
          </button>
        </div>
      </div>

      {draftsList.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-state-icon">
            <FileText size={24} />
          </div>
          <h4 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#fafafa' }}>
            No Saved Drafts
          </h4>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, maxWidth: 420 }}>
            When creating a reel, click "Save as Draft" to preserve your script and audio progress here.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openSimpleReel(null)}
            style={{ marginTop: 6, gap: 6 }}
          >
            <PlusCircle size={13} />
            <span>Start a Reel</span>
          </button>
        </div>
      ) : (
        <div className="reels-grid">
          {draftsList.map((sess) => {
            const stageLabel = sess.refunded
              ? 'Refunded · pictures missing'
              : sess.waitingForPictures
              ? 'Waiting for pictures'
              : sess.hasAudio
              ? 'Stage 2: Voiceover Ready'
              : sess.hasStoryboard
              ? 'Stage 3: Storyboard Ready'
              : 'Stage 1: Script Draft';
            const stageBg = sess.refunded || sess.waitingForPictures
              ? 'rgba(244, 63, 94, 0.12)'
              : sess.hasAudio
              ? 'rgba(56, 189, 248, 0.12)'
              : sess.hasStoryboard
              ? 'rgba(168, 85, 247, 0.12)'
              : 'rgba(245, 158, 11, 0.12)';
            const stageColor = sess.refunded || sess.waitingForPictures
              ? '#fb7185'
              : sess.hasAudio
              ? '#38bdf8'
              : sess.hasStoryboard
              ? '#c084fc'
              : '#fbbf24';

            return (
              <div key={sess.id} className="reel-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span
                    className="badge-mono"
                    style={{
                      background: stageBg,
                      color: stageColor,
                      border: `1px solid ${stageColor}33`,
                    }}
                  >
                    {stageLabel}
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
                  {sess.scenesCount ? `${sess.scenesCount} Cuts` : 'Script In Progress'} • {sess.hasAudio ? 'Voiceover Synthesized' : 'Awaiting Audio'}
                </div>

                <div className="reel-card-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openSimpleReel(sess.id)}
                    style={{ flex: 1, gap: 6 }}
                  >
                    <Wand2 size={12} />
                    <span>Resume & Edit</span>
                  </button>
                  <button
                    type="button"
                    className="btn-danger-ghost"
                    onClick={(e) => handleDeleteSession(sess.id, e)}
                    title="Delete Draft"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
