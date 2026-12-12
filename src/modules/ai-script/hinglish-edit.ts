import { toHinglish } from '../video/hinglish-text.js';

// Scripts are written in Devanagari Hinglish (the voice reads it best), but people read and edit Roman Hinglish more easily.
// The screen shows toHinglish(devanagari); an edited line is turned back into Devanagari here with Sarvam's transliteration,
// keeping the English words of the original line (UPI, server, Redis) in English letters so captions stay correct.

const latinWord = /[A-Za-z][A-Za-z0-9.+#'-]*/g;
const bare = (token: string) => token.replace(/^[^\p{L}\p{N}₹]+|[^\p{L}\p{N}]+$/gu, '');

/** True when a token should stay as typed: English words from the original line, acronyms, numbers and amounts. */
function keepAsTyped(token: string, englishWords: Set<string>) {
  const word = bare(token);
  if (!word) return true;
  if (/[\p{N}₹]/u.test(word)) return true;
  if (/^[A-Z][A-Z0-9]+s?$/.test(word)) return true;
  if (/[^\x00-\x7F]/.test(word)) return true;
  return englishWords.has(word.toLowerCase());
}

async function sarvamTransliterate(input: string): Promise<string> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error('Editing in Hinglish needs the voice service key (SARVAM_API_KEY).');
  const response = await fetch('https://api.sarvam.ai/transliterate', {
    method: 'POST',
    headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input, source_language_code: 'en-IN', target_language_code: 'hi-IN' }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.transliterated_text !== 'string') {
    throw new Error(`Could not convert the edited line (${data?.error?.message || `HTTP ${response.status}`}).`);
  }
  return data.transliterated_text;
}

/**
 * The Devanagari text to save for an edited Roman Hinglish line.
 * Unchanged text returns the original without any call; otherwise one transliteration call per line.
 */
export async function hinglishToDevanagari(edited: string, original: string, shown = toHinglish(original)): Promise<string> {
  const text = edited.replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('The line is empty.');
  // Unchanged: the text matches what the screen showed (the script's Roman version, or the converter's).
  const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
  if (same(text, shown) || same(text, toHinglish(original))) return original;
  // Already Devanagari (an admin pasted it): keep as is.
  if (/[ऀ-ॿ]/.test(text) && !/[A-Za-z]{3,}\s+[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(text)) return text;

  const englishWords = new Set((original.match(latinWord) ?? []).map(word => word.toLowerCase()));
  const tokens = text.split(' ');
  const keep = tokens.map(token => keepAsTyped(token, englishWords));
  if (keep.every(Boolean)) return text;

  const converted = (await sarvamTransliterate(text)).split(/\s+/).filter(Boolean);
  if (converted.length === tokens.length) {
    return tokens.map((token, index) => keep[index] ? token : converted[index]).join(' ');
  }
  // The service merged or split words: convert each run of Hinglish words on its own instead.
  const out: string[] = [];
  for (let index = 0; index < tokens.length;) {
    if (keep[index]) { out.push(tokens[index++]); continue; }
    const start = index;
    while (index < tokens.length && !keep[index]) index++;
    out.push(await sarvamTransliterate(tokens.slice(start, index).join(' ')));
  }
  return out.join(' ');
}

export { toHinglish };
