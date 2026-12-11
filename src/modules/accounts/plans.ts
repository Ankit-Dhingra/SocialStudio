import mongoose, { Schema } from 'mongoose';

// Plan master: credit packs shown on the landing and billing pages. Plans differ only in how many credits they give;
// credits never expire. Edit prices here (MongoDB `plans`); a purchase copies the plan into its subscription.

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

export async function activePlans() {
  const plans = await Plan.find({ active: true }).sort({ sortOrder: 1, price: 1 }).lean();
  return plans.map(({ _id, name, price, mrp, credits, features, popular }) => ({ id: String(_id), name, price, mrp, credits, features, popular }));
}
