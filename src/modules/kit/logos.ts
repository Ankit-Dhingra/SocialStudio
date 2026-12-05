// Real company logos for any brand named in a reel plan.
// Order: your uploaded logos (media/logos, reused for every reel) → Simple Icons (3,400+ brands, CC0, offline) → missing (icon fallback).
import fs from 'node:fs';
import path from 'node:path';
import * as simpleIcons from 'simple-icons';
import { logoKey, type KitLogo } from './logo-key.js';

type SimpleIcon = { title: string; slug: string; hex: string; path: string };
const libraryDir = () => path.resolve(process.env.LOGOS_DIR || 'media/logos');
const indexFile = () => path.join(libraryDir(), 'index.json');

// Words that often surround a brand name in scripts but not in the icon title ("HDFC Bank" vs "HDFC", "Paytm App").
const suffixes = /(bank|app|ltd|limited|inc|india|technologies|technology|payments|pvtltd|pvt|corp|corporation|official)$/;
const strip = (key: string) => { let next = key; for (let i = 0; i < 3; i++) next = next.replace(suffixes, ''); return next || key; };

let index: Map<string, SimpleIcon> | undefined;
function libraryIndex() {
  if (index) return index;
  index = new Map();
  for (const value of Object.values(simpleIcons) as unknown[]) {
    const icon = value as SimpleIcon;
    if (!icon?.slug || !icon.path) continue;
    for (const key of [logoKey(icon.title), icon.slug.replace(/[^a-z0-9]/g, '')]) if (!index.has(key)) index.set(key, icon);
  }
  // A stripped key only maps when it is unambiguous and not already a real title.
  const stripped = new Map<string, SimpleIcon | null>();
  for (const icon of new Set(index.values())) {
    const key = strip(logoKey(icon.title));
    if (key !== logoKey(icon.title)) stripped.set(key, stripped.has(key) ? null : icon);
  }
  for (const [key, icon] of stripped) if (icon && !index.has(key)) index.set(key, icon);
  return index;
}

function findLibraryIcon(name: string): SimpleIcon | undefined {
  const lib = libraryIndex();
  const key = logoKey(name);
  return lib.get(key) ?? lib.get(strip(key)) ?? lib.get(`apache${key}`);
}

type CustomEntry = { name: string; file?: string; alias?: string; updatedAt: number };
function loadCustom(): Record<string, CustomEntry> {
  try { return JSON.parse(fs.readFileSync(indexFile(), 'utf8')); } catch { return {}; }
}

export type LogoStatus = { name: string; key: string; source: 'custom' | 'library' | 'missing'; title?: string; preview?: string };

/** Resolve one brand name. `withPreview` adds a small data URL for the dashboard. */
export function resolveLogo(name: string, withPreview = false): LogoStatus & { logo?: KitLogo; file?: string } {
  const key = logoKey(name);
  const custom = loadCustom()[key] ?? loadCustom()[strip(key)];
  // "Postgres" → the library's "PostgreSQL": an alias points a script name at an existing library logo.
  const aliased = custom?.alias ? findLibraryIcon(custom.alias) : undefined;
  if (aliased) {
    const preview = withPreview ? `data:image/svg+xml;base64,${Buffer.from(glyphSvg(aliased.hex, aliased.path)).toString('base64')}` : undefined;
    return { name, key, source: 'library', title: aliased.title, preview, logo: { type: 'glyph', title: aliased.title, hex: aliased.hex, path: aliased.path } };
  }
  if (custom?.file && fs.existsSync(path.join(libraryDir(), custom.file))) {
    const file = path.join(libraryDir(), custom.file);
    const preview = withPreview ? `data:${mime(custom.file)};base64,${fs.readFileSync(file).toString('base64')}` : undefined;
    return { name, key, source: 'custom', title: custom.name, preview, file, logo: { type: 'image', title: custom.name, src: custom.file } };
  }
  const icon = findLibraryIcon(name);
  if (icon) {
    const preview = withPreview ? `data:image/svg+xml;base64,${Buffer.from(glyphSvg(icon.hex, icon.path)).toString('base64')}` : undefined;
    return { name, key, source: 'library', title: icon.title, preview, logo: { type: 'glyph', title: icon.title, hex: icon.hex, path: icon.path } };
  }
  return { name, key, source: 'missing' };
}

