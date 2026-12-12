import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarClock, Check, ExternalLink, Send, X } from 'lucide-react';
import { captionCount, captionTooLong, igApi, InstagramIcon, showTime, timeZoneName, toLocalInput } from '../lib/instagram.jsx';
import { useDialog } from './AppDialog.jsx';
import '../styles/instagram.css';

const day = 86_400_000;

/**
 * Publish a finished reel to the connected Instagram account: now or at a time up to 10 days ahead, after a preview
 * with the caption (editable), the account and "also show in profile grid". Free.
 * reel: { id, title, caption, versions: [{ n, mediaUrl }] (newest last) }.
 */
export function PublishDialog({ reel, onClose, onOpenInstagram }) {
  const { toast } = useDialog();
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState('when');
  const [when, setWhen] = useState('now');
  const [at, setAt] = useState(() => toLocalInput(Date.now() + 60 * 60_000));
  const versions = reel.versions?.length ? reel.versions : [];
  const [versionN, setVersionN] = useState(versions.at(-1)?.n ?? null);
  const [caption, setCaption] = useState(reel.caption ?? '');
  const [shareToFeed, setShareToFeed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [post, setPost] = useState(null);

  useEffect(() => {
    igApi('/account').then(setSetup).catch(failure => setError(failure.message));
    const onKey = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // While it goes out, follow it until Instagram has it.
  useEffect(() => {
    if (!post || post.scheduled || !['scheduled', 'processing'].includes(post.status)) return undefined;
    const timer = setInterval(() => {
      igApi(`/posts/${post.id}`).then(data => setPost(data.post)).catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, [post]);

  const video = versions.find(version => version.n === versionN) ?? versions.at(-1);
  const limits = setup?.limits ?? { scheduleDaysAhead: 10, pendingPerUser: 10, minLeadMinutes: 5 };
  const bounds = useMemo(() => ({
    min: toLocalInput(Date.now() + limits.minLeadMinutes * 60_000), max: toLocalInput(Date.now() + limits.scheduleDaysAhead * day),
  }), [limits.minLeadMinutes, limits.scheduleDaysAhead, step]);
  const atDate = new Date(at);
  const timeProblem = when !== 'schedule' ? '' : Number.isNaN(atDate.getTime()) ? 'Pick a date and time.'
    : atDate.getTime() < Date.now() + limits.minLeadMinutes * 60_000 ? `Pick a time at least ${limits.minLeadMinutes} minutes from now.`
      : atDate.getTime() > Date.now() + limits.scheduleDaysAhead * day ? `You can schedule up to ${limits.scheduleDaysAhead} days ahead.` : '';
  const full = setup && setup.pending >= limits.pendingPerUser;
  const count = captionCount(caption);

  async function approve() {
    setBusy(true);
    setError('');
    try {
      const data = await igApi('/posts', { method: 'POST', body: {
        reelId: reel.id, version: versionN ?? undefined, caption, shareToFeed, when, publishAt: when === 'schedule' ? atDate.toISOString() : undefined,
      } });
      // Straight to the Instagram page, where it shows as posting (or scheduled): nothing left here to click twice.
      if (onOpenInstagram) {
        toast(when === 'now' ? `Posting to @${data.post.username}…` : `Scheduled for ${showTime(data.post.publishAt)}`);
        onClose();
        onOpenInstagram();
        return;
      }
      setPost(data.post);
      setStep('done');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  const account = setup?.account;
  let body;
  if (!setup && !error) body = <p className="ig-muted">Loading…</p>;
  else if (setup && !setup.configured) body = <p className="ig-muted">Instagram publishing isn't set up on this server yet. You can still download the reel and post it yourself.</p>;
  else if (setup && (!account || account.status === 'expired')) {
    body = (
      <div className="ig-stack">
        <p className="ig-muted">{account ? `Your Instagram login for @${account.username} has expired. Connect again to publish.` : 'Connect your Instagram account once, then publish any reel to it in a click.'}</p>
        <button type="button" className="cr-btn cr-btn-primary" onClick={() => { onClose(); onOpenInstagram?.(); }}><InstagramIcon size={14} /><span>{account ? 'Connect again' : 'Connect Instagram'}</span></button>
      </div>
    );
  } else if (step === 'when' && setup) {
    body = (
      <div className="ig-stack">
        <div className="ig-choice">
          <button type="button" className={`ig-option${when === 'now' ? ' on' : ''}`} onClick={() => setWhen('now')}>
            <Send size={16} /><strong>Publish now</strong><span>Goes out in a minute or two.</span>
          </button>
          <button type="button" className={`ig-option${when === 'schedule' ? ' on' : ''}`} onClick={() => setWhen('schedule')} disabled={full}>
            <CalendarClock size={16} /><strong>Schedule</strong><span>Up to {limits.scheduleDaysAhead} days ahead.</span>
          </button>
        </div>
        {when === 'schedule' && (
          <label className="ig-field">
            <span>Date and time · {timeZoneName}</span>
            <input type="datetime-local" className="cr-input" value={at} min={bounds.min} max={bounds.max} onChange={event => setAt(event.target.value)} />
            {timeProblem && <small className="ig-error">{timeProblem}</small>}
          </label>
        )}
        {full && <p className="ig-error">You already have {setup.pending} reels waiting to post (at most {limits.pendingPerUser}). Cancel one on the Instagram page, or wait for one to go out.</p>}
        <div className="ig-actions">
          <button type="button" className="cr-btn cr-btn-quiet" onClick={onClose}>Cancel</button>
          <button type="button" className="cr-btn cr-btn-primary" disabled={Boolean(timeProblem) || full} onClick={() => setStep('preview')}><span>Preview post</span></button>
        </div>
      </div>
    );
  } else if (step === 'preview' && setup) {
    body = (
      <div className="ig-preview">
        <div className="ig-phone">
          <div className="ig-phone-head">
            {account.pictureUrl ? <img src={account.pictureUrl} alt="" referrerPolicy="no-referrer" /> : <span className="ig-avatar"><InstagramIcon size={13} /></span>}
            <strong>{account.username}</strong>
          </div>
          {video ? <video key={video.mediaUrl} src={video.mediaUrl} controls playsInline preload="metadata" /> : <div className="ig-novideo">No video</div>}
        </div>
        <div className="ig-stack">
          <p className="ig-when">{when === 'now' ? <><Send size={14} /> Publishes now to @{account.username}</> : <><CalendarClock size={14} /> {showTime(atDate)} on @{account.username}</>}</p>
          {versions.length > 1 && (
            <label className="ig-field">
              <span>Version</span>
              <select className="cr-input" value={versionN ?? ''} onChange={event => setVersionN(Number(event.target.value))}>
                {[...versions].reverse().map(version => <option key={version.n} value={version.n}>Version {version.n}{version.n === versions.at(-1).n ? ' (newest)' : ''}</option>)}
              </select>
            </label>
          )}
          <label className="ig-field">
            <span>Caption</span>
            <textarea className="cr-input ig-caption" rows={9} value={caption} onChange={event => setCaption(event.target.value)} placeholder="Write a caption (optional)" />
            <small className={captionTooLong(caption) ? 'ig-error' : 'ig-muted'}>{count.chars.toLocaleString('en-IN')} / 2,200 characters · {count.tags} / 30 hashtags</small>
          </label>
          <label className="ig-switch">
            <input type="checkbox" checked={shareToFeed} onChange={event => setShareToFeed(event.target.checked)} />
            <span><strong>Also show in profile grid</strong><small>Off: the reel appears only in the Reels tab.</small></span>
          </label>
          {error && <p className="ig-error">{error}</p>}
          <div className="ig-actions">
            <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setStep('when')}><ArrowLeft size={14} /><span>Back</span></button>
            <button type="button" className="cr-btn cr-btn-primary" disabled={busy || captionTooLong(caption) || !video} onClick={approve}>
              <Check size={14} /><span>{busy ? 'Sending…' : when === 'now' ? 'Approve and publish' : 'Approve and schedule'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  } else if (step === 'done' && post) {
    const live = post.status === 'scheduled' && !post.scheduled || post.status === 'processing';
    body = (
      <div className="ig-stack ig-done">
        {post.status === 'published' && <>
          <p className="ig-success"><Check size={18} /> Posted on @{post.username}</p>
          {post.permalink && <a className="cr-btn cr-btn-primary" href={post.permalink} target="_blank" rel="noreferrer"><ExternalLink size={14} /><span>View on Instagram</span></a>}
        </>}
        {post.status === 'scheduled' && post.scheduled && <>
          <p className="ig-success"><CalendarClock size={18} /> Scheduled for {showTime(post.publishAt)}</p>
          <p className="ig-muted">You can change the time or caption, or cancel it, on the Instagram page until it goes out.</p>
        </>}
        {live && <>
          <p className="ig-progress"><span className="ig-spinner" /> Posting to @{post.username}…</p>
          <p className="ig-muted">Instagram is processing the video. This usually takes a minute or two; you can close this window and it will still post.</p>
        </>}
        {post.status === 'failed' && <p className="ig-error">{post.error || 'Publishing failed.'}</p>}
        <div className="ig-actions">
          <button type="button" className="cr-btn cr-btn-quiet" onClick={() => { onClose(); onOpenInstagram?.(); }}>Open Instagram page</button>
          <button type="button" className="cr-btn cr-btn-secondary" onClick={onClose}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && step !== 'preview') onClose(); }}>
      <div className={`ig-dialog${step === 'preview' ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label="Publish to Instagram">
        <div className="ig-dialog-head">
          <h3><InstagramIcon size={16} /> {step === 'preview' ? 'Preview your post' : step === 'done' ? 'Publish to Instagram' : 'Publish to Instagram'}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        {reel.title && step !== 'done' && <p className="ig-muted ig-reel-name">{reel.title}</p>}
        {error && step !== 'preview' && <p className="ig-error">{error}</p>}
        {body}
      </div>
    </div>
  );
}
