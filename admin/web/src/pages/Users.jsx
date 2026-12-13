// Users: search and filter all accounts; a row opens that user's page.
import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { adminFetch, count, rupees, shortDate } from '../admin-api.js';
import { UserDetail } from './UserDetail.jsx';

const FILTERS = [['all', 'All'], ['paying', 'Paying'], ['blocked', 'Blocked']];
const DIR_TEXT = { desc: 'highest first', asc: 'lowest first' };

/** The usual sort icon (arrow up on the left, arrow down on the right); the arrow for the current direction lights up. */
function SortIcon({ dir }) {
  return (
    <svg className="ad-sort-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className={dir === 'asc' ? 'is-on' : ''}><path d="M7 20V4" /><path d="m3 8 4-4 4 4" /></g>
      <g className={dir === 'desc' ? 'is-on' : ''}><path d="M17 4v16" /><path d="m21 16-4 4-4-4" /></g>
    </svg>
  );
}

/** A column heading that sorts the list: first click highest first, second lowest first, third back to newest users. */
function SortHead({ id, label, sort, onSort }) {
  const dir = sort.by === id ? sort.dir : null;
  const next = dir === null ? 'desc' : dir === 'desc' ? 'asc' : null;
  return (
    <th className="num" aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
      <button type="button" className={`ad-sort ${dir ? 'is-active' : ''}`} onClick={() => onSort(next ? { by: id, dir: next } : { by: 'joined', dir: 'desc' })}
        title={dir ? `${label}: ${DIR_TEXT[dir]}. Click to ${next ? `show ${DIR_TEXT[next]}` : 'clear'}.` : `Sort by ${label.toLowerCase()}`}>
        <SortIcon dir={dir} />{label}
      </button>
    </th>
  );
}

export function Users({ go, rest }) {
  if (rest) return <UserDetail id={rest} go={go} />;
  return <UserList go={go} />;
}

function UserList({ go }) {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ by: 'joined', dir: 'desc' });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { const timer = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [q]);
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ q: query, filter, page: String(page), sort: sort.by, dir: sort.dir });
    adminFetch(`/users?${params}`).then(body => { if (live) { setData(body); setError(''); } }).catch(err => live && setError(err.message));
    return () => { live = false; };
  }, [query, filter, page, sort]);
  const sortBy = next => { setSort(next); setPage(1); };

  return (
    <>
      <header className="ad-head">
        <div><h1>Users</h1><p className="ad-muted">{data ? `${count(data.total)} ${filter === 'all' ? 'accounts' : filter === 'paying' ? 'paying accounts' : 'blocked accounts'}` : ' '}</p></div>
      </header>
      <div className="ad-toolbar">
        <label className="ad-search"><Search size={15} /><input value={q} onChange={event => setQ(event.target.value)} placeholder="Search name, email or mobile" /></label>
        <div className="ad-tabs">{FILTERS.map(([id, label]) => (
          <button key={id} className={filter === id ? 'is-active' : ''} onClick={() => { setFilter(id); setPage(1); }}>{label}</button>
        ))}</div>
      </div>
      {error && <div className="ad-alert">{error}</div>}
      <section className="ad-panel">
        {!data ? <p className="ad-muted">Loading…</p> : data.users.length === 0 ? <p className="ad-muted">No users found.</p> : (
          <table className="ad-table ad-table-click ad-users-table">
            <colgroup><col /><col className="ad-col-num" /><col className="ad-col-num" /><col className="ad-col-num" /><col className="ad-col-ig" /><col className="ad-col-date" /></colgroup>
            <thead><tr><th>User</th><th className="num">Credits</th><SortHead id="reels" label="Reels" sort={sort} onSort={sortBy} /><SortHead id="spent" label="Spent" sort={sort} onSort={sortBy} /><th className="ad-col-gap">Instagram</th><th>Joined</th></tr></thead>
            <tbody>{data.users.map(user => (
              <tr key={user.id} onClick={event => go('users', event, user.id)}>
                <td>
                  <a href={`/admin/users/${user.id}`} onClick={event => { event.stopPropagation(); go('users', event, user.id); }}><b>{user.name || '—'}</b></a>
                  {user.owner && <span className="ad-badge">You</span>}{user.blocked && <span className="ad-badge is-bad">Blocked</span>}
                  <small>{user.email}</small>
                </td>
                <td className="num">{count(user.credits)}</td>
                <td className="num">{count(user.reels)}</td>
                <td className="num">{rupees(user.spent || 0)}</td>
                <td className="ad-col-gap">{user.instagram
                  ? <a className="ad-badge is-good ad-ig-link" href={`https://www.instagram.com/${encodeURIComponent(user.instagram)}/`} target="_blank" rel="noopener noreferrer"
                    title="Open their Instagram profile" onClick={event => event.stopPropagation()}>@{user.instagram}</a>
                  : <span className="ad-badge ad-badge-muted">Not connected</span>}</td>
                <td>{shortDate(user.joinedAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
      {data && data.pages > 1 && (
        <div className="ad-pager">
          <button className="ad-btn ad-btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {data.page} of {data.pages}</span>
          <button className="ad-btn ad-btn-ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </>
  );
}
