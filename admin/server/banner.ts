// Banner: edit the single site-wide announcement. Every save raises the version, so it shows again to people who closed it.
import { z } from 'zod';
import { bannerIcons, bannerIsLive, bannerPlaces, bannerReshowHours, bannerStyles, SiteBanner } from '../../src/modules/banner/banner.js';

/** A path on this site ("/pricing") or a full https:// link. */
export const isBannerLink = (link: string) => (/^\/(?!\/)/.test(link) || /^https:\/\/[^\s/]+\.[^\s]+$/i.test(link)) && !/\s/.test(link);

export const bannerInput = z.object({
  active: z.boolean(),
  message: z.string().trim().max(160, 'Keep the message under 160 characters.'),
  buttonText: z.string().trim().max(24, 'Keep the button text under 24 characters.').nullable(),
  buttonLink: z.string().trim().max(300, 'That link is too long.').nullable(),
  style: z.enum(bannerStyles),
  icon: z.enum(bannerIcons).default('auto'),
  where: z.enum(bannerPlaces),
  endsAt: z.coerce.date().nullable(),
  reshowHours: z.number().refine(hours => (bannerReshowHours as readonly number[]).includes(hours), 'Choose when it shows again.'),
}).transform(banner => ({ ...banner, buttonText: banner.buttonText || null, buttonLink: banner.buttonLink || null }))
  .superRefine((banner, ctx) => {
    if (banner.active && banner.message.length < 3) ctx.addIssue({ code: 'custom', message: 'Write the banner message.', path: ['message'] });
    if (Boolean(banner.buttonText) !== Boolean(banner.buttonLink)) {
      ctx.addIssue({ code: 'custom', message: banner.buttonText ? 'Add the link for the button.' : 'Add the button text, or clear the link.', path: ['buttonLink'] });
    }
    if (banner.buttonLink && !isBannerLink(banner.buttonLink)) {
      ctx.addIssue({ code: 'custom', message: 'Use a page on the site like /pricing, or a full https:// link.', path: ['buttonLink'] });
    }
    if (banner.active && banner.endsAt && banner.endsAt <= new Date()) ctx.addIssue({ code: 'custom', message: 'The end date has already passed.', path: ['endsAt'] });
  });

export const bannerState = (banner: any, now = new Date()) =>
  bannerIsLive(banner, now) ? 'live' : banner?.active && banner?.endsAt && banner.endsAt <= now ? 'ended' : 'off';

const shape = (banner: any) => banner ? {
  active: banner.active, message: banner.message, buttonText: banner.buttonText ?? null, buttonLink: banner.buttonLink ?? null,
  style: banner.style, icon: banner.icon ?? 'auto', where: banner.where, endsAt: banner.endsAt ?? null, reshowHours: banner.reshowHours, version: banner.version,
  updatedAt: banner.updatedAt ?? null, state: bannerState(banner),
} : null;

export async function getBanner() {
  return shape(await SiteBanner.findById('site').lean()) ?? {
    active: false, message: '', buttonText: null, buttonLink: null, style: 'offer', icon: 'auto', where: 'both', endsAt: null, reshowHours: 4,
    version: 0, updatedAt: null, state: 'off',
  };
}

export async function saveBanner(input: z.infer<typeof bannerInput>) {
  const before = shape(await SiteBanner.findById('site').lean());
  const after = shape(await SiteBanner.findByIdAndUpdate('site', { $set: input, $inc: { version: 1 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean());
  return { before, after };
}
