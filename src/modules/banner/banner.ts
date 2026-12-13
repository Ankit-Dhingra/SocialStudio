// Announcement banner: one site-wide message (an offer or a notice) on the landing pages, in the studio, or both.
// Edited in admin (MongoDB `site_banner`, a single document). Every save raises `version`, so visitors who closed the
// banner see it again after an edit.
import express from 'express';
import mongoose, { Schema } from 'mongoose';

export const bannerStyles = ['offer', 'sale', 'info'] as const;
/** Icon shown before the message. 'auto' follows the style (sparkles for offers and sales, megaphone for notices).
 *  Keep in step with BANNER_ICONS in dashboard/src/components/banner-icons.jsx and admin/web/src/components/banner-icons.jsx. */
export const bannerIcons = ['auto', 'sparkles', 'megaphone', 'gift', 'snowman', 'snowflake', 'party', 'percent', 'flame', 'clock', 'rocket', 'bell', 'none'] as const;
export const bannerPlaces = ['landing', 'studio', 'both'] as const;
/** Hours before a closed banner comes back; 0 means it can't be closed. */
export const bannerReshowHours = [1, 4, 12, 24, 0] as const;

const schema = new Schema({
  _id: { type: String, default: 'site' },
  active: { type: Boolean, default: false },
  message: { type: String, default: '' },
  buttonText: { type: String, default: null },
  buttonLink: { type: String, default: null },
  style: { type: String, enum: bannerStyles, default: 'offer' },
  icon: { type: String, enum: bannerIcons, default: 'auto' },
  where: { type: String, enum: bannerPlaces, default: 'both' },
  endsAt: { type: Date, default: null },
  reshowHours: { type: Number, enum: bannerReshowHours, default: 4 },
  version: { type: Number, default: 0 },
}, { timestamps: true, versionKey: false, collection: 'site_banner' });

export const SiteBanner = mongoose.models.SiteBanner ?? mongoose.model('SiteBanner', schema);

type BannerDoc = { active?: boolean; message?: string; endsAt?: Date | null };
export const bannerIsLive = (banner: BannerDoc | null | undefined, now = new Date()) =>
  Boolean(banner?.active && banner.message && (!banner.endsAt || banner.endsAt > now));

/** What visitors get: the banner while it is live, otherwise null. */
export async function liveBanner(now = new Date()) {
  const banner: any = await SiteBanner.findById('site').lean();
  if (!bannerIsLive(banner, now)) return null;
  return {
    version: banner.version, message: banner.message, buttonText: banner.buttonText ?? null, buttonLink: banner.buttonLink ?? null,
    style: banner.style, icon: banner.icon ?? 'auto', where: banner.where, reshowHours: banner.reshowHours, endsAt: banner.endsAt ?? null,
  };
}

export function bannerRouter() {
  const router = express.Router();
  router.get('/', async (_req, res, next) => {
    try { res.set('Cache-Control', 'no-store').json({ banner: await liveBanner() }); } catch (error) { next(error); }
  });
  return router;
}
