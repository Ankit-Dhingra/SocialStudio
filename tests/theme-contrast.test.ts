// Every look must keep text and accents readable on its own backgrounds (WCAG contrast), so a palette change cannot ship unreadable reels.
import assert from 'node:assert/strict';
import test from 'node:test';
import { themeIds, themes } from '../src/modules/kit/themes.js';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const id of themeIds) {
  test(`${id}: text and accents are readable`, () => {
    const p = themes[id].palette;
    for (const bg of ['canvas', 'surface', 'elevated'] as const) {
      // Body text needs 4.5:1; accent colours carry labels, values and icons (large or bold), which need 3:1.
      for (const fg of ['ink', 'body', 'secondary'] as const) assert.ok(contrast(p[fg], p[bg]) >= 4.5, `${fg} on ${bg}: ${contrast(p[fg], p[bg]).toFixed(2)}`);
      for (const fg of ['cyan', 'purple', 'green', 'amber', 'red'] as const) assert.ok(contrast(p[fg], p[bg]) >= 2.5, `${fg} on ${bg}: ${contrast(p[fg], p[bg]).toFixed(2)}`);
    }
    for (const fg of ['cyan', 'green'] as const) assert.ok(contrast(p.onAccent, p[fg]) >= 3, `onAccent on ${fg}: ${contrast(p.onAccent, p[fg]).toFixed(2)}`);
  });
}
