// Shared brand-name normalisation for logo lookup (server resolver and Remotion component use the same key).
export function logoKey(name: string) {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
}

/** What the renderer receives per brand: a Simple Icons glyph (drawn as an app-style tile) or an uploaded image. */
export type KitLogo =
  | { type: 'glyph'; title: string; hex: string; path: string }
  | { type: 'image'; title: string; src: string };
