import React from 'react';
import { FileText, PlusCircle, RefreshCw, Trash2, Wand2 } from 'lucide-react';

// Reels in progress (no video yet).
// Where a draft stands, from the summary's stage (older summaries fall back to the voice/script flags).
const stages = {
  started: ['Writing the script', '#fbbf24'],
  script: ['Script ready', '#fbbf24'],
  voice: ['Voice ready', '#38bdf8'],
  'scenes-partial': ['Scenes part-done', '#c084fc'],
  scenes: ['Scenes ready', '#c084fc'],
  pictures: ['Waiting for pictures', '#fb923c'],
  rendering: ['Rendering', '#4ade80'],
  'render-failed': ['Render failed', '#fb7185'],
  refunded: ['Refunded · pictures missing', '#fb7185'],
};
function stageOf(sess) {
  const key = sess.stage ?? (sess.hasAudio ? 'voice' : sess.hasStoryboard ? 'script' : 'started');
  const [label, color] = stages[key] ?? stages.started;
  return { label, color };
}

export function DraftsPage({ draftsList, handleDeleteSession, loadSessions, openSimpleReel, reelOptions }) {
  const genreLabel = id => reelOptions?.genres?.find(genre => genre.id === id)?.label;
  return (
    <div className="overview-container">
      <div className="overview-header">
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#fafafa', letterSpacing: -0.4, margin: '0 0 4px' }}>
            Saved Drafts ({draftsList.length})
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            Reels you haven't finished yet. Pick one up where you left it.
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
            Every reel you start is saved here automatically until its video is ready.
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
            const stage = stageOf(sess);
            const stageLabel = stage.label;
            const stageColor = stage.color;
            const stageBg = `${stage.color}1f`;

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
                    {genreLabel(sess.genre) || sess.angle || 'Reel'}
                  </p>
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {sess.scenesCount ? `${sess.scenesCount} scenes` : 'No script yet'}{sess.duration ? ` · about ${sess.duration}` : ''}
                </div>

                <div className="reel-card-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openSimpleReel(sess.id)}
                    style={{ flex: 1, gap: 6 }}
                  >
                    <Wand2 size={12} />
                    <span>Continue</span>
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
