import React from 'react';
import { creditLevel } from '../lib/credit-level.js';
import { ArrowRight, Coins, Download, Edit3, FileText, Film, Play, PlusCircle } from 'lucide-react';

// Home after sign-in: Library, Drafts and Credits boxes and the latest rendered reels.
export function OverviewPage({ account, credits, creditsText, draftsList, libraryReels, openSimpleReel, setActiveNav, setPreviewModalUrl, openBuyCredits }) {
  return (
    <div className="ov">
      <header className="ov-header">
        <div>
          <h1>{account?.firstName ? `Welcome back, ${account.firstName}` : 'Overview'}</h1>
          <p>Your reels, drafts and credits at a glance.</p>
        </div>
        <button type="button" className="cr-btn cr-btn-primary" onClick={() => openSimpleReel(null)}>
          <PlusCircle size={15} />
          <span>Create reel</span>
        </button>
      </header>

      <div className="ov-stats">
        <button type="button" className="ov-stat" onClick={() => setActiveNav('library')}>
          <span className="ov-stat-label"><Film size={14} /> Library</span>
          <span className="ov-stat-value">{libraryReels.length}</span>
          <span className="ov-stat-sub">Finished reels <ArrowRight size={12} /></span>
        </button>
        <button type="button" className="ov-stat" onClick={() => setActiveNav('drafts')}>
          <span className="ov-stat-label"><FileText size={14} /> Drafts</span>
          <span className="ov-stat-value">{draftsList.length}</span>
          <span className="ov-stat-sub">Reels in progress <ArrowRight size={12} /></span>
        </button>
        <div className={`ov-stat ov-stat-static level-${creditLevel(credits)}`}>
          <div className="ov-stat-head">
            <span className="ov-stat-label"><Coins size={14} /> Credits</span>
            <button type="button" className="cr-btn cr-btn-primary ov-stat-buy" onClick={() => openBuyCredits()}>Buy credits</button>
          </div>
          <span className="ov-stat-value">{creditsText}</span>
          <span className="ov-stat-sub">{{
            ok: '1 credit makes 1 reel', low: 'Running low: enough for a reel or two', empty: 'Buy credits to make your next reel',
          }[creditLevel(credits)]}</span>
        </div>
      </div>

      <section className="ov-section">
        <div className="ov-section-head">
          <h2>Recently rendered</h2>
          {libraryReels.length > 0 && (
            <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setActiveNav('library')}>
              <span>View all</span><ArrowRight size={13} />
            </button>
          )}
        </div>
        {libraryReels.length > 0 ? (
          <div className="ov-reels">
            {libraryReels.slice(0, 4).map((sess) => (
              <article key={sess.id} className="ov-reel">
                <button type="button" className="ov-reel-thumb" onClick={() => setPreviewModalUrl(sess.mediaUrl)} aria-label={`Play ${sess.title || sess.topic}`}>
                  <video src={`${sess.mediaUrl}#t=1`} preload="metadata" muted playsInline />
                  <span className="ov-reel-play"><Play size={16} fill="currentColor" /></span>
                </button>
                <div className="ov-reel-body">
                  <h3 title={sess.title || sess.topic}>{sess.title || sess.topic}</h3>
                  <span>{new Date(sess.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                </div>
                <div className="ov-reel-actions">
                  <a href={sess.mediaUrl} download={`${(sess.title || sess.topic).replace(/\s+/g, '_')}.mp4`} className="cr-icon-btn" title="Download MP4" aria-label="Download MP4">
                    <Download size={14} />
                  </a>
                  <button type="button" className="cr-icon-btn" onClick={() => openSimpleReel(sess.id)} title="Open" aria-label="Open reel">
                    <Edit3 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="ov-empty">
            <Film size={22} />
            <h3>No reels yet</h3>
            <p>Write a topic, check the script and voice, and your first reel renders here.</p>
            <button type="button" className="cr-btn cr-btn-primary" onClick={() => openSimpleReel(null)}>
              <PlusCircle size={14} /><span>Create your first reel</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
