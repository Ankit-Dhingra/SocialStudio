// ChatGPT's copy button can return Markdown-escaped text: HTML entities (&#x20;) and a backslash at each line end.
// Undo that so pasted JSON parses, without touching valid JSON escapes inside strings.
export function cleanPastedText(text) {
  return String(text ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\\\r?\n/g, '\n')
    .replace(/\\\s*$/, '')
    .trim();
}
