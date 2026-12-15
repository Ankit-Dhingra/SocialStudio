import mongoose, { Schema, type ClientSession } from 'mongoose';
import { StudioUser } from './users.js';

// Credits, in one sentence: users.credits is the balance, credit_ledger is the passbook, subscriptions are the purchases.
// Every change to a balance runs in one MongoDB transaction with its ledger line, so the two always match.
// Each ledger line has a unique key ("reel:<id>", "purchase:<subscription>", "trial:<user>"), so nothing happens twice.
// Plans differ only in how many credits they give; credits never expire.

export const creditCost = {
  reel: 1,
  /** A new story image after the first set. */
  image: 0.25,
  /** A new automatic visual plan after the first. */
  plan: 0.25,
  /** Every render after the first. */
  render: 0.25,
  /** A new AI-written Instagram caption after the first. */
  caption: 0.25,
} as const;

export const TRIAL_CREDITS = Number(process.env.TRIAL_CREDITS ?? 2);
/** The admin (owner) account is charged like everyone else, from a one-time grant, so its use shows in the passbook. */
export const ADMIN_CREDITS = Number(process.env.ADMIN_CREDITS ?? 50_000);

export const creditReasons = ['trial', 'purchase', 'reel', 'image', 'plan', 'render', 'caption', 'refund', 'admin'] as const;
export type CreditReason = typeof creditReasons[number];

