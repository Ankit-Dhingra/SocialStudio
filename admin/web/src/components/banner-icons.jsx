// Icons the announcement banner can show before its message, picked on this page (admin → Banner).
// The same list lives in dashboard/src/components/banner-icons.jsx (the site banner) and in bannerIcons
// (src/modules/banner/banner.ts, which the server checks against); a test keeps the three in step.
import React from 'react';
import { BadgePercent, Bell, Clock, Flame, Gift, Megaphone, PartyPopper, Rocket, Snowflake, Sparkles } from 'lucide-react';

/** A snowman in a top hat, drawn in the same line style as the Lucide icons (the set has none). */
function Snowman({ size = 24, strokeWidth = 2, ...props }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="8" r="3" />
      <circle cx="12" cy="17" r="5" />
      <path d="M8.5 4.5h7M10 4.5V2h4v2.5M7.4 14.6 4.5 12.5M16.6 14.6l2.9-2.1M12 15.5h.01M12 18.5h.01" />
    </svg>
  );
}

/** [id, label, icon]. 'auto' and 'none' have no icon of their own. */
export const BANNER_ICONS = [
  ['auto', 'Auto', null],
  ['sparkles', 'Sparkles', Sparkles],
  ['megaphone', 'Megaphone', Megaphone],
  ['gift', 'Gift', Gift],
  ['snowman', 'Snowman', Snowman],
  ['snowflake', 'Snowflake', Snowflake],
  ['party', 'Party popper', PartyPopper],
  ['percent', 'Discount', BadgePercent],
  ['flame', 'Flame', Flame],
  ['clock', 'Clock', Clock],
  ['rocket', 'Rocket', Rocket],
  ['bell', 'Bell', Bell],
  ['none', 'No icon', null],
];

/** The icon to show for a banner, or null for none. Auto: megaphone for notices, sparkles otherwise. */
export function bannerIcon(style, icon = 'auto') {
  if (icon === 'none') return null;
  if (!icon || icon === 'auto') return style === 'info' ? Megaphone : Sparkles;
  return BANNER_ICONS.find(([id]) => id === icon)?.[2] ?? (style === 'info' ? Megaphone : Sparkles);
}
