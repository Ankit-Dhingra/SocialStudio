import React, { useCallback, useEffect, useState } from 'react';
import { pipelineFetch } from '../../lib/pipeline-api.js';
import { formatCredits, shortDate, signedCredits } from './format.js';

const REASONS = {
  trial: 'Free credits', purchase: 'Credit pack', reel: 'New reel', plan: 'Scenes planned again',
  image: 'Picture redrawn', render: 'Reel rendered again', refund: 'Refund', admin: 'Credits from SocialStudio',
};

/** What a ledger line was for: the reason, and the reel's title when the line belongs to a reel. */
function describe(line, onOpenReel) {
  const label = line.reason === 'refund' ? `Refund${line.note ? ` · ${line.note}` : ''}`
    : line.reason === 'purchase' ? `Credit pack · ${line.note || ''}`.replace(/ · $/, '')
    : (line.reel ? REASONS[line.reason] : line.note || REASONS[line.reason]) || line.reason;
  if (!line.reel) return label;
  return (
    <>
      {label} ·{' '}
      {line.reel.deleted
        ? <span className="cr-muted" title="This reel was deleted">{line.reel.title}</span>
        : <button type="button" className="cl-link" onClick={() => onOpenReel(line.reelId)}>{line.reel.title}</button>}
    </>
  );
}

// Credits → Credit history: every change to the balance, newest first, 50 at a time.
export function HistoryTab({ credits, onOpenReel }) {
  const [lines, setLines] = useState(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (before) => {
    setLoading(true);
    setError('');
    try {
      const response = await pipelineFetch(`/api/account/credits${before ? `?before=${encodeURIComponent(before)}` : ''}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load your credit history.');
      setLines(current => (before ? [...(current || []), ...data.history] : data.history));
      setMore(!!data.more);
    } catch (failure) {
      setError(failure.message);
      setLines(current => current || []);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load, credits]);

  if (lines === null) return <p className="cr-muted">Loading your credit history…</p>;
  return (
    <section className="cr-card">
      <p className="cr-muted cl-intro">1 credit makes a reel. Your first redraw of a reel's pictures is free; after that, drawing the pictures again, planning the scenes again or rendering again uses 0.25. If something fails on our side, the credit comes back.</p>
      {error && <p className="cr-error-text">{error}</p>}
      {lines.length === 0 ? <p className="cr-muted">No credit changes yet.</p> : (
        <table className="pf-ledger">
          <thead><tr><th>Date</th><th>What</th><th className="num">Change</th><th className="num">Balance</th></tr></thead>
          <tbody>
            {lines.map(line => (
              <tr key={line.id}>
                <td className="cl-date">{shortDate(line.createdAt)}</td>
                <td>{describe(line, onOpenReel)}</td>
                <td className={`num ${line.change > 0 ? 'plus' : ''}`}>{signedCredits(line.change)}</td>
                <td className="num">{formatCredits(line.balanceAfter)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more && (
        <button type="button" className="cr-btn cr-btn-quiet cl-more" onClick={() => load(lines[lines.length - 1]?.id)} disabled={loading}>
          {loading ? 'Loading…' : 'Load more'}
        </button>
      )}
    </section>
  );
}
