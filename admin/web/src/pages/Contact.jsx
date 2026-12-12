// Contact us: the messages list on the left, the open message on the right with "Reply by email" and "Mark answered".
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Mail, RotateCcw, Search, UserRound } from 'lucide-react';
import { adminFetch, count, shortDate } from '../admin-api.js';

const STATUSES = [['new', 'New'], ['answered', 'Answered'], ['all', 'All']];

/** A mailto link with the subject filled in and their message quoted below the reply. */
export function replyLink(message) {
  const quoted = message.message.slice(0, 1500).split('\n').map(line => `> ${line}`).join('\n');
  const subject = `Re: ${message.topic} — SocialStudio`;
  const body = `Hi ${message.name.split(' ')[0]},\n\n\n\nThanks,\nSocialStudio support\n\n---\nOn ${shortDate(message.createdAt)} you wrote:\n${quoted}`;
  return `mailto:${encodeURIComponent(message.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function Contact({ go }) {
  const [status, setStatus] = useState('new');
  const [topic, setTopic] = useState('all');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => { const timer = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(timer); }, [q]);
  useEffect(() => { setPage(1); }, [status, topic, query]);
  const load = useCallback(() => {
    const params = new URLSearchParams({ status, topic, q: query, page: String(page) });
    return adminFetch(`/contact?${params}`).then(body => { setData(body); setError(''); }).catch(err => setError(err.message));
  }, [status, topic, query, page]);
  useEffect(() => { load(); }, [load]);

  const open = data?.messages.find(message => message.id === openId) ?? null;
  useEffect(() => { setCopied(false); }, [openId]);
  const mark = async next => {
    setBusy(true);
    try { await adminFetch(`/contact/${open.id}/status`, { method: 'POST', body: JSON.stringify({ status: next }) }); await load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const copy = async () => { await navigator.clipboard.writeText(open.email); setCopied(true); };

  return (
    <>
      <header className="ad-head">
        <div><h1>Contact us</h1><p className="ad-muted">{data ? `${count(data.counts.new)} new · ${count(data.counts.answered)} answered` : ' '}</p></div>
      </header>
      <div className="ad-toolbar">
        <div className="ad-tabs">{STATUSES.map(([id, label]) => (
          <button key={id} className={status === id ? 'is-active' : ''} onClick={() => setStatus(id)}>{label}{id === 'new' && data?.counts.new ? ` (${data.counts.new})` : ''}</button>
        ))}</div>
        <select className="ad-select" value={topic} onChange={event => setTopic(event.target.value)} aria-label="Topic">
          <option value="all">All topics</option>
          {data?.topics.map(item => <option key={item}>{item}</option>)}
        </select>
        <label className="ad-search"><Search size={15} /><input value={q} onChange={event => setQ(event.target.value)} placeholder="Search name, email or message" /></label>
      </div>
      {error && <div className="ad-alert">{error}</div>}

      <div className="ad-inbox">
        <section className="ad-panel ad-inbox-list">
          {!data ? <p className="ad-muted">Loading…</p> : data.messages.length === 0
            ? <p className="ad-muted">{status === 'new' ? 'No new messages. All caught up.' : 'No messages match.'}</p>
            : data.messages.map(message => (
              <button key={message.id} className={`ad-msg ${message.id === openId ? 'is-open' : ''} ${message.status === 'new' ? 'is-new' : ''}`} onClick={() => setOpenId(message.id)}>
                <span className="ad-msg-top"><b>{message.name}</b><time>{shortDate(message.createdAt)}</time></span>
                <span className="ad-msg-topic">{message.topic}</span>
                <span className="ad-msg-text">{message.message}</span>
              </button>
            ))}
          {data && data.pages > 1 && (
            <div className="ad-pager">
              <button className="ad-btn ad-btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span>{data.page} / {data.pages}</span>
              <button className="ad-btn ad-btn-ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </section>

        <section className="ad-panel ad-inbox-read">
          {!open ? <p className="ad-muted">Choose a message to read it.</p> : (
            <>
              <div className="ad-read-head">
                <div>
                  <h2 className="ad-read-name">{open.name}</h2>
                  <p className="ad-muted ad-tight">{open.email} · {shortDate(open.createdAt)}</p>
                </div>
                <span className={`ad-badge ${open.status === 'new' ? 'is-good' : ''}`}>{open.status === 'new' ? 'New' : `Answered ${shortDate(open.answeredAt)}`}</span>
              </div>
              <p className="ad-read-topic">{open.topic}</p>
              {open.topic === 'Delete my data' && <div className="ad-note">A data deletion request. {open.userId ? 'Open their user page to check the account, then reply when it’s done.' : 'No SocialStudio account uses this email.'}</div>}
              <div className="ad-read-body">{open.message}</div>
              <div className="ad-actions">
                <a className="ad-btn" href={replyLink(open)}><Mail size={14} /> Reply by email</a>
                {open.status === 'new'
                  ? <button className="ad-btn ad-btn-ghost" onClick={() => mark('answered')} disabled={busy}><Check size={14} /> Mark answered</button>
                  : <button className="ad-btn ad-btn-ghost" onClick={() => mark('new')} disabled={busy}><RotateCcw size={14} /> Mark as new</button>}
                {open.userId && <a className="ad-btn ad-btn-ghost" href={`/admin/users/${open.userId}`} onClick={event => go('users', event, open.userId)}><UserRound size={14} /> Open user</a>}
                <button className="ad-btn ad-btn-ghost" onClick={copy}><Copy size={14} /> {copied ? 'Copied' : 'Copy email'}</button>
              </div>
              <p className="ad-muted ad-hint">“Reply by email” opens your mail app with the subject and their message filled in. Mark it answered once you've sent it.</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
