const terms: Array<[RegExp, string, string]> = [
  [/\bO\s*\(\s*1\s*\)/gi, 'big oh one', 'बिग ओ वन'],
  [/\bRedis\b/gi, 'Rediss', 'रेडिस'],
  [/\bKafka\b/gi, 'Kahfka', 'काफ्का'],
  [/\bSQL\b/gi, 'ess cue ell', 'एस क्यू एल'],
  [/\bTTL\b/gi, 'tee tee ell', 'टी टी एल'],
  [/\bH3\b/gi, 'aitch three', 'एच थ्री'],
  [/\bSET[-\s]*NX\b/gi, 'set en ex', 'सेट एन एक्स'],
  [/\bsame\b/gi, 'same', 'सेम'],
  [/\bZomato\b/gi, 'Zomato', 'जोमैटो'],
  [/\bGPS\b/gi, 'G P S', 'जीपीएस'],
  [/\bAPI\b/gi, 'A P I', 'एपीआई'],
  [/\bAPIs\b/gi, 'A P Is', 'एपीआईज़'],
  [/\bSpatial\b/gi, 'Spatial', 'स्पेशियल'],
  [/\bIndexing\b/gi, 'Indexing', 'इंडेक्सिंग'],
  [/\bPricing Engine\b/gi, 'Pricing Engine', 'प्राइसिंग इंजन'],
  [/\bBehind The Tech\b/gi, 'Behind The Tech', 'बिहाइंड द टेक'],
  [/\bheartbeat\b/gi, 'heartbeat', 'हार्टबीट'],
  [/\btimestamp\b/gi, 'timestamp', 'टाइमस्टैम्प'],
  [/\btimestamps\b/gi, 'timestamps', 'टाइमस्टैम्प्स'],
  [/\boffline\b/gi, 'offline', 'ऑफलाइन'],
  [/\bonline\b/gi, 'online', 'ऑनलाइन'],
  [/\bcache\b/gi, 'cache', 'कैश'],
  [/\bdatabase\b/gi, 'database', 'डेटाबेस'],
  [/\bdatabases\b/gi, 'databases', 'डेटाबेसेज़'],
  [/\bserver\b/gi, 'server', 'सर्वर'],
  [/\bservers\b/gi, 'servers', 'सर्वर्स'],
  [/\bstatus\b/gi, 'status', 'स्टेटस'],
  [/\border\b/gi, 'order', 'ऑर्डर'],
  [/\borders\b/gi, 'orders', 'ऑर्डर्स'],
  [/\brider\b/gi, 'rider', 'राइडर'],
  [/\briders\b/gi, 'riders', 'राइडर्स'],
  [/\bexpensive\b/gi, 'expensive', 'एक्सपेंसिव'],
  [/\blatency\b/gi, 'latency', 'लेटेंसी'],
  [/\bthroughput\b/gi, 'throughput', 'थ्रूपुट'],
];

const amountUnits: Record<string, string> = {
  k: 'हज़ार', thousand: 'हज़ार', lakh: 'लाख', lakhs: 'लाख', lac: 'लाख', l: 'लाख',
  crore: 'करोड़', crores: 'करोड़', cr: 'करोड़', million: 'मिलियन', mn: 'मिलियन', billion: 'बिलियन', bn: 'बिलियन',
};
const unitEnd = String.raw`(?![\p{L}\p{M}])`;
// A dot after the unit is captured with the character after it; spokenAmount puts it back unless it is a short form's
// own dot ("cr. ka"), so a sentence's full stop always stays and the voice still pauses.
const abbreviationDot = String.raw`(?:(\.)(?=\s+(\S)))?`;
const number = String.raw`(\d+(?:,\d+)*(?:\.\d+)?)`;
const amount = new RegExp(String.raw`(?:₹|\bRs\.?|\bINR)\s*${number}(?:\s*(k|thousand|lakhs?|lac|l|crores?|cr|million|mn|billion|bn|हज़ार|हजार|लाख|करोड़)${unitEnd}${abbreviationDot})?`, 'giu');
const dollars = new RegExp(String.raw`\$\s*${number}(?:\s*(k|thousand|million|mn|billion|bn)${unitEnd}${abbreviationDot})?`, 'giu');
const shortUnits = new Set(['k', 'l', 'lac', 'cr', 'mn', 'bn']);
// Digit groups as written for one number: 5,000 · 10,00,000 · 1,000,000. Lists such as 10,20,30 are left alone.
const groupedNumber = /(?<![\d,])(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?!\d|,\d)/g;

