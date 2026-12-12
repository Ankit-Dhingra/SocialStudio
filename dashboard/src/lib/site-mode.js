// Site-only build (VITE_SITE_ONLY=1): the public website — landing, pricing, policies, contact — without the API server,
// for hosting the pages on their own (e.g. Vercel) before the full app is deployed. Sign-in and the studio show
// "opening soon", prices come from the copy below and the contact page offers email instead of the form.
export const siteOnly = import.meta.env.VITE_SITE_ONLY === '1';

/** The credit packs shown in a site-only build. Keep in step with admin → Plans. */
export const sitePlans = [
  { id: 'starter', name: 'Starter', price: 599, mrp: null, credits: 15, popular: false, offer: null, features: ['15 reels', 'About ₹40 a reel', 'Credits never expire'] },
  { id: 'creator', name: 'Creator', price: 1199, mrp: null, credits: 40, popular: true, offer: null, features: ['40 reels', 'About ₹30 a reel', 'Credits never expire'] },
  { id: 'pro', name: 'Pro', price: 2499, mrp: null, credits: 100, popular: false, offer: null, features: ['100 reels', 'About ₹25 a reel', 'Credits never expire'] },
];
