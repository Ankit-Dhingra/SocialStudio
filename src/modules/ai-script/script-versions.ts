// Every spoken block of a script exists twice: Devanagari for the voice (Sarvam reads it best) and Roman Hinglish for
// everything people read (script view, screen text, captions). The two must have the same words in the same order, so a
// caption word can be shown at the moment its Devanagari twin is spoken. Both come from the script call itself; a block
// whose two versions don't line up gets one small fix-up call, and anything still off falls back to the old converter.

export const spokenKeys = ['hook', 'problem', 'solution', 'tech_explained', 'conclusion', 'cta'] as const;
export type SpokenKey = typeof spokenKeys[number];
export type RomanScript = Partial<Record<SpokenKey, string>>;

/** One space between words, and punctuation stuck to the word before it ("है ।" → "है।"), so both versions split the same way. */
export const tidyLine = (text: string) => text.replace(/\s+([।॥,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
export const lineWords = (text: string) => tidyLine(text).split(' ').filter(Boolean);
const hasDevanagari = (text: string) => /\p{Script=Devanagari}/u.test(text);

type Ask = (prompt: string, system: string) => Promise<string>;
type Task = { key: SpokenKey; to: 'roman' | 'devanagari'; text: string; words: number };

const system = `You rewrite Hinglish narration between Devanagari and Roman letters, word for word.
Rules:
- Same words in the same order: exactly the number of space-separated words asked for. Never add, drop, merge or split words.
- English words (UPI, server, bank, second), numbers and amounts (₹50, 2, 10%) stay exactly as written in both versions.
- Punctuation stays attached to its word.
- Roman spelling is everyday Hinglish as people type it: hai, kyun, kaise, paisa, nahi, matlab. Not phonetic spellings.
- Devanagari is natural Hindi script for a Hindi voice, keeping the English words above in English letters.
Return only a JSON object mapping each key to its rewritten text.`;

function parseObject(text: string): Record<string, unknown> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return {};
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return {}; }
}

/**
 * Makes script.roman line up with the spoken blocks, in place. Generated scripts already carry both versions; a pasted
 * script has one, and the other is written by one small call. Blocks that still don't line up keep no Roman version
 * (the screen then uses the converter for them, as for reels made before this). Never throws: a failed call only means
 * fewer Roman blocks.
 */
export async function completeScriptVersions(script: Record<string, any>, ask?: Ask, options: { english?: boolean } = {}): Promise<void> {
  // English reels: the voice reads the same English that viewers see, so there is nothing to line up.
  if (options.english) {
    for (const key of spokenKeys) if (typeof script[key] === 'string') script[key] = tidyLine(script[key]);
    delete script.roman;
    return;
  }
  const roman: RomanScript = {};
  const given = script.roman && typeof script.roman === 'object' ? script.roman as Record<string, unknown> : {};
  const tasks: Task[] = [];
  for (const key of spokenKeys) {
    if (typeof script[key] !== 'string' || !script[key].trim()) continue;
    const spoken = tidyLine(script[key]);
    const typed = typeof given[key] === 'string' ? tidyLine(given[key] as string) : '';
    if (!hasDevanagari(spoken)) {
      // Pasted in Roman letters: what was pasted is what people read; the voice gets a Devanagari twin.
      roman[key] = spoken;
      tasks.push({ key, to: 'devanagari', text: spoken, words: lineWords(spoken).length });
      continue;
    }
    script[key] = spoken;
    if (typed && !hasDevanagari(typed) && lineWords(typed).length === lineWords(spoken).length) roman[key] = typed;
    else tasks.push({ key, to: 'roman', text: spoken, words: lineWords(spoken).length });
  }
  if (tasks.length && ask) {
    const prompt = `Rewrite each block. Return {${tasks.map(task => `"${task.key}": "<${task.to}, exactly ${task.words} words>"`).join(', ')}}.\n\n`
      + tasks.map(task => `${task.key} → ${task.to === 'roman' ? 'Roman Hinglish' : 'Devanagari'}, exactly ${task.words} words:\n${task.text}`).join('\n\n');
    try {
      const answer = parseObject(await ask(prompt, system));
      for (const task of tasks) {
        const value = typeof answer[task.key] === 'string' ? tidyLine(answer[task.key] as string) : '';
        if (!value || lineWords(value).length !== task.words) continue;
        if (task.to === 'roman' && !hasDevanagari(value)) roman[task.key] = value;
        if (task.to === 'devanagari' && hasDevanagari(value)) script[task.key] = value;
      }
    } catch (error) {
      console.warn(`[Script] Could not line up the Roman and Devanagari versions: ${(error as Error).message}`);
    }
  }
  // A block pasted in Roman whose Devanagari twin failed keeps its Roman text for the voice too (as before), so both match.
  for (const key of spokenKeys) {
    if (!roman[key] || typeof script[key] !== 'string') continue;
    if (roman[key] === script[key] || lineWords(script[key]).length !== lineWords(roman[key]!).length) delete roman[key];
  }
  if (Object.keys(roman).length) script.roman = roman; else delete script.roman;
}

/** The caption for each cut of a block, taken word for word from the block's Roman version; undefined when they don't line up. */
export function romanCuts(cuts: string[], romanBlock: string | undefined): Array<string | undefined> {
  if (!romanBlock) return cuts.map(() => undefined);
  const words = lineWords(romanBlock);
  const counts = cuts.map(cut => lineWords(cut).length);
  if (counts.reduce((a, b) => a + b, 0) !== words.length) return cuts.map(() => undefined);
  let at = 0;
  return counts.map(count => { const part = words.slice(at, at + count).join(' '); at += count; return part; });
}
