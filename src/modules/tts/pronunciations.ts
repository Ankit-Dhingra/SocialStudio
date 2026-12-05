// User-controlled pronunciation list: words the voice gets wrong, decided once and reused for every reel.
// Stored as data (media/pronunciations.json), never hard-coded. Only the SPOKEN text changes; captions keep the original word.
import fs from 'node:fs';
import path from 'node:path';

export type Pronunciation = { word: string; say?: string; keep?: boolean; updatedAt: number };
const file = () => path.resolve(process.env.PRONUNCIATIONS_FILE || 'media/pronunciations.json');

export function loadPronunciations(): Pronunciation[] {
  try {
    const data = JSON.parse(fs.readFileSync(file(), 'utf8'));
    return Array.isArray(data?.entries) ? data.entries.filter((entry: Pronunciation) => typeof entry?.word === 'string') : [];
  } catch {
    return [];
  }
}

export function savePronunciations(entries: Pronunciation[]) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  const temporary = `${file()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify({ entries: entries.sort((a, b) => a.word.localeCompare(b.word)) }, null, 2));
  fs.renameSync(temporary, file());
}

/** Add or update decisions. `say` = how to pronounce (any script); `keep` = the voice already says it right. */
export function upsertPronunciations(updates: Array<{ word: string; say?: string; keep?: boolean }>) {
  const entries = loadPronunciations();
  for (const update of updates) {
    const word = update.word.trim();
    if (!word || word.length > 40) continue;
    const say = update.say?.trim().slice(0, 80) || undefined;
    const index = entries.findIndex(entry => entry.word.toLowerCase() === word.toLowerCase());
    const next = { word, say: update.keep ? undefined : say, keep: update.keep || !say ? true : undefined, updatedAt: Date.now() };
    if (index >= 0) entries[index] = next; else entries.push(next);
  }
  savePronunciations(entries);
  return entries;
}

export function removePronunciation(word: string) {
  savePronunciations(loadPronunciations().filter(entry => entry.word.toLowerCase() !== word.toLowerCase()));
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Replace listed words in the text sent to the voice provider (whole words, any case). */
export function applyPronunciations(text: string, entries = loadPronunciations()) {
  let result = text;
  for (const entry of entries) {
    if (!entry.say) continue;
    result = result.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(entry.word)}(?![\\p{L}\\p{N}])`, 'giu'), entry.say);
  }
  return result;
}

/**
 * Words a Hindi TTS voice is likely to misread: two or more capitals (FASTag, NPCI, PhonePe), letters mixed with digits (H3, 5G).
 * Returns each once, with the scenes it appears in and any saved decision.
 */
export function riskyWords(narrations: string[], entries = loadPronunciations()) {
  const found = new Map<string, { word: string; scenes: number[]; count: number }>();
  narrations.forEach((narration, scene) => {
    for (const raw of narration.split(/\s+/)) {
      const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/['’]s$/, '');
      if (!/^[A-Za-z0-9+.-]+$/.test(word) || word.length < 2) continue;
      const capitals = (word.match(/[A-Z]/g) ?? []).length;
      if (capitals < 2 && !(/[A-Za-z]/.test(word) && /\d/.test(word))) continue;
      const key = word.toLowerCase();
      const item = found.get(key) ?? { word, scenes: [], count: 0 };
      item.count += 1;
      if (!item.scenes.includes(scene)) item.scenes.push(scene);
      found.set(key, item);
    }
  });
  return [...found.values()].map(item => {
    const saved = entries.find(entry => entry.word.toLowerCase() === item.word.toLowerCase());
    return { ...item, status: saved ? (saved.say ? 'say' : 'keep') : 'new', say: saved?.say ?? '' };
  }).sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || b.count - a.count);
}

/** Best-effort Devanagari suggestion from Sarvam's transliteration API (empty if unavailable). */
export async function suggestPronunciation(word: string): Promise<string> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return '';
  try {
    const response = await fetch('https://api.sarvam.ai/transliterate', {
      method: 'POST', headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: word, source_language_code: 'en-IN', target_language_code: 'hi-IN' }), signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return '';
    const data = await response.json() as { transliterated_text?: string };
    return data.transliterated_text?.trim() ?? '';
  } catch {
    return '';
  }
}
