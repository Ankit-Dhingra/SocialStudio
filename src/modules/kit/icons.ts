// Icon names in reel plans: any Lucide icon (kebab-case, e.g. "piggy-bank", "trending-up"), plus the kit's original short names.
import * as lucide from 'lucide-react';

/** The kit's original names keep their hand-drawn look; these are their Lucide equivalents for validation. */
export const legacyIcons: Record<string, string> = {
  server: 'server', db: 'database', phone: 'smartphone', lock: 'lock', clock: 'clock', cpu: 'cpu', check: 'check', cross: 'x',
  wifi: 'wifi', 'wifi-off': 'wifi-off', gear: 'cog', user: 'user',
};

const pascal = (name: string) => name.trim().toLowerCase().split('-').filter(Boolean).map(part => part[0].toUpperCase() + part.slice(1)).join('');

// Lucide's exports include the current names and the older aliases models often know ("alert-triangle", "help-circle", "bar-chart").
const components = lucide as unknown as Record<string, unknown>;
const isComponent = (value: unknown) => typeof value === 'object' && value !== null && '$$typeof' in value;

/** The Lucide component name for a plan icon name, or undefined when there is no such icon. */
export function lucideKey(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const key = pascal(legacyIcons[name] ?? name);
  return isComponent(components[key]) ? key : undefined;
}

/** The Lucide component for a plan icon name. */
export function lucideIcon(name: string | undefined) {
  const key = lucideKey(name);
  return key ? components[key] as import('react').ComponentType<Record<string, unknown>> : undefined;
}

export const isKnownIcon = (name: string) => Boolean(lucideKey(name));

/**
 * The icons a new plan may use, grouped for the prompt. A fixed, checked list: the model picks a name from it instead of
 * inventing one, so no guessing table is needed. Reels saved earlier may still use any Lucide name (see isKnownIcon).
 */
export const iconGroups: Record<string, readonly string[]> = {
  people: ['user', 'users', 'user-check', 'user-x', 'baby', 'graduation-cap', 'briefcase', 'handshake', 'contact', 'hand-coins'],
  devices: ['smartphone', 'laptop', 'monitor', 'watch', 'server', 'database', 'hard-drive', 'cpu', 'memory-stick', 'router', 'wifi', 'wifi-off',
    'bluetooth', 'cloud', 'cloud-upload', 'cloud-download', 'globe', 'link', 'qr-code', 'scan-line', 'nfc', 'radio', 'satellite', 'signal',
    'battery-charging', 'plug', 'code', 'terminal', 'bot', 'app-window', 'mouse-pointer-click', 'bell', 'mail', 'message-circle', 'phone',
    'camera', 'video', 'image', 'mic', 'headphones', 'search', 'cog', 'git-branch', 'layers', 'box', 'package', 'puzzle'],
  security: ['lock', 'lock-open', 'key-round', 'shield', 'shield-check', 'shield-alert', 'fingerprint', 'eye', 'eye-off', 'scan-face', 'siren'],
  money: ['indian-rupee', 'wallet', 'banknote', 'coins', 'piggy-bank', 'landmark', 'credit-card', 'receipt', 'calculator', 'percent',
    'badge-percent', 'trending-up', 'trending-down', 'chart-line', 'chart-column', 'chart-pie', 'gem', 'gift', 'shopping-cart', 'shopping-bag',
    'store', 'tag', 'ticket', 'building-2', 'factory', 'scale'],
  status: ['clock', 'timer', 'hourglass', 'calendar', 'calendar-check', 'alarm-clock', 'history', 'check', 'circle-check', 'circle-x', 'x',
    'triangle-alert', 'circle-alert', 'info', 'circle-help', 'ban', 'loader', 'refresh-cw', 'repeat', 'zap', 'flame', 'rocket', 'target',
    'flag', 'trophy', 'medal', 'star', 'crown', 'thumbs-up', 'thumbs-down', 'heart', 'gauge', 'activity'],
  places: ['car', 'bus', 'train-front', 'plane', 'ship', 'bike', 'truck', 'fuel', 'map', 'map-pin', 'navigation', 'compass', 'route', 'house',
    'building', 'hospital', 'school', 'tent', 'mountain', 'tree-pine', 'waves', 'earth'],
  science: ['atom', 'flask-conical', 'microscope', 'dna', 'heart-pulse', 'brain', 'pill', 'syringe', 'stethoscope', 'bug', 'leaf', 'sprout',
    'sun', 'moon', 'orbit', 'telescope', 'magnet', 'thermometer', 'droplet', 'droplets', 'wind', 'snowflake', 'cloud-rain', 'cloud-lightning',
    'rainbow', 'bone', 'fish', 'bird', 'paw-print', 'apple', 'wheat'],
  history: ['scroll', 'book-open', 'feather', 'swords', 'sword', 'castle', 'pen-tool', 'palette', 'music', 'film', 'newspaper', 'languages',
    'utensils', 'coffee'],
  general: ['lightbulb', 'ruler', 'file-text', 'clipboard-list', 'list-checks', 'folder', 'archive', 'download', 'upload', 'send', 'share-2',
    'arrow-right', 'arrow-up', 'arrow-down', 'shuffle', 'filter', 'sliders-horizontal', 'wrench', 'hammer', 'construction', 'recycle',
    'trash-2', 'megaphone', 'presentation', 'circle-dot'],
};
export const iconSet: ReadonlySet<string> = new Set(Object.values(iconGroups).flat());

/** The listed icon for a name the model wrote, matched only against the list itself (spacing, case, Lucide aliases, one listed word). */
export function listedIcon(name: string): string | undefined {
  const words = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean);
  const joined = words.join('-');
  if (iconSet.has(joined)) return joined;
  // Lucide exports old names as aliases of the same component ("alert-triangle" is "triangle-alert").
  const component = lucideIcon(joined);
  if (component) for (const listed of iconSet) if (lucideIcon(listed) === component) return listed;
  return words.find(word => iconSet.has(word));
}
