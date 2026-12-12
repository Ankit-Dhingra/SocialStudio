import mongoose, { Schema } from 'mongoose';

// Plan master: credit packs shown on the landing and billing pages. Plans differ only in how many credits they give;
// credits never expire. Prices and offers are edited in admin (MongoDB `plans`); a purchase copies the plan, at the price
// live at that moment, into its subscription.

const schema = new Schema({
  name: { type: String, required: true },
  /** Price in rupees, GST included. */
  price: { type: Number, required: true, min: 0 },
  /** Price before discount, shown struck through (optional). */
  mrp: { type: Number, default: null },
  credits: { type: Number, required: true, min: 1 },
  /** Short lines shown on the plan card. */
  features: { type: [String], default: [] },
  popular: { type: Boolean, default: false },
  /** A sale price: live while `active` is on, it is below the normal price and `endsAt` (if set) hasn't passed. */
  offer: {
    active: { type: Boolean, default: false },
    price: { type: Number, default: null, min: 0 },
    /** Shown on the card, e.g. "New Year offer"; empty shows "Save N%". */
    label: { type: String, default: null },
    endsAt: { type: Date, default: null },
  },
  active: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true, versionKey: false, collection: 'plans' });

export const Plan = mongoose.model('Plan', schema);

const starterPlans = [
  { name: 'Starter', price: 599, credits: 15, sortOrder: 1, features: ['15 reels', 'About ₹40 a reel', 'Credits never expire'] },
  { name: 'Creator', price: 1199, credits: 40, sortOrder: 2, popular: true, features: ['40 reels', 'About ₹30 a reel', 'Credits never expire'] },
  { name: 'Pro', price: 2499, credits: 100, sortOrder: 3, features: ['100 reels', 'About ₹25 a reel', 'Credits never expire'] },
];

/** Adds the starter plans when the collection is empty (first run). */
export async function seedPlans() {
  if (await Plan.estimatedDocumentCount() === 0) await Plan.insertMany(starterPlans);
}

type PriceFields = { price: number; mrp?: number | null; offer?: { active?: boolean | null; price?: number | null; label?: string | null; endsAt?: Date | null } | null };

export const offerIsLive = (plan: PriceFields, now = new Date()) => {
  const offer = plan.offer;
  return Boolean(offer?.active && typeof offer.price === 'number' && offer.price < plan.price && (!offer.endsAt || offer.endsAt > now));
};

/** What a pack costs right now: the offer price while an offer is live (with the normal price struck through), else the normal price. */
export function livePrice(plan: PriceFields, now = new Date()) {
  if (offerIsLive(plan, now)) {
    const offer = plan.offer!;
    const save = Math.round((1 - offer.price! / plan.price) * 100);
    return { price: offer.price!, mrp: plan.price, offer: { label: offer.label?.trim() || `Save ${save}%`, endsAt: offer.endsAt ?? null } };
  }
  return { price: plan.price, mrp: plan.mrp && plan.mrp > plan.price ? plan.mrp : null, offer: null };
}

export async function activePlans(now = new Date()) {
  const plans = await Plan.find({ active: true }).sort({ sortOrder: 1, price: 1 }).lean();
  return plans.map(plan => ({ id: String(plan._id), name: plan.name, credits: plan.credits, features: plan.features, popular: plan.popular, ...livePrice(plan, now) }));
}
