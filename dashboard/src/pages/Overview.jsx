import React, { useState } from 'react';
import { creditLevel } from '../lib/credit-level.js';
import { ArrowRight, Coins, Download, Edit3, FileText, Film, Play, PlusCircle, Sparkles } from 'lucide-react';

/** First visit (no reels, no drafts): how a reel is made, and example topics that open Create reel filled in. */
function FirstReelGuide({ credits, reelOptions, startWithTopic, openSimpleReel }) {
  const genres = (reelOptions?.genres ?? []).filter(genre => genre.examples?.length);
  const [genreId, setGenreId] = useState(null);
  const genre = genres.find(item => item.id === genreId) ?? genres[0];
  const free = Math.floor(Number(credits) || 0);
  return (
    <section className="ov-guide" aria-labelledby="ov-guide-title">
      <div className="ov-guide-head">
        <span className="ov-guide-icon"><Sparkles size={18} /></span>
        <div>
          <h2 id="ov-guide-title">Make your first reel</h2>
          <p>{free > 0 ? `You have ${free} free credit${free === 1 ? '' : 's'}: each one makes a full reel. ` : ''}It takes about 5 minutes.</p>
        </div>
      </div>
      <ol className="ov-guide-steps">
        <li><strong>1</strong><span><b>Pick a topic</b>The script is written for you.</span></li>
        <li><strong>2</strong><span><b>Check script and voice</b>Edit any line, play any scene.</span></li>
        <li><strong>3</strong><span><b>Render and post</b>Download the MP4 with its caption.</span></li>
      </ol>
      {genre && (
        <div className="ov-guide-topics">
          <div className="ov-guide-tabs" role="tablist" aria-label="Genre">
            {genres.map(item => (
              <button key={item.id} type="button" role="tab" aria-selected={item.id === genre.id} className={item.id === genre.id ? 'on' : ''}
                onClick={() => setGenreId(item.id)}>{item.label}</button>
            ))}
          </div>
          <div className="ov-guide-list" role="tabpanel">
            {genre.examples.map(example => (
              <button key={example} type="button" className="ov-guide-topic" onClick={() => startWithTopic(example, genre.id)}>
                <span>{example}</span><ArrowRight size={14} />
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="ov-guide-foot">
        <span>Or write your own topic.</span>
        <button type="button" className="cr-btn cr-btn-primary" onClick={() => openSimpleReel(null)}><PlusCircle size={14} /><span>Create reel</span></button>
      </div>
    </section>
  );
}

// Home after sign-in: Library, Drafts and Credits boxes and the latest rendered reels; a first-reel guide for new accounts.
export function OverviewPage({ account, credits, creditsText, draftsList, libraryReels, openSimpleReel, startWithTopic, reelOptions, setActiveNav, setPreviewModalUrl, openBuyCredits }) {
  const firstVisit = libraryReels.length === 0 && draftsList.length === 0;
  return (
    <div className="ov">
      <header className="ov-header">
        <div>
          <h1>{account?.firstName ? `${firstVisit ? 'Welcome' : 'Welcome back'}, ${account.firstName}` : 'Overview'}</h1>
          <p>Your reels, drafts and credits at a glance.</p>
        </div>
        {!firstVisit && (
          <button type="button" className="cr-btn cr-btn-primary" onClick={() => openSimpleReel(null)}>
            <PlusCircle size={15} />
            <span>Create reel</span>
          </button>
        )}
      </header>

      {firstVisit && startWithTopic && <FirstReelGuide credits={credits} reelOptions={reelOptions} startWithTopic={startWithTopic} openSimpleReel={openSimpleReel} />}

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

      {!firstVisit && <section className="ov-section">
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
      </section>}
    </div>
  );
}
