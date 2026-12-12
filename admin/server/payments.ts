// Payments: every purchase (Razorpay and manual), filtered by date, status, source and search, with totals and a CSV export.
import { Types } from 'mongoose';
import { z } from 'zod';
import { Subscription } from '../../src/modules/accounts/credits.js';
import { StudioUser } from '../../src/modules/accounts/users.js';
import { istBoundaries } from './overview.js';

const IST = 330 * 60_000;
const DAY = 86_400_000;
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-31.');

export const paymentsQuery = z.object({
  range: z.enum(['today', '7d', 'month', 'lastmonth', 'all', 'custom']).optional().default('month'),
  from: isoDay.optional(),
  to: isoDay.optional(),
  status: z.enum(['all', 'paid', 'failed', 'incomplete']).optional().default('all'),
  source: z.enum(['all', 'razorpay', 'manual']).optional().default('all'),
  q: z.string().trim().max(100).optional().default(''),
  /** Your own (owner) purchases are left out unless this is "1". */
  mine: z.enum(['0', '1']).optional().default('0'),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});
export type PaymentsQuery = z.infer<typeof paymentsQuery>;

/** Start (inclusive) and end (exclusive) of the chosen range, in Indian days. */
export function rangeOf(query: Pick<PaymentsQuery, 'range' | 'from' | 'to'>, now = new Date()): { start: Date | null; end: Date | null } {
  const { day, week, month } = istBoundaries(now);
  const istDay = (text: string) => new Date(Date.parse(`${text}T00:00:00Z`) - IST);
  switch (query.range) {
    case 'today': return { start: day, end: null };
    case '7d': return { start: week, end: null };
    case 'month': return { start: month, end: null };
    case 'lastmonth': {
      const local = new Date(month.getTime() + IST);
      return { start: new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1) - IST), end: month };
    }
    case 'custom': return {
      start: query.from ? istDay(query.from) : null,
      end: query.to ? new Date(istDay(query.to).getTime() + DAY) : null,
    };
    default: return { start: null, end: null };
  }
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function filterOf(query: PaymentsQuery, now = new Date()) {
  const and: Record<string, unknown>[] = [];
  const { start, end } = rangeOf(query, now);
  if (start || end) {
    const span = { ...(start ? { $gte: start } : {}), ...(end ? { $lt: end } : {}) };
    // A paid purchase counts on the day it was paid; others on the day they were started.
    and.push({ $or: [{ status: 'paid', paidAt: span }, { status: { $ne: 'paid' }, createdAt: span }] });
  }
  if (query.status === 'paid') and.push({ status: 'paid' });
  if (query.status === 'failed') and.push({ status: 'failed' });
  if (query.status === 'incomplete') and.push({ status: 'created' });
  if (query.source === 'manual') and.push({ source: 'manual' });
  if (query.source === 'razorpay') and.push({ source: { $ne: 'manual' } });
  if (query.mine !== '1') {
    const owners = await StudioUser.find({ role: 'admin' }, { _id: 1 }).lean();
    and.push({ userId: { $nin: owners.map(user => String(user._id)) } });
  }
  if (query.q) {
    const words = new RegExp(escapeRegex(query.q), 'i');
    const users = await StudioUser.find({ $or: [{ email: words }, { firstName: words }, { lastName: words }] }, { _id: 1 }).limit(500).lean();
    and.push({ $or: [
      { userId: { $in: users.map(user => String(user._id)) } }, { reference: words }, { razorpayOrderId: words },
      { razorpayPaymentId: words }, { 'plan.name': words },
      ...(Types.ObjectId.isValid(query.q) ? [{ _id: new Types.ObjectId(query.q) }] : []),
    ] });
  }
  return and.length ? { $and: and } : {};
}

const statusOf = (p: { status: string; failureReason?: string | null }) =>
  p.status === 'created' ? 'incomplete' : p.status === 'failed' && p.failureReason === 'Checkout closed' ? 'cancelled' : p.status;

