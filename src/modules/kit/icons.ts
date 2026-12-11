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
