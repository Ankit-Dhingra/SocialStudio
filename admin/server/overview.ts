// Overview numbers. Your own (owner) account is left out everywhere, so tests and the admin credit grant don't count.
import { todaysAlert } from './cost-alert.js';
import mongoose, { Types } from 'mongoose';
import { CreditLedger, Subscription } from '../../src/modules/accounts/credits.js';
import { StudioUser } from '../../src/modules/accounts/users.js';
import { ContactMessage } from '../../src/modules/contact/contact.routes.js';
import { PlanJob } from '../../src/modules/kit/plan-queue.js';
import { paymentStatus } from '../../src/modules/payments/cashfree.js';
import { RenderJob } from '../../src/modules/render/render-queue.js';

const IST = 330 * 60_000;

/** Midnight in India (IST) for the day of `now`, and the first of its month. */
export function istBoundaries(now: Date) {
  const local = new Date(now.getTime() + IST);
  const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - IST);
  const month = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - IST);
  return { day, week: new Date(day.getTime() - 6 * 86_400_000), month };
}

/** 'off' when the current mode has no keys, otherwise 'test' or 'live'. */
export const paymentsMode = (status: { mode: 'test' | 'live'; enabled: boolean }) => (status.enabled ? status.mode : 'off');

const sumBy = (rows: { _id: string; total: number }[]) => Object.fromEntries(rows.map(row => [row._id, row.total]));

export async function adminOverview(now = new Date()) {
  const { day, week, month } = istBoundaries(now);
  const owners = await StudioUser.find({ role: 'admin' }, { _id: 1 }).lean();
  const ownerIds = owners.map(user => String(user._id));
  const customer = { role: { $ne: 'admin' as const } };
  // Test-mode (sandbox) payments are not real money, so they stay out of revenue.
  const paid = { status: 'paid' as const, userId: { $nin: ownerIds }, mode: { $ne: 'test' as const } };
  const reels = mongoose.connection.db!.collection('videos');
  const reelFilter = { deletedAt: { $exists: false }, userId: { $nin: owners.map(user => user._id as Types.ObjectId) } };

  const [users, newToday, newWeek, blocked, payingIds, revenue, ledger, owed, reelStats, planning, rendering, newMessages, recentUsers, recentPayments] = await Promise.all([
    StudioUser.countDocuments(customer),
    StudioUser.countDocuments({ ...customer, createdAt: { $gte: day } }),
    StudioUser.countDocuments({ ...customer, createdAt: { $gte: week } }),
    StudioUser.countDocuments({ ...customer, isActive: false }),
    Subscription.distinct('userId', paid),
    Subscription.aggregate([{ $match: paid }, { $group: {
      _id: null,
      all: { $sum: '$plan.price' }, count: { $sum: 1 },
      month: { $sum: { $cond: [{ $gte: ['$paidAt', month] }, '$plan.price', 0] } },
      monthCount: { $sum: { $cond: [{ $gte: ['$paidAt', month] }, 1, 0] } },
      today: { $sum: { $cond: [{ $gte: ['$paidAt', day] }, '$plan.price', 0] } },
    } }]),
    CreditLedger.aggregate([{ $match: { userId: { $nin: ownerIds } } }, { $group: { _id: '$reason', total: { $sum: '$change' } } }]),
    StudioUser.aggregate([{ $match: customer }, { $group: { _id: null, total: { $sum: '$credits' } } }]),
    reels.aggregate([{ $match: reelFilter }, { $group: {
      _id: null, created: { $sum: 1 },
      finished: { $sum: { $cond: ['$summary.hasVideo', 1, 0] } },
      today: { $sum: { $cond: [{ $gte: ['$session.createdAt', day.getTime()] }, 1, 0] } },
      failed: { $sum: { $cond: [{ $eq: ['$summary.stage', 'render-failed'] }, 1, 0] } },
      refunded: { $sum: { $cond: ['$summary.refunded', 1, 0] } },
    } }]).toArray(),
    PlanJob.countDocuments({ status: { $in: ['queued', 'planning'] } }),
    RenderJob.countDocuments({ status: { $in: ['queued', 'rendering'] } }),
    ContactMessage.countDocuments({ status: 'new' }),
    StudioUser.find(customer, { email: 1, firstName: 1, lastName: 1, credits: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(5).lean(),
    Subscription.find(paid, { userId: 1, plan: 1, paidAt: 1 }).sort({ paidAt: -1 }).limit(5).lean(),
  ]);

  const byReason = sumBy(ledger as { _id: string; total: number }[]);
  const used = -['reel', 'image', 'plan', 'render'].reduce((sum, reason) => sum + (byReason[reason] ?? 0), 0) - (byReason.refund ?? 0);
  const money = revenue[0] ?? { all: 0, count: 0, month: 0, monthCount: 0, today: 0 };
  const reel = reelStats[0] ?? { created: 0, finished: 0, today: 0, failed: 0, refunded: 0 };
  const emails = new Map((await StudioUser.find({ _id: { $in: recentPayments.map(p => p.userId) } }, { email: 1 }).lean())
    .map(user => [String(user._id), user.email]));

  return {
    paymentsMode: paymentsMode(await paymentStatus()),
    costAlert: await todaysAlert(now),
    users: { total: users, newToday, newWeek, paying: payingIds.length, blocked },
    revenue: { today: money.today, month: money.month, monthPayments: money.monthCount, all: money.all, payments: money.count },
    reels: { created: reel.created, finished: reel.finished, today: reel.today, failed: reel.failed, refunded: reel.refunded, planning, rendering },
    credits: { sold: byReason.purchase ?? 0, free: (byReason.trial ?? 0) + (byReason.admin ?? 0), used: Math.round(used * 100) / 100, owed: owed[0]?.total ?? 0 },
    contact: { new: newMessages },
    recentUsers: recentUsers.map(user => ({
      id: String(user._id), email: user.email, name: [user.firstName, user.lastName].filter(Boolean).join(' ') || null,
      credits: user.credits, joinedAt: user.createdAt,
    })),
    recentPayments: recentPayments.map(payment => ({
      id: String(payment._id), email: emails.get(payment.userId) ?? null, plan: payment.plan?.name ?? null, amount: payment.plan?.price ?? 0, paidAt: payment.paidAt,
    })),
  };
}