async function rowsFor(filter: object, skip: number, limit: number) {
  // Newest first by the date shown: when it was paid, or when it was started if it never was.
  const payments: any[] = await Subscription.aggregate([
    { $match: filter }, { $addFields: { shownAt: { $ifNull: ['$paidAt', '$createdAt'] } } },
    { $sort: { shownAt: -1, _id: -1 } }, { $skip: skip }, { $limit: limit },
  ]);
  const ids = [...new Set(payments.map(p => p.userId))].filter(id => Types.ObjectId.isValid(id));
  const users = new Map((await StudioUser.find({ _id: { $in: ids } }, { email: 1, firstName: 1, lastName: 1 }).lean())
    .map(user => [String(user._id), user]));
  return payments.map(p => {
    const user = users.get(p.userId);
    return {
      id: String(p._id), date: p.paidAt ?? p.createdAt, status: statusOf(p), source: p.source === 'manual' ? 'manual' : 'razorpay',
      method: p.source === 'manual' ? p.method ?? 'Other' : 'Razorpay',
      user: { id: p.userId, email: user?.email ?? null, name: user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || null : null },
      plan: p.plan?.name ?? 'Credit pack', credits: p.plan?.credits ?? 0, amount: p.plan?.price ?? 0,
      reference: p.razorpayPaymentId ?? p.reference ?? null, orderId: p.razorpayOrderId ?? null,
      failureReason: p.status === 'failed' ? p.failureReason ?? null : null, note: p.note ?? null,
    };
  });
}

export async function listPayments(query: PaymentsQuery, pageSize = 50, now = new Date()) {
  const filter = await filterOf(query, now);
  const [total, sums, rows] = await Promise.all([
    Subscription.countDocuments(filter),
    Subscription.aggregate([{ $match: filter }, { $group: {
      _id: null,
      paid: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$plan.price', 0] } },
      paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
      manual: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'paid'] }, { $eq: ['$source', 'manual'] }] }, '$plan.price', 0] } },
      manualCount: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'paid'] }, { $eq: ['$source', 'manual'] }] }, 1, 0] } },
      credits: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$plan.credits', 0] } },
      failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
      incomplete: { $sum: { $cond: [{ $eq: ['$status', 'created'] }, 1, 0] } },
    } }]),
    rowsFor(filter, (query.page - 1) * pageSize, pageSize),
  ]);
  const sum = sums[0] ?? { paid: 0, paidCount: 0, manual: 0, manualCount: 0, credits: 0, failed: 0, incomplete: 0 };
  const { start, end } = rangeOf(query, now);
  return {
    total, page: query.page, pages: Math.max(1, Math.ceil(total / pageSize)),
    range: { start, end: end ? new Date(end.getTime() - 1) : null },
    totals: {
      paid: sum.paid, paidCount: sum.paidCount, razorpay: sum.paid - sum.manual, razorpayCount: sum.paidCount - sum.manualCount,
      manual: sum.manual, manualCount: sum.manualCount, credits: sum.credits, failed: sum.failed, incomplete: sum.incomplete,
    },
    payments: rows,
  };
}

/** One CSV cell: quoted, and text that a spreadsheet would run as a formula is made plain. */
export function csvCell(value: unknown) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const istText = (date: Date | null) => date
  ? new Date(date.getTime() + IST).toISOString().slice(0, 16).replace('T', ' ')
  : '';

export async function paymentsCsv(query: PaymentsQuery, limit = 10_000) {
  const rows = await rowsFor(await filterOf(query), 0, limit);
  const head = ['Date (IST)', 'Status', 'Source', 'Paid by', 'Email', 'Name', 'Pack', 'Credits', 'Amount (INR)', 'Payment id / reference', 'Order id', 'Failure reason', 'Note', 'Purchase id'];
  const lines = rows.map(row => [
    istText(row.date ? new Date(row.date) : null), row.status, row.source, row.method, row.user.email, row.user.name, row.plan, row.credits, row.amount,
    row.reference, row.orderId, row.failureReason, row.note, row.id,
  ].map(csvCell).join(','));
  return `﻿${head.map(csvCell).join(',')}\r\n${lines.join('\r\n')}\r\n`;
}
