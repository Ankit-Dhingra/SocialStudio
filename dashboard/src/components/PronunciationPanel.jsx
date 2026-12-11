// Stage 2 — words the voice may misread (FASTag, NPCI, PhonePe…). Decide once; the list is reused for every reel.
// Only the spoken text changes; captions keep the script's own spelling.
import React, { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, Volume2 } from 'lucide-react';
import { pipelineFetch } from '../lib/pipeline-api.js';

export function PronunciationPanel({ sessionId, toApiUrl, hasAudio, busy, onRevoice }) {
  const [words, setWords] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [changed, setChanged] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const response = await pipelineFetch(toApiUrl(`/api/pipeline/pronunciations/${encodeURIComponent(sessionId)}`), { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Could not check pronunciations.');
    setWords(data.words);
    setDrafts(Object.fromEntries(data.words.map(word => [word.word, word.say || word.suggestion || ''])));
  }, [sessionId, toApiUrl]);

  useEffect(() => { load().catch(err => setError(err.message)); }, [load]);

  async function save(updates) {
    setSaving(true);
    setError('');
    try {
      const response = await pipelineFetch(toApiUrl('/api/pipeline/pronunciations'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ updates }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not save.');
      const scenes = new Set(changed);
      for (const update of updates) words.find(word => word.word === update.word)?.scenes.forEach(scene => scenes.add(scene));
      setChanged([...scenes].sort((a, b) => a - b));
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!words?.length) return error ? <p style={{ color: '#f87171', fontSize: 12 }}>{error}</p> : null;
  const pending = words.filter(word => word.status === 'new');
  const input = { background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-primary)',
    padding: '6px 10px', fontSize: 13, width: 170, fontFamily: 'inherit' };

  return (
    <div className="panel-card" style={{ padding: 16, margin: '12px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 6 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>
          Pronunciation check {pending.length > 0 && <span style={{ color: '#fbbf24', fontWeight: 600 }}>· {pending.length} new word{pending.length > 1 ? 's' : ''} to decide</span>}
        </div>
        {hasAudio && changed.length > 0 && (
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || saving} onClick={() => { onRevoice(changed); setChanged([]); }} style={{ gap: 6 }}>
            {busy ? <RefreshCw size={12} className="animate-spin" /> : <Volume2 size={12} />}
            <span>Re-voice scene{changed.length > 1 ? 's' : ''} {changed.map(scene => scene + 1).join(', ')}</span>
          </button>
        )}
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 10px' }}>
        Words with capitals or digits can be spelled out letter by letter (F-A-S Tag). Type how they should sound (any script) or keep them as they are.
        Saved for every future reel. Captions still show the original word.
      </p>
      <div style={{ display: 'grid', gap: 6 }}>
        {words.map(word => (
          <div key={word.word} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13 }}>
            <span style={{ width: 120, fontFamily: 'var(--font-mono, monospace)', fontWeight: 700 }}>{word.word}</span>
            <span style={{ width: 120, fontSize: 11, color: 'var(--text-muted)' }}>×{word.count} · scene {word.scenes.map(scene => scene + 1).join(', ')}</span>
            <input style={input} value={drafts[word.word] ?? ''} placeholder="say as… (e.g. फास्टैग)"
              onChange={event => setDrafts(current => ({ ...current, [word.word]: event.target.value }))} />
            <button type="button" className="btn btn-secondary btn-sm" disabled={saving || !(drafts[word.word] || '').trim()}
              onClick={() => save([{ word: word.word, say: drafts[word.word] }])}><Check size={12} /><span>Use</span></button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={() => save([{ word: word.word, keep: true }])}>Keep as is</button>
            <span style={{ fontSize: 11, color: word.status === 'new' ? '#fbbf24' : 'var(--status-emerald-text)' }}>
              {word.status === 'new' ? 'not decided' : word.status === 'say' ? `says: ${word.say}` : 'kept'}
            </span>
          </div>
        ))}
      </div>
      {error && <p style={{ color: '#f87171', fontSize: 12, margin: '8px 0 0' }}>{error}</p>}
    </div>
  );
}
