// Users: search and filter all accounts; a row opens that user's page.
import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { adminFetch, count, rupees, shortDate } from '../admin-api.js';
import { UserDetail } from './UserDetail.jsx';

const FILTERS = [['all', 'All'], ['paying', 'Paying'], ['blocked', 'Blocked']];

export function Users({ go, rest }) {
  if (rest) return <UserDetail id={rest} go={go} />;
  return <UserList go={go} />;
}

function UserList({ go }) {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { const timer = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [q]);
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ q: query, filter, page: String(page) });
    adminFetch(`/users?${params}`).then(body => { if (live) { setData(body); setError(''); } }).catch(err => live && setError(err.message));
    return () => { live = false; };
  }, [query, filter, page]);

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
          <table className="ad-table ad-table-click">
            <thead><tr><th>User</th><th className="num">Credits</th><th className="num">Reels</th><th className="num">Spent</th><th>Instagram</th><th>Joined</th></tr></thead>
            <tbody>{data.users.map(user => (
              <tr key={user.id} onClick={event => go('users', event, user.id)}>
                <td>
                  <a href={`/admin/users/${user.id}`} onClick={event => { event.stopPropagation(); go('users', event, user.id); }}><b>{user.name || '—'}</b></a>
                  {user.owner && <span className="ad-badge">You</span>}{user.blocked && <span className="ad-badge is-bad">Blocked</span>}
                  <small>{user.email}</small>
                </td>
                <td className="num">{count(user.credits)}</td>
                <td className="num">{count(user.reels)}</td>
                <td className="num">{user.spent ? rupees(user.spent) : '—'}</td>
                <td>{user.instagram ? `@${user.instagram}` : <span className="ad-faint">—</span>}</td>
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