/** Every brand the plan asks for (all "logo" fields). */
export function logoNames(spec: unknown): string[] {
  const names = new Map<string, string>();
  JSON.stringify(spec, (field, value) => {
    if (field === 'logo' && typeof value === 'string' && value.trim()) names.set(logoKey(value), value.trim());
    return value;
  });
  return [...names.values()];
}

/** Save an uploaded logo for a brand; used by every future reel. */
export function saveCustomLogo(name: string, bytes: Buffer) {
  const key = logoKey(name);
  if (!key || key.length > 60) throw new Error('Give the brand a name.');
  const extension = imageExtension(bytes);
  if (!extension) throw new Error('Upload a PNG, JPEG, WebP or SVG logo.');
  if (bytes.length > 2 * 1024 * 1024) throw new Error('Logo files must be under 2 MB.');
  fs.mkdirSync(libraryDir(), { recursive: true });
  const entries = loadCustom();
  const previous = entries[key];
  const file = `${key}-${Date.now().toString(36)}.${extension}`;
  fs.writeFileSync(path.join(libraryDir(), file), bytes);
  if (previous?.file && previous.file !== file) fs.rmSync(path.join(libraryDir(), previous.file), { force: true });
  entries[key] = { name: name.trim(), file, updatedAt: Date.now() };
  fs.writeFileSync(indexFile(), JSON.stringify(entries, null, 2));
}

/** Point a brand name at a library logo by its library name (e.g. "Postgres" → "PostgreSQL"). */
export function saveLogoAlias(name: string, libraryName: string) {
  const key = logoKey(name);
  const icon = findLibraryIcon(libraryName);
  if (!key) throw new Error('Give the brand a name.');
  if (!icon) throw new Error(`No library logo called "${libraryName}". Upload the logo instead.`);
  fs.mkdirSync(libraryDir(), { recursive: true });
  const entries = loadCustom();
  if (entries[key]?.file) fs.rmSync(path.join(libraryDir(), entries[key].file!), { force: true });
  entries[key] = { name: name.trim(), alias: icon.title, updatedAt: Date.now() };
  fs.writeFileSync(indexFile(), JSON.stringify(entries, null, 2));
  return icon.title;
}

/** Logos for rendering, keyed by logoKey; uploaded files are copied into the bundle's public folder. */
export function stageLogos(spec: unknown, publicDir: string): Record<string, KitLogo> {
  const logos: Record<string, KitLogo> = {};
  const target = path.join(publicDir, 'kit', 'logos');
  for (const name of logoNames(spec)) {
    const resolved = resolveLogo(name);
    if (!resolved.logo) continue;
    if (resolved.logo.type === 'image' && resolved.file) {
      fs.mkdirSync(target, { recursive: true });
      fs.copyFileSync(resolved.file, path.join(target, path.basename(resolved.file)));
      logos[resolved.key] = { ...resolved.logo, src: `kit/logos/${path.basename(resolved.file)}` };
    } else {
      logos[resolved.key] = resolved.logo;
    }
  }
  return logos;
}

/** The same app-style tile the renderer draws, for dashboard previews. */
function glyphSvg(hex: string, iconPath: string) {
  const ink = isLight(hex) ? '#111827' : '#ffffff';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#${hex}"/>` +
    `<g transform="translate(22 22) scale(2.333)"><path d="${iconPath}" fill="${ink}"/></g></svg>`;
}
export function isLight(hex: string) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 186;
}
function imageExtension(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpg';
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  const head = bytes.subarray(0, 512).toString('utf8').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head) && !/<script|on\w+\s*=/i.test(bytes.toString('utf8'))) return 'svg';
  return undefined;
}
function mime(file: string) {
  return file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
}