const ledgerSchema = new Schema({
  userId: { type: String, required: true, index: true, immutable: true },
  /** +2 trial, +15 purchase, −1 reel, −0.25 extra, +1 refund. */
  change: { type: Number, required: true, immutable: true },
  reason: { type: String, required: true, immutable: true, enum: creditReasons },
  key: { type: String, required: true, unique: true, immutable: true },
  reelId: { type: String, default: null, immutable: true },
  subscriptionId: { type: String, default: null, immutable: true },
  /** The user's balance right after this line, like a bank passbook. */
  balanceAfter: { type: Number, required: true, immutable: true },
  note: { type: String, default: null, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false, collection: 'credit_ledger' });
ledgerSchema.index({ userId: 1, createdAt: -1 });

export const CreditLedger = mongoose.model('CreditLedger', ledgerSchema);

const subscriptionSchema = new Schema({
  userId: { type: String, required: true, index: true, immutable: true },
  /** The plan as it was when bought, so old receipts stay correct after a price change. */
  plan: {
    planId: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    credits: { type: Number, required: true },
  },
  status: { type: String, required: true, enum: ['created', 'paid', 'failed'], default: 'created' },
  /** Online payments: the payment gateway used ('cashfree') and its order and payment ids.
   *  The two unique ids (gatewayOrderId, requestId) have no null default: a sparse unique index allows only one null. */
  gateway: { type: String, default: null },
  gatewayOrderId: { type: String, index: { unique: true, sparse: true } },
  gatewayPaymentId: { type: String, default: null },
  /** Online payments: 'test' (sandbox, not real money; left out of revenue) or 'live'. */
  mode: { type: String, enum: ['test', 'live'], default: null },
  creditsGiven: { type: Number, default: 0 },
  paidAt: { type: Date, default: null },
  /** Why a purchase failed (checkout closed, card declined), for support. */
  failureReason: { type: String, default: null },
  /** 'manual': a sale recorded from admin (paid by UPI, bank transfer, cash…); it counts in revenue like an online one. */
  source: { type: String, enum: ['online', 'manual'], default: 'online' },
  method: { type: String, default: null },
  /** Manual sales: the UPI / bank transaction number, shown where the gateway's payment id usually is. */
  reference: { type: String, default: null },
  note: { type: String, default: null },
  /** Manual sales: the admin form's request id, so a double click records one sale. */
  requestId: { type: String, index: { unique: true, sparse: true } },
}, { timestamps: true, versionKey: false, collection: 'subscriptions' });

export const Subscription = mongoose.model('Subscription', subscriptionSchema);

/** Purchases saved with a null id (before 15 Dec 2026) block every later one, or stop the unique indexes being built:
 *  removes those nulls, then builds the indexes. Safe to run on every start. */
export async function preparePurchases() {
  for (const field of ['gatewayOrderId', 'requestId']) await Subscription.collection.updateMany({ [field]: { $type: 'null' } }, { $unset: { [field]: '' } });
  await Subscription.createIndexes();
}

export class NotEnoughCredits extends Error {
  constructor(public needed: number, public balance: number) {
    super(`This needs ${needed} credit${needed === 1 ? '' : 's'}; you have ${balance}. Buy more credits to continue.`);
  }
}

const round = (value: number) => Math.round(value * 100) / 100;
const isDuplicate = (error: unknown) => !!error && typeof error === 'object' && 'code' in error && (error as any).code === 11000;

export async function creditBalance(userId: string): Promise<number> {
  const user = await StudioUser.findById(userId, { credits: 1 }).lean();
  return round(user?.credits ?? 0);
}

/** Ledger lines newest first, `limit` at a time; pass the last line's id as `before` for the next page. */
export async function creditHistory(userId: string, limit = 50, before?: string) {
  const filter: Record<string, unknown> = { userId };
  if (before && mongoose.isValidObjectId(before)) filter._id = { $lt: new mongoose.Types.ObjectId(before) };
  const lines = await CreditLedger.find(filter, { change: 1, reason: 1, reelId: 1, subscriptionId: 1, balanceAfter: 1, note: 1, createdAt: 1 })
    .sort({ _id: -1 }).limit(limit + 1).lean();
  return { lines: lines.slice(0, limit).map(({ _id, ...line }) => ({ id: String(_id), ...line })), more: lines.length > limit };
}

/** A user's purchases, newest first. "Checkout closed" failures show as cancelled; `created` ones never finished. */
export async function purchaseHistory(userId: string, limit = 100) {
  const purchases = await Subscription.find({ userId }).sort({ createdAt: -1 }).limit(limit).lean();
  return purchases.map(purchase => ({
    id: String(purchase._id), createdAt: purchase.createdAt, paidAt: purchase.paidAt,
    plan: { name: purchase.plan?.name ?? 'Credit pack', credits: purchase.plan?.credits ?? 0, price: purchase.plan?.price ?? 0 },
    status: purchase.status === 'failed' && purchase.failureReason === 'Checkout closed' ? 'cancelled'
      : purchase.status === 'created' ? 'incomplete' : purchase.status,
    reason: purchase.status === 'failed' && purchase.failureReason !== 'Checkout closed' ? purchase.failureReason : null,
    orderId: purchase.gatewayOrderId ?? null, paymentId: purchase.gatewayPaymentId ?? purchase.reference ?? null,
    creditsGiven: purchase.creditsGiven, test: purchase.mode === 'test',
  }));
}

interface Movement {
  userId: string;
  change: number;
  reason: CreditReason;
  key: string;
  reelId?: string;
  subscriptionId?: string;
  note?: string;
}

/**
 * Changes a balance and writes its ledger line together. A use (negative change) only goes through when the balance covers it.
 * Returns false when the key was already used (a retry, a double click, a repeated webhook): nothing changes then.
 * `inside` runs extra writes in the same transaction (marking a purchase paid).
 */
export async function moveCredits(movement: Movement, inside?: (session: ClientSession) => Promise<void>): Promise<boolean> {
  const change = round(movement.change);
  const session = await mongoose.startSession();
  try {
    let applied = false;
    await session.withTransaction(async () => {
      applied = false;
      if (await CreditLedger.exists({ key: movement.key }).session(session)) return;
      const filter = change < 0 ? { _id: movement.userId, isActive: true, credits: { $gte: -change } } : { _id: movement.userId, isActive: true };
      const user = await StudioUser.findOneAndUpdate(filter, { $inc: { credits: change } }, { session, returnDocument: 'after' });
      if (!user) {
        const current = await StudioUser.findById(movement.userId, { credits: 1 }).session(session).lean();
        throw current ? new NotEnoughCredits(-change, round(current.credits ?? 0)) : new Error('Account not found.');
      }
      await CreditLedger.create([{
        userId: movement.userId, change, reason: movement.reason, key: movement.key,
        reelId: movement.reelId ?? null, subscriptionId: movement.subscriptionId ?? null,
        balanceAfter: round(user.credits ?? 0), note: movement.note ?? null,
      }], { session });
      if (inside) await inside(session);
      applied = true;
    });
    return applied;
  } catch (error) {
    if (isDuplicate(error)) return false;
    throw error;
  } finally {
    await session.endSession();
  }
}

/** Gives a new account its free trial credits, once. */
export async function grantTrial(userId: string) {
  if (TRIAL_CREDITS > 0) await moveCredits({ userId, change: TRIAL_CREDITS, reason: 'trial', key: `trial:${userId}`, note: 'Free trial' });
}
/** Once per admin account (unique key): the owner's working credits. */
export async function grantAdminCredits(userId: string) {
  if (ADMIN_CREDITS > 0) await moveCredits({ userId, change: ADMIN_CREDITS, reason: 'admin', key: `admin-grant:${userId}`, note: 'Owner account credits' });
}

/** Marks a purchase paid and adds its credits, once (call it only for a payment Cashfree confirmed). */
export async function completePurchase(subscriptionId: string, gatewayPaymentId: string) {
  const subscription = await Subscription.findById(subscriptionId).lean();
  const plan = subscription?.plan;
  if (!subscription || !plan) throw new Error('Purchase not found.');
  return moveCredits({
    userId: subscription.userId, change: plan.credits, reason: 'purchase', key: `purchase:${subscriptionId}`,
    subscriptionId, note: `${plan.name} · ₹${plan.price}`,
  }, async session => {
    await Subscription.updateOne({ _id: subscriptionId }, {
      $set: { status: 'paid', gatewayPaymentId, creditsGiven: plan.credits, paidAt: new Date(), failureReason: null },
    }, { session });
  });
}

/**
 * Whether a reel rendered now carries the DYC Studio watermark: only until the account's first paid pack.
 * Buying any pack clears it for every reel rendered after that, including ones made with the free credits.
 * Sandbox purchases count only outside production; gifted credits don't count; the owner never gets one.
 */
export async function needsWatermark(userId: string): Promise<boolean> {
  const paid = { userId, status: 'paid' as const, ...(process.env.NODE_ENV === 'production' ? { mode: { $ne: 'test' as const } } : {}) };
  if (await Subscription.exists(paid)) return false;
  return !(await StudioUser.exists({ _id: userId, role: 'admin' }));
}

/** New reels one account can start in an Indian day. */
export const DAILY_REELS = Number(process.env.DAILY_REEL_LIMIT ?? 10);
if (!Number.isInteger(DAILY_REELS) || DAILY_REELS < 1) throw new Error('DAILY_REEL_LIMIT must be a whole number, 1 or more.');

export class DailyReelLimit extends Error {
  constructor() { super(`You've made ${DAILY_REELS} reels today, which is the daily limit. You can start new ones after midnight; reels you already started can still be finished.`); }
}

const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
export const istDayStart = (now = Date.now()) => new Date(Math.floor((now + IST_MS) / DAY_MS) * DAY_MS - IST_MS);

/** Reels started today whose credit was not put back (one that failed to write doesn't use up the day). */
export async function reelsToday(userId: string, now = Date.now()): Promise<number> {
  const lines = await CreditLedger.find({ userId, reason: 'reel', createdAt: { $gte: istDayStart(now) } }, { key: 1 }).lean();
  // "reel:<id>:again:…" is an older reel being finished, not a new one.
  const keys = lines.map(line => line.key).filter(key => !key.includes(':again:'));
  return keys.length - (keys.length ? await CreditLedger.countDocuments({ key: { $in: keys.map(key => `refund:${key}`) } }) : 0);
}

/** Puts back a charge after a failure on our side, once. */
export async function refundCredits(userId: string, chargeKey: string, note: string) {
  const charge = await CreditLedger.findOne({ key: chargeKey, userId }).lean();
  if (!charge || charge.change >= 0) return false;
  return moveCredits({ userId, change: -charge.change, reason: 'refund', key: `refund:${chargeKey}`, reelId: charge.reelId ?? undefined, note });
}

type Locals = { locals: Record<string, any> };

/** Charges for a new reel, within the daily limit (the owner has none). */
export async function chargeNewReel(res: Locals, reelId: string) {
  if (!res.locals.studioOwner && await reelsToday(String(res.locals.studioUserId)) >= DAILY_REELS) throw new DailyReelLimit();
  return chargeAccount(res, creditCost.reel, 'reel', `reel:${reelId}`, reelId);
}

/**
 * Charges the signed-in account for one action and returns the charge key (for a refund on failure),
 * or null when nothing was charged: admin accounts are free, and a key already charged is not charged again.
 */
export async function chargeAccount(res: Locals, cost: number, reason: CreditReason, key: string, reelId?: string) {
  if (cost <= 0) return null;
  const applied = await moveCredits({ userId: String(res.locals.studioUserId), change: -cost, reason, key, reelId });
  return applied ? key : null;
}

export async function refundAccount(res: Locals, chargeKey: string | null, note: string) {
  if (!chargeKey) return;
  try { await refundCredits(String(res.locals.studioUserId), chargeKey, note); }
  catch (error) { console.error(`[Credits] Refund failed for ${chargeKey}:`, error); }
}
