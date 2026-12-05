// Heading measurement shared by the renderer (layout) and the validator (warnings). Uses the bundled Inter widths.
import { vectorTextAdvance } from '../render/vector-text-metrics.js';

export const titleTop = 330;
export const titleWidth = 1080 - 60 - 140;
/** Where scene content was designed to start: the bottom of a one-line 56px heading with a kicker. */
export const designedTitleBottom = titleTop + 36 + Math.ceil(56 * 1.05);

/** Shrinks long headings to fit one line (down to 44px), and wraps to two lines only when it must. */
export function titleMetrics(text: string, kicker?: string) {
  // Black weight is ~10% wider than the regular-weight width table.
  const width = (size: number) => vectorTextAdvance(text) * size * 1.1;
  let fontSize = 56;
  while (fontSize > 44 && width(fontSize) > titleWidth) fontSize -= 2;
  const lines = width(fontSize) > titleWidth ? 2 : 1;
  const bottom = titleTop + (kicker ? 36 : 0) + Math.ceil(lines * fontSize * 1.05);
  return { fontSize, lines, bottom };
}

/** How far scene content must move down so it starts below the tallest heading it will show. */
export function contentShift(titles: Array<{ text: string; kicker?: string }>) {
  const bottom = Math.max(...titles.map(title => titleMetrics(title.text, title.kicker).bottom), designedTitleBottom);
  return bottom > designedTitleBottom ? bottom - designedTitleBottom + 12 : 0;
}
