// Users: the list, one user's page, and the admin actions (give or remove credits, record a manual sale, block).
import mongoose, { Types } from 'mongoose';
import { z } from 'zod';
import { creditHistory, moveCredits, Subscription } from '../../src/modules/accounts/credits.js';
import { savedPhoneOf, UserPhone } from '../../src/modules/accounts/phones.js';
import { Plan } from '../../src/modules/accounts/plans.js';
import { StudioUser } from '../../src/modules/accounts/users.js';
import { InstagramAccount, InstagramPost } from '../../src/modules/instagram/instagram-store.js';

const reels = () => mongoose.connection.db!.collection('videos');
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fullName = (user: { firstName?: string | null; lastName?: string | null }) => [user.firstName, user.lastName].filter(Boolean).join(' ') || null;

export class AdminInputError extends Error {}

export const listQuery = z.object({
  q: z.string().trim().max(100).optional().default(''),
  filter: z.enum(['all', 'paying', 'blocked']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
  /** joined: newest first (the default). reels / spent: sorted across every matching user, not just one page. */
  sort: z.enum(['joined', 'reels', 'spent']).optional().default('joined'),
  dir: z.enum(['asc', 'desc']).optional().default('desc'),
});

/** Adds _sortKey (reel count or total paid) to each user, for sorting by a column that lives in another collection. */
const sortKeyStages = (sort: 'reels' | 'spent') => sort === 'reels'
  ? [{ $lookup: { from: 'videos', let: { uid: '$_id' }, as: '_sortRows', pipeline: [
      { $match: { $expr: { $eq: ['$userId', '$$uid'] }, deletedAt: { $exists: false } } }, { $count: 'value' }] } }]
  : [{ $lookup: { from: Subscription.collection.name, let: { uid: { $toString: '$_id' } }, as: '_sortRows', pipeline: [
      { $match: { $expr: { $eq: ['$userId', '$$uid'] }, status: 'paid', mode: { $ne: 'test' } } }, { $group: { _id: null, value: { $sum: '$plan.price' } } }] } }];

export async function listUsers(input: z.infer<typeof listQuery>, pageSize = 25) {
  const match: Record<string, unknown> = {};
  if (input.q) {
    const words = new RegExp(escapeRegex(input.q), 'i');
    const phoneMatches = await UserPhone.find({ phone: words }, { userId: 1 }).lean<{ userId: string }[]>();
    const phoneUserIds = phoneMatches.map(row => row.userId).filter(id => Types.ObjectId.isValid(id)).map(id => new Types.ObjectId(id));
    match.$or = [{ email: words }, { firstName: words }, { lastName: words }, { mobile: words },
      ...(phoneUserIds.length ? [{ _id: { $in: phoneUserIds } }] : []),
      ...(Types.ObjectId.isValid(input.q) ? [{ _id: new Types.ObjectId(input.q) }] : [])];
  }
  if (input.filter === 'blocked') match.isActive = false;
  if (input.filter === 'paying') {
    const paying = await Subscription.distinct('userId', { status: 'paid' as const, mode: { $ne: 'test' as const } });
    match._id = { $in: paying.filter(id => Types.ObjectId.isValid(id)).map(id => new Types.ObjectId(id)) };
  }
  const [total, users] = await Promise.all([
    StudioUser.countDocuments(match),
    input.sort === 'joined'
      ? StudioUser.find(match).sort({ createdAt: input.dir === 'asc' ? 1 : -1 }).skip((input.page - 1) * pageSize).limit(pageSize).lean()
      : StudioUser.aggregate([
        { $match: match }, ...sortKeyStages(input.sort),
        { $addFields: { _sortKey: { $ifNull: [{ $arrayElemAt: ['$_sortRows.value', 0] }, 0] } } },
        { $sort: { _sortKey: input.dir === 'asc' ? 1 : -1, createdAt: -1, _id: 1 } },
        { $skip: (input.page - 1) * pageSize }, { $limit: pageSize }, { $project: { _sortRows: 0, _sortKey: 0 } },
      ]) as Promise<any[]>,
  ]);
  const ids = users.map(user => user._id as Types.ObjectId);
  const textIds = ids.map(String);
  const [reelCounts, spent, instagram, phones] = await Promise.all([
    reels().aggregate([{ $match: { userId: { $in: ids }, deletedAt: { $exists: false } } }, { $group: { _id: '$userId', count: { $sum: 1 } } }]).toArray(),
    Subscription.aggregate([{ $match: { userId: { $in: textIds }, status: 'paid', mode: { $ne: 'test' } } }, { $group: { _id: '$userId', total: { $sum: '$plan.price' } } }]),
    InstagramAccount.find({ userId: { $in: textIds } }, { userId: 1, username: 1 }).lean(),
    UserPhone.find({ userId: { $in: textIds } }, { userId: 1, phone: 1 }).lean<{ userId: string; phone: string }[]>(),
  ]);
  const reelsBy = new Map(reelCounts.map(row => [String(row._id), row.count as number]));
  const spentBy = new Map(spent.map(row => [String(row._id), row.total as number]));
  const igBy = new Map(instagram.map(account => [account.userId, account.username]));
  const phoneBy = new Map(phones.map(row => [row.userId, row.phone]));
  return {
    total, page: input.page, pages: Math.max(1, Math.ceil(total / pageSize)),
    users: users.map(user => {
      const id = String(user._id);
      return {
        id, name: fullName(user), email: user.email, mobile: user.mobile ?? phoneBy.get(id) ?? null, credits: user.credits ?? 0,
        reels: reelsBy.get(id) ?? 0, spent: spentBy.get(id) ?? 0, instagram: igBy.get(id) ?? null,
        blocked: user.isActive === false, owner: user.role === 'admin', joinedAt: user.createdAt,
      };
    }),
  };
}

export async function userDetail(id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  const user = await StudioUser.findById(id).lean();
  if (!user) return null;
  const objectId = user._id as Types.ObjectId;
  const [history, purchases, reelRows, reelCount, account, posts, savedPhone] = await Promise.all([
    creditHistory(id, 50),
    Subscription.find({ userId: id }).sort({ createdAt: -1 }).limit(100).lean(),
    reels().find({ userId: objectId, deletedAt: { $exists: false } }, {
      projection: { 'summary.title': 1, 'summary.stage': 1, 'summary.hasVideo': 1, 'summary.genre': 1, 'session.createdAt': 1, updatedAt: 1 },
    }).sort({ updatedAt: -1 }).limit(30).toArray(),
    reels().countDocuments({ userId: objectId, deletedAt: { $exists: false } }),
    InstagramAccount.findOne({ userId: id }, { username: 1, status: 1, connectedAt: 1 }).lean(),
    InstagramPost.aggregate([{ $match: { userId: id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    savedPhoneOf(id),
  ]);
  const postsBy = Object.fromEntries(posts.map(row => [row._id, row.count]));
  return {
    user: {
      id, name: fullName(user), email: user.email, mobile: user.mobile ?? savedPhone, credits: user.credits ?? 0,
      blocked: user.isActive === false, owner: user.role === 'admin', joinedAt: user.createdAt,
    },
    spent: purchases.filter(p => p.status === 'paid' && p.mode !== 'test').reduce((sum, p) => sum + (p.plan?.price ?? 0), 0),
    reels: { total: reelCount, latest: reelRows.map(row => ({
      id: String(row._id), title: row.summary?.title ?? 'Untitled reel', stage: row.summary?.stage ?? null,
      hasVideo: Boolean(row.summary?.hasVideo), createdAt: row.session?.createdAt ?? row.updatedAt,
    })) },
    history: history.lines,
    payments: purchases.map(p => ({
      id: String(p._id), source: p.source === 'manual' ? 'manual' : 'online', test: p.mode === 'test', status: p.status, plan: p.plan?.name ?? 'Credit pack',
      credits: p.plan?.credits ?? 0, amount: p.plan?.price ?? 0,
      method: p.source === 'manual' ? p.method ?? 'Other' : 'Online payment',
      reference: p.gatewayPaymentId ?? p.reference ?? null, orderId: p.gatewayOrderId ?? null, note: p.note ?? null,
      failureReason: p.failureReason ?? null, createdAt: p.createdAt, paidAt: p.paidAt,
    })),
    instagram: account ? { username: account.username, status: account.status, connectedAt: account.connectedAt,
      published: postsBy.published ?? 0, scheduled: (postsBy.scheduled ?? 0) + (postsBy.processing ?? 0), failed: postsBy.failed ?? 0 } : null,
  };
}

// ---------- Actions ----------

/** Shown to the user in their credit history, so the wording is theirs; the admin's own note goes to the audit log. */
export const creditReasons = {
  gift: 'Gift from DYC Studio',
  compensation: 'Compensation from DYC Studio',
  promotion: 'Promotional credits',
  correction: 'Balance correction',
} as const;

const credits = z.number({ error: 'Enter the number of credits.' }).positive('Credits must be more than 0.').max(100_000, 'That is too many credits.')
  .refine(value => Math.abs(value * 4 - Math.round(value * 4)) < 1e-9, 'Use whole credits or quarters (0.25).');
const requestId = z.string().uuid();

export const creditInput = z.object({
  direction: z.enum(['add', 'remove']),
  credits,
  reason: z.enum(Object.keys(creditReasons) as [keyof typeof creditReasons, ...(keyof typeof creditReasons)[]]),
  note: z.string().trim().max(300).optional().default(''),
  requestId,
});

export async function changeCredits(userId: string, input: z.infer<typeof creditInput>) {
  const user = await StudioUser.findById(userId, { isActive: 1, credits: 1 }).lean();
  if (!user) throw new AdminInputError('User not found.');
  if (user.isActive === false) throw new AdminInputError('Unblock this user first.');
  const change = input.direction === 'add' ? input.credits : -input.credits;
  if (change < 0 && (user.credits ?? 0) < -change) throw new AdminInputError(`They have only ${user.credits ?? 0} credits.`);
  const applied = await moveCredits({ userId, change, reason: 'admin', key: `admin-credit:${input.requestId}`, note: creditReasons[input.reason] });
  return { applied, change };
}

export const saleMethods = ['UPI', 'Bank transfer', 'Cash', 'Other'] as const;

export const saleInput = z.object({
  /** A plan id, or "custom" for a deal with its own credits and amount. */
  planId: z.string().min(1),
  credits,
  amount: z.number({ error: 'Enter the amount received.' }).min(0, 'The amount can’t be negative.').max(10_000_000),
  method: z.enum(saleMethods, { error: 'Choose how they paid.' }),
  reference: z.string().trim().max(100).optional().default(''),
  note: z.string().trim().max(300).optional().default(''),
  requestId,
});

/** Records a sale paid outside the payment gateway: a paid purchase (counts in revenue) and its credits, in one transaction. */
export async function recordSale(userId: string, input: z.infer<typeof saleInput>) {
  const user = await StudioUser.findById(userId, { isActive: 1 }).lean();
  if (!user) throw new AdminInputError('User not found.');
  if (user.isActive === false) throw new AdminInputError('Unblock this user first.');
  let name = 'Custom pack';
  if (input.planId !== 'custom') {
    const plan = Types.ObjectId.isValid(input.planId) ? await Plan.findById(input.planId, { name: 1 }).lean() : null;
    if (!plan) throw new AdminInputError('That plan no longer exists.');
    name = plan.name;
  }
  const subscriptionId = new Types.ObjectId();
  const now = new Date();
  const applied = await moveCredits({
    userId, change: input.credits, reason: 'purchase', key: `purchase:${subscriptionId}`,
    subscriptionId: String(subscriptionId), note: `${name} · ₹${input.amount}`,
  }, async session => {
    await Subscription.create([{
      _id: subscriptionId, userId, plan: { planId: input.planId, name, price: input.amount, credits: input.credits },
      status: 'paid', source: 'manual', method: input.method, reference: input.reference || null, note: input.note || null,
      requestId: input.requestId, creditsGiven: input.credits, paidAt: now,
    }], { session });
  });
  return { applied, subscriptionId: String(subscriptionId), name };
}

export async function setBlocked(userId: string, blocked: boolean) {
  const user = await StudioUser.findById(userId, { role: 1, isActive: 1 }).lean();
  if (!user) throw new AdminInputError('User not found.');
  if (user.role === 'admin') throw new AdminInputError('You can’t block your own account.');
  await StudioUser.updateOne({ _id: userId }, { $set: { isActive: !blocked } });
  return { before: user.isActive !== false ? 'active' : 'blocked', after: blocked ? 'blocked' : 'active' };
}
