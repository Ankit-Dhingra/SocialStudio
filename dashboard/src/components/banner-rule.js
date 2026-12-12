// When the announcement banner shows (kept apart from the component so admin tests can check it).
const HOUR = 3_600_000;

/** Whether a banner shows here: the right place, not ended, and not closed recently (an edit makes it new again). */
export function bannerVisible(banner, place, closed, now = Date.now()) {
  if (!banner || (banner.where !== 'both' && banner.where !== place)) return false;
  if (banner.endsAt && Date.parse(banner.endsAt) <= now) return false;
  if (!banner.reshowHours || !closed || closed.version !== banner.version) return true;
  return now - closed.at >= banner.reshowHours * HOUR;
}
