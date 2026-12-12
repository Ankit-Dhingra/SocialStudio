// Plans: list every pack (also hidden ones) with sales, edit packs and their offers, and add new packs.
// Packs are never deleted (old purchases point at them): hide one instead.
import { Types } from 'mongoose';
import { z } from 'zod';
import { Subscription } from '../../src/modules/accounts/credits.js';
import { livePrice, offerIsLive, Plan } from '../../src/modules/accounts/plans.js';
import { StudioUser } from '../../src/modules/accounts/users.js';
import { AdminInputError } from './users.js';

const rupees = z.number({ error: 'Enter a price.' }).min(0, 'A price can’t be negative.').max(1_000_000, 'That price is too high.')
  .refine(value => Number.isInteger(value), 'Use whole rupees.');

export const planInput = z.object({
  name: z.string().trim().min(2, 'Give the pack a name.').max(40, 'Keep the name short.'),
  credits: z.number({ error: 'Enter the credits.' }).int('Credits must be a whole number.').min(1, 'At least 1 credit.').max(100_000),
  price: rupees.refine(value => value >= 1, 'A pack must cost at least ₹1.'),
  features: z.array(z.string().trim().min(1).max(80, 'Keep each line under 80 characters.')).max(6, 'Use at most 6 lines.'),
  popular: z.boolean(),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
  offer: z.object({
    active: z.boolean(),
    price: rupees.nullable(),
    label: z.string().trim().max(30, 'Keep the offer label under 30 characters.').nullable(),
    endsAt: z.coerce.date().nullable(),
  }),
}).superRefine((plan, ctx) => {
  if (!plan.offer.active) return;
  if (plan.offer.price === null) ctx.addIssue({ code: 'custom', message: 'Enter the offer price.', path: ['offer', 'price'] });
  else if (plan.offer.price >= plan.price) ctx.addIssue({ code: 'custom', message: 'The offer price must be below the normal price.', path: ['offer', 'price'] });
  else if (plan.offer.price < 1) ctx.addIssue({ code: 'custom', message: 'The offer price must be at least ₹1.', path: ['offer', 'price'] });
  if (plan.offer.endsAt && plan.offer.endsAt.getTime() <= Date.now()) {
    ctx.addIssue({ code: 'custom', message: 'The offer end date has already passed.', path: ['offer', 'endsAt'] });
  }
});
export type PlanInput = z.infer<typeof planInput>;

/** Where an offer stands, for the admin list. */
export function offerState(plan: Parameters<typeof offerIsLive>[0], now = new Date()) {
  const offer = plan.offer;
  if (!offer?.active || offer.price == null) return 'off';
  if (offerIsLive(plan, now)) return 'live';
  return offer.endsAt && offer.endsAt <= now ? 'ended' : 'off';
}

/** Every pack with its sales; your own (owner) test purchases are left out, as on the Overview. */
export async function listPlans(now = new Date()) {
  const ownerIds = (await StudioUser.find({ role: 'admin' }, { _id: 1 }).lean()).map(user => String(user._id));
  const [plans, sales] = await Promise.all([
    Plan.find().sort({ sortOrder: 1, price: 1 }).lean(),
    Subscription.aggregate([{ $match: { status: 'paid', userId: { $nin: ownerIds } } }, { $group: { _id: '$plan.planId', count: { $sum: 1 }, revenue: { $sum: '$plan.price' } } }]),
  ]);
  const salesBy = new Map(sales.map(row => [String(row._id), row]));
  return plans.map(plan => ({
    id: String(plan._id), name: plan.name, credits: plan.credits, price: plan.price, features: plan.features ?? [],
    popular: Boolean(plan.popular), active: plan.active !== false, sortOrder: plan.sortOrder ?? 0,
    offer: { active: Boolean(plan.offer?.active), price: plan.offer?.price ?? null, label: plan.offer?.label ?? null, endsAt: plan.offer?.endsAt ?? null },
    offerState: offerState(plan, now), live: livePrice(plan, now),
    sold: salesBy.get(String(plan._id))?.count ?? 0, revenue: salesBy.get(String(plan._id))?.revenue ?? 0,
  }));
}

const snapshot = (plan: Record<string, any> | null) => plan && ({
  name: plan.name, credits: plan.credits, price: plan.price, features: plan.features, popular: plan.popular, active: plan.active,
  sortOrder: plan.sortOrder, offer: plan.offer ? { active: plan.offer.active, price: plan.offer.price, label: plan.offer.label, endsAt: plan.offer.endsAt } : null,
});

const fields = (input: PlanInput) => ({
  ...input,
  offer: { active: input.offer.active, price: input.offer.price, label: input.offer.label || null, endsAt: input.offer.endsAt },
});

/** Saves a pack (new when `id` is null). Only one pack can be "Most popular": choosing one clears the others. */
export async function savePlan(id: string | null, input: PlanInput) {
  let before = null;
  let planId = id;
  if (id) {
    if (!Types.ObjectId.isValid(id)) throw new AdminInputError('Plan not found.');
    before = await Plan.findById(id).lean();
    if (!before) throw new AdminInputError('Plan not found.');
    await Plan.updateOne({ _id: id }, { $set: fields(input) }, { runValidators: true });
  } else {
    planId = String((await Plan.create(fields(input)))._id);
  }
  if (input.popular) await Plan.updateMany({ _id: { $ne: planId } }, { $set: { popular: false } });
  const after = await Plan.findById(planId).lean();
  return { id: planId!, before: snapshot(before), after: snapshot(after) };
}