// "₹5,000" → "5000 रुपये", "₹2.5 lakh" → "2.5 लाख रुपये": the number stays whole and the currency comes last, as it is spoken.
// English reels say the units in English: "2.5 lakh rupees".
const englishUnits: Record<string, string> = {
  k: 'thousand', thousand: 'thousand', lakh: 'lakh', lakhs: 'lakh', lac: 'lakh', l: 'lakh',
  crore: 'crore', crores: 'crore', cr: 'crore', million: 'million', mn: 'million', billion: 'billion', bn: 'billion',
  'हज़ार': 'thousand', 'हजार': 'thousand', 'लाख': 'lakh', 'करोड़': 'crore',
};
function spokenAmount(number: string, unit: string | undefined, dot: string | undefined, next: string | undefined, currency: string, hindi = true): string {
  const units = hindi ? amountUnits : englishUnits;
  const spokenUnit = unit ? ` ${units[unit.toLowerCase()] ?? unit}` : '';
  // Mid-sentence means a lowercase or Hindi word follows (checked here, not in the case-insensitive pattern).
  const ownDot = unit && shortUnits.has(unit.toLowerCase()) && /^[a-z\p{Script=Devanagari}]/u.test(next ?? '');
  const keptDot = dot && !ownDot ? dot : '';
  return `${number.replace(/,/g, '')}${spokenUnit} ${currency}${keptDot}`;
}

export function prepareSpeech(text: string, hindi: boolean): string {
  let speech = text
    // Handle currencies cleanly so neural TTS doesn't stumble or swallow numbers
    .replace(amount, (_m, num, unit, dot, next) => spokenAmount(num, unit, dot, next, hindi ? 'रुपये' : 'rupees', hindi))
    .replace(/₹/g, hindi ? ' रुपये ' : ' rupees ')
    .replace(dollars, (_m, num, unit, dot, next) => spokenAmount(num, unit, dot, next, hindi ? 'डॉलर्स' : 'dollars', hindi))
    // Indian digit grouping (1,00,000) confuses speech; plain digits read correctly.
    .replace(groupedNumber, num => num.replace(/,/g, ''))
    .replace(/(\d+)%/g, (_m, num) => `${num} ${hindi ? 'प्रतिशत' : 'percent'}`)
    // Remove scene/act/speaker prefixes (e.g., "Scene 1:", "Act 2 -", "Voiceover:", "VO:")
    .replace(/^(?:Scene\s*\d+|Act\s*\d+|Voiceover|VO|Narrator)\s*[-—:]\s*/gi, '')
    // Remove inline bracketed visual or audio cues like [Visual: ...], [SFX: ...], (Audio: ...)
    .replace(/\[(?:Visual|SFX|Audio|Effect|Sound|Animation)[^\]]*\]/gi, '')
    .replace(/\((?:Visual|SFX|Audio|Effect|Sound|Animation)[^)]*\)/gi, '')
    // Remove SSML breaks / tags
    .replace(/<break\b[^>]*\/?>/gi, ', ')
    .replace(/<\/(?:s|p)>/gi, '. ')
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    // Remove markdown code fences and backticks
    .replace(/^```(?:[\w-]+)?[^\S\r\n]*$/gm, '')
    .replace(/```/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/`/g, '')
    // Remove markdown formatting: bold, italic, headings
    .replace(/\*{1,2}/g, '')
    .replace(/^#+\s+/gm, '')
    // Clean up quotes around words
    .replace(/["'“”‘’]/g, '')
    // Replace ellipsis and dashes with pause commas
    .replace(/\.{2,}|…|[—–]/g, ', ')
    .replace(/([.!?।])\s*[,\.]+/g, '$1')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/\s+([,.!?।])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, english, devanagari] of terms) {
    speech = speech.replace(pattern, hindi ? devanagari : english);
  }
  return speech;
}

// Prefer complete sentences, then whitespace at the provider's request limit.
export function speechChunks(text: string, limit = 1500): string[] {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const prefix = rest.slice(0, limit);
    const boundary = Array.from(prefix.matchAll(/[.!?।](?=\s)/g)).at(-1)?.index;
    const space = prefix.search(/\s+\S*$/);
    const end = boundary !== undefined ? boundary + 1 : space > 0 ? space : limit;
    chunks.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}
