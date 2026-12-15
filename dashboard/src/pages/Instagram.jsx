import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, Check, ExternalLink, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import { useDialog } from '../components/AppDialog.jsx';
import { captionCount, captionTooLong, igApi, InstagramIcon, showTime, statusLabels, takeInstagramLogin, timeZoneName, toLocalInput } from '../lib/instagram.jsx';
import '../styles/create-reel.css';
import '../styles/instagram.css';

// Account → Instagram: currently showing Launching Soon on the right-side panel.
export function InstagramPage() {
  return (
    <div className="cr">
      <header className="cr-header">
        <div>
          <nav className="cr-crumbs" aria-label="Breadcrumb"><span>Studio</span><span aria-hidden="true">/</span><span className="current">Instagram</span></nav>
          <h1>Instagram</h1>
        </div>
      </header>

      <section className="cr-card ig-soon-card">
        <div className="ig-connect">
          <span className="ig-badge"><InstagramIcon size={22} /></span>
          <div className="ig-stack">
            <div className="ig-soon-head">
              <span className="ig-soon-capsule"><i aria-hidden="true" />Launching Soon</span>
            </div>
            <h3>Direct Instagram publishing is launching soon</h3>
            <p className="ig-muted">
              One-click Instagram connection, publishing, and scheduling are currently being finalized.
              Until then, you can download any rendered reel from your Library and post it directly from the Instagram app.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

// Preserved full InstagramPage implementation for post-launch re-enablement.
export function InstagramPageFull({ onOpenReel }) {
  const { confirm, toast } = useDialog();
  const [setup, setSetup] = useState(null);
  const [posts, setPosts] = useState({ pending: [], recent: [] });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const [account, list] = await Promise.all([igApi('/account'), igApi('/posts')]);
      setSetup(account);
      setPosts(list);
    } catch (failure) { setError(failure.message); }
  }, []);

  useEffect(() => {
    const result = takeInstagramLogin();
    if (!result) { load(); return; }
    if (!result.code) {
      setError(result.error === 'user_denied' || result.error === 'access_denied' ? 'You cancelled the Instagram login. Nothing was connected.' : 'Instagram did not finish the login. Try connecting again.');
      load();
      return;
    }
    setBusy('connect');
    igApi('/complete', { method: 'POST', body: { code: result.code, state: result.state } })
      .then(data => toast(`Connected @${data.account.username}`))
      .catch(failure => setError(failure.message))
      .finally(() => { setBusy(''); load(); });
  }, [load, toast]);

  // Going out now (Publish now, or a scheduled time that has come) shows at the top of Recent; the rest is Scheduled.
  const goingOut = post => post.status === 'processing' || !post.scheduled || new Date(post.publishAt) <= new Date();
  const posting = posts.pending.filter(goingOut);
  const upcoming = posts.pending.filter(post => !goingOut(post));

  // Refresh while something is going out, and say when it has posted.
  useEffect(() => {
    if (!posting.length) return undefined;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [posting.length, load]);
  const [seen, setSeen] = useState(() => new Set());
  useEffect(() => {
    const fresh = posts.recent.filter(post => post.status === 'published' && !seen.has(post.id) && Date.now() - new Date(post.publishedAt).getTime() < 120_000);
    if (fresh.length) toast(`Posted on @${fresh[0].username}`);
    if (posts.recent.some(post => !seen.has(post.id))) setSeen(new Set(posts.recent.map(post => post.id)));
  }, [posts.recent]); // eslint-disable-line react-hooks/exhaustive-deps

  async function connect() {
    setBusy('connect');
    setError('');
    try { window.location.href = (await igApi('/connect', { method: 'POST' })).url; }
    catch (failure) { setError(failure.message); setBusy(''); }
  }

  async function disconnect() {
    const waiting = posts.pending.filter(post => post.status === 'scheduled').length;
    const ok = await confirm({
      title: `Disconnect @${setup.account.username}?`,
      message: `DYC Studio will stop posting to this account${waiting ? ` and cancel ${waiting} scheduled post${waiting === 1 ? '' : 's'}` : ''}. You can connect it again any time.`,
      confirmLabel: 'Disconnect', danger: true,
    });
    if (!ok) return;
    setBusy('disconnect');
    try { await igApi('/account', { method: 'DELETE' }); toast('Instagram disconnected'); }
    catch (failure) { toast(failure.message, { error: true }); }
    finally { setBusy(''); load(); }
  }

  async function cancelPost(post) {
    const ok = await confirm({ title: 'Cancel this scheduled post?', message: `"${post.reelTitle || 'This reel'}" will not be posted on ${showTime(post.publishAt)}.`, confirmLabel: 'Cancel post', cancelLabel: 'Keep it', danger: true });
    if (!ok) return;
    try { await igApi(`/posts/${post.id}`, { method: 'DELETE' }); toast('Scheduled post cancelled'); }
    catch (failure) { toast(failure.message, { error: true }); }
    load();
  }

  const account = setup?.account;
  const limits = setup?.limits;
  return (
    <div className="cr">
      <header className="cr-header">
        <div>
          <nav className="cr-crumbs" aria-label="Breadcrumb"><span>Studio</span><span aria-hidden="true">/</span><span className="current">Instagram</span></nav>
          <h1>Instagram</h1>
        </div>
      </header>

      {error && <div className="cr-note error"><AlertTriangle size={15} /><span>{error}</span><button type="button" className="ig-close" onClick={() => setError('')} aria-label="Dismiss"><X size={14} /></button></div>}

      <section className="cr-card">
        {!setup && <p className="ig-muted">{busy === 'connect' ? 'Connecting your Instagram account…' : 'Loading…'}</p>}
        {setup && !setup.configured && (
          <div className="ig-connect">
            <span className="ig-badge"><InstagramIcon size={22} /></span>
            <div><h3>Instagram publishing is coming soon</h3><p className="ig-muted">It isn't set up on this server yet. Until then, download your reels and post them from the Instagram app.</p></div>
          </div>
        )}
        {setup?.configured && !account && (
          <div className="ig-connect">
            <span className="ig-badge"><InstagramIcon size={22} /></span>
            <div className="ig-stack">
              <h3>Connect your Instagram account</h3>
              <p className="ig-muted">Log in with Instagram once. On Meta's login page, choose <strong>Continue with Instagram</strong>. No Facebook account or page is needed. After that you can publish or schedule any reel in a click, for free.</p>
              <ul className="ig-points">
                <li>Your account must be a <strong>Creator</strong> or <strong>Business</strong> account. In the Instagram app: Settings → Account type and tools → Switch to professional account. It's free.</li>
                <li>One Instagram account per DYC Studio account. The login stays connected and renews itself; disconnect any time.</li>
                <li>We only publish what you approve. We never read your messages or post on our own.</li>
              </ul>
              <div><button type="button" className="cr-btn cr-btn-primary" onClick={connect} disabled={busy === 'connect'}><InstagramIcon size={14} /><span>{busy === 'connect' ? 'Opening Instagram…' : 'Connect Instagram'}</span></button></div>
            </div>
          </div>
        )}
        {account && (
          <div className="ig-account">
            {account.pictureUrl ? <img src={account.pictureUrl} alt="" referrerPolicy="no-referrer" /> : <span className="ig-badge"><InstagramIcon size={22} /></span>}
            <div className="ig-account-text">
              <h3>@{account.username}</h3>
              <p className="ig-muted">{[account.name, { BUSINESS: 'Business account', MEDIA_CREATOR: 'Creator account', CREATOR: 'Creator account' }[account.accountType] ?? 'Professional account'].filter(Boolean).join(' · ')}</p>
              {account.status === 'expired'
                ? <p className="ig-error">The login has expired or was removed in Instagram. Connect again to keep publishing.</p>
                : <p className="ig-ok"><Check size={13} /> Connected · the login renews automatically</p>}
            </div>
            <div className="ig-account-actions">
              {account.status === 'expired' && <button type="button" className="cr-btn cr-btn-primary" onClick={connect} disabled={!!busy}><RefreshCw size={14} /><span>Connect again</span></button>}
              <button type="button" className="cr-btn cr-btn-quiet" onClick={disconnect} disabled={!!busy}>Disconnect</button>
            </div>
          </div>
        )}
      </section>

      {account && (
        <section className="cr-card">
          <div className="ig-section-head">
            <h3>Scheduled</h3>
            {limits && <span className="ig-muted">{upcoming.length} of {limits.pendingPerUser} · up to {limits.scheduleDaysAhead} days ahead · {timeZoneName}</span>}
          </div>
          {upcoming.length === 0 && <p className="ig-muted">Nothing scheduled. Open a finished reel and choose Publish → Schedule.</p>}
          <div className="ig-list">
            {upcoming.map(post => <ScheduledPost key={post.id} post={post} limits={limits} onChanged={load} onCancel={() => cancelPost(post)} onOpenReel={onOpenReel} />)}
          </div>
        </section>
      )}

      {(account || posts.recent.length > 0 || posting.length > 0) && (
        <section className="cr-card">
          <div className="ig-section-head"><h3>Recent</h3></div>
          {posts.recent.length === 0 && posting.length === 0 && <p className="ig-muted">Posts you publish appear here.</p>}
          <div className="ig-list">
            {posting.map(post => (
              <div key={post.id} className="ig-row">
                <div className="ig-row-main">
                  <strong>{post.reelTitle || 'Reel'}{post.version ? <small> · version {post.version}</small> : null}</strong>
                  <span className="ig-muted">{post.error ? `Trying again: ${post.error}` : 'Instagram is processing the video. This usually takes a minute or two.'}{post.username ? ` · @${post.username}` : ''}</span>
                </div>
                <span className="ig-status processing"><span className="ig-spinner" /> Posting…</span>
              </div>
            ))}
            {posts.recent.map(post => (
              <div key={post.id} className="ig-row">
                <div className="ig-row-main">
                  <strong>{post.reelTitle || 'Reel'}{post.version ? <small> · version {post.version}</small> : null}</strong>
                  <span className="ig-muted">{post.status === 'published' ? `Posted ${showTime(post.publishedAt)}` : `${statusLabels[post.status]} · was set for ${showTime(post.publishAt)}`}{post.username ? ` · @${post.username}` : ''}</span>
                  {post.status === 'failed' && post.error && <span className="ig-error">{post.error}</span>}
                </div>
                <span className={`ig-status ${post.status}`}>{statusLabels[post.status]}</span>
                {post.permalink && <a className="cr-btn cr-btn-quiet" href={post.permalink} target="_blank" rel="noreferrer"><ExternalLink size={14} /><span>View</span></a>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ScheduledPost({ post, limits, onChanged, onCancel, onOpenReel }) {
  const { toast } = useDialog();
  const [editing, setEditing] = useState(false);
  const [at, setAt] = useState(toLocalInput(post.publishAt));
  const [caption, setCaption] = useState(post.caption);
  const [saving, setSaving] = useState(false);
  const going = post.status === 'processing' || new Date(post.publishAt) <= new Date();
  const count = captionCount(caption);

  async function save() {
    setSaving(true);
    try {
      await igApi(`/posts/${post.id}`, { method: 'PATCH', body: { caption, publishAt: new Date(at).toISOString() } });
      toast('Scheduled post updated');
      setEditing(false);
      onChanged();
    } catch (failure) { toast(failure.message, { error: true }); }
    finally { setSaving(false); }
  }

  return (
    <div className="ig-row ig-row-pending">
      <div className="ig-row-main">
        <strong>{post.reelTitle || 'Reel'}{post.version ? <small> · version {post.version}</small> : null}</strong>
        <span className="ig-muted"><CalendarClock size={12} /> {going ? 'Posting now…' : showTime(post.publishAt)} · @{post.username}{post.shareToFeed ? '' : ' · Reels tab only'}</span>
        {!editing && post.caption && <span className="ig-caption-line">{post.caption.split('\n')[0]}</span>}
        {post.error && post.status === 'scheduled' && <span className="ig-muted">Trying again: {post.error}</span>}
        {editing && (
          <div className="ig-stack ig-edit">
            <label className="ig-field">
              <span>Date and time · {timeZoneName}</span>
              <input type="datetime-local" className="cr-input" value={at} min={toLocalInput(Date.now() + (limits?.minLeadMinutes ?? 5) * 60_000)}
                max={toLocalInput(Date.now() + (limits?.scheduleDaysAhead ?? 10) * 86_400_000)} onChange={event => setAt(event.target.value)} />
            </label>
            <label className="ig-field">
              <span>Caption</span>
              <textarea className="cr-input ig-caption" rows={7} value={caption} onChange={event => setCaption(event.target.value)} />
              <small className={captionTooLong(caption) ? 'ig-error' : 'ig-muted'}>{count.chars.toLocaleString('en-IN')} / 2,200 characters · {count.tags} / 30 hashtags</small>
            </label>
            <div className="ig-actions">
              <button type="button" className="cr-btn cr-btn-quiet" onClick={() => { setEditing(false); setAt(toLocalInput(post.publishAt)); setCaption(post.caption); }}>Cancel</button>
              <button type="button" className="cr-btn cr-btn-primary" onClick={save} disabled={saving || captionTooLong(caption)}><Check size={14} /><span>{saving ? 'Saving…' : 'Save changes'}</span></button>
            </div>
          </div>
        )}
      </div>
      {!editing && !going && (
        <div className="ig-row-actions">
          {onOpenReel && <button type="button" className="cr-btn cr-btn-quiet" onClick={() => onOpenReel(post.reelId)}>Open reel</button>}
          <button type="button" className="cr-btn cr-btn-quiet" onClick={() => setEditing(true)}><Pencil size={14} /><span>Edit</span></button>
          <button type="button" className="cr-btn cr-btn-quiet ig-danger" onClick={onCancel}><Trash2 size={14} /><span>Cancel</span></button>
        </div>
      )}
      {going && <span className="ig-status processing"><span className="ig-spinner" /> Posting…</span>}
    </div>
  );
}
