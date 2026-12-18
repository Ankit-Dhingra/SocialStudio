// API usage: calls to the paid AI services (recorded by src/modules/usage/api-meter.ts) with their cost, worked out from the
// prices entered here. Cost is calculated when shown, so prices entered later also price older calls.
// Not counted: the server, rendering and storage (R2 storage has its own page: Admin → Cloudflare).
import mongoose, { Schema, Types } from 'mongoose';
import { z } from 'zod';
import { activePlans } from '../../src/modules/accounts/plans.js';
import { StudioUser } from '../../src/modules/accounts/users.js';
import { ApiCall } from '../../src/modules/usage/api-meter.js';
import { rangeOf } from './payments.js';

const IST_OFFSET = '+05:30';
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-31.');

// ---------- Prices ----------

const kinds = ['text', 'voice', 'transliterate', 'transcribe', 'image'] as const;
type Kind = typeof kinds[number];
const money = z.number().min(0, 'A price can’t be negative.').max(1_000_000).nullable();

export const priceInput = z.object({
  usdToInr: z.number().min(1, 'Enter the dollar rate in rupees.').max(1000).nullable(),
  rows: z.array(z.object({
    provider: z.string().trim().min(1).max(40),
    kind: z.enum(kinds),
    model: z.string().trim().min(1).max(120),
    currency: z.enum(['INR', 'USD']),
    /** Per 1M input / output tokens (text). */
    input: money, output: money,
    /** Per 10,000 characters (voice, transliterate). */
    characters: money,
    /** Per hour of audio (transcribe). */
    hours: money,
    /** Per picture (image). */
    image: money,
  })).max(100),
});
export type PriceList = z.infer<typeof priceInput>;
export type PriceRow = PriceList['rows'][number];

const priceSchema = new Schema({ _id: { type: String, default: 'prices' }, usdToInr: { type: Number, default: null }, rows: { type: Array, default: [] } },
  { timestamps: true, versionKey: false, collection: 'api_prices' });
export const ApiPrices = mongoose.models.ApiPrices ?? mongoose.model('ApiPrices', priceSchema);

/** The services this studio is set up to use (from .env, with the code's defaults), so prices can be entered before any call. */
export function configuredModels(env = process.env): Array<Pick<PriceRow, 'provider' | 'kind' | 'model'>> {
  const rows: Array<Pick<PriceRow, 'provider' | 'kind' | 'model'>> = [
    { provider: 'openai', kind: 'text', model: env.SCRIPT_MODEL || 'gpt-6.1-terra' },
    { provider: 'openai', kind: 'text', model: env.OUTLINE_MODEL || 'gpt-6.1-terra' },
    { provider: 'openai', kind: 'text', model: env.BEAT_MODEL || 'gpt-6-luna' },
    { provider: 'openai', kind: 'text', model: env.MODERATION_MODEL || 'gpt-6-luna' },
    { provider: 'groq', kind: 'text', model: env.GROQ_MODEL || 'qwen/qwen3.8-27b' },
    { provider: 'groq', kind: 'text', model: env.REEL_KIT_DIRECTOR_MODEL || 'openai/gpt-oss-120b' },
    { provider: 'groq', kind: 'transcribe', model: 'whisper-large-v3' },
    { provider: 'sarvam', kind: 'voice', model: env.SARVAM_MODEL || 'bulbul:v4-flash' },
    { provider: 'sarvam', kind: 'transliterate', model: 'transliterate' },
    { provider: 'cloudflare', kind: 'image', model: env.REEL_KIT_IMAGE_MODEL?.trim() || '@cf/black-forest-labs/flux-2-klein-9b' },
    ...(env.IMAGE_PROVIDER?.trim().toLowerCase() === 'openai' || env.OPENAI_IMAGE_MODEL?.trim()
      ? [{ provider: 'openai', kind: 'image' as const, model: env.OPENAI_IMAGE_MODEL?.trim() || 'gpt-image-2.6-flare' }]
      : []),
  ];
  const seen = new Set<string>();
  return rows.filter(row => {
    const key = keyOf(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const keyOf = (row: { provider: string; kind: string; model: string }) => `${row.provider}|${row.kind}|${row.model}`;
const blankRow = (row: Pick<PriceRow, 'provider' | 'kind' | 'model'>): PriceRow => ({
  ...row, currency: row.provider === 'sarvam' ? 'INR' : 'USD', input: null, output: null, characters: null, hours: null, image: null,
});

async function savedPrices(): Promise<PriceList> {
  const doc: any = await ApiPrices.findById('prices').lean();
  return { usdToInr: doc?.usdToInr ?? null, rows: doc?.rows ?? [] };
}

/** Saved prices plus a blank row for every configured or used service that has none yet. */
export async function getPrices() {
  const [saved, used] = await Promise.all([
    savedPrices(),
    ApiCall.aggregate([{ $group: { _id: { provider: '$provider', kind: '$kind', model: '$model' }, calls: { $sum: 1 }, last: { $max: '$at' } } }]),
  ]);
  const rows = new Map(saved.rows.map(row => [keyOf(row), row]));
  for (const row of configuredModels()) if (!rows.has(keyOf(row))) rows.set(keyOf(row), blankRow(row));
  for (const { _id } of used) if (!rows.has(keyOf(_id))) rows.set(keyOf(_id), blankRow(_id));
  const usage = new Map(used.map((item: any) => [keyOf(item._id), { calls: item.calls, lastAt: item.last }]));
  return {
    usdToInr: saved.usdToInr,
    rows: [...rows.values()].map(row => ({ ...row, calls: usage.get(keyOf(row))?.calls ?? 0, lastAt: usage.get(keyOf(row))?.lastAt ?? null }))
      .sort((a, b) => a.provider.localeCompare(b.provider) || kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.model.localeCompare(b.model)),
  };
}

export async function savePrices(input: PriceList) {
  const before = await savedPrices();
  await ApiPrices.updateOne({ _id: 'prices' }, { $set: input }, { upsert: true });
  return { before, after: input };
}

// ---------- Cost ----------

type Units = { calls: number; failed: number; inputTokens: number; outputTokens: number; characters: number; seconds: number; images: number };

/** Rupee cost of these units at the entered price, or null when the price (or the dollar rate) is missing. */
export function costOf(kind: Kind | string, units: Omit<Units, 'calls' | 'failed'>, price: PriceRow | undefined, usdToInr: number | null): number | null {
  if (!price) return null;
  const parts: Array<[number, number | null]> =
    kind === 'text' ? [[units.inputTokens / 1e6, price.input], [units.outputTokens / 1e6, price.output]]
    : kind === 'voice' || kind === 'transliterate' ? [[units.characters / 1e4, price.characters]]
    : kind === 'transcribe' ? [[units.seconds / 3600, price.hours]]
    : kind === 'image' ? [[units.images, price.image]] : [];
  if (!parts.length) return null;
  let total = 0;
  for (const [amount, rate] of parts) {
    if (amount === 0) continue;
    if (rate === null || rate === undefined) return null;
    total += amount * rate;
  }
  if (price.currency === 'USD') { if (!usdToInr) return total === 0 ? 0 : null; total *= usdToInr; }
  return total;
}

// ---------- Report ----------

export const usageQuery = z.object({
  range: z.enum(['today', '7d', 'month', 'lastmonth', 'all', 'custom']).optional().default('month'),
  from: isoDay.optional(),
  to: isoDay.optional(),
  /** Your own (owner) reels are counted unless this is "0": they cost real money too. */
  mine: z.enum(['0', '1']).optional().default('1'),
});

const sums = {
  calls: { $sum: 1 }, failed: { $sum: { $cond: ['$ok', 0, 1] } },
  inputTokens: { $sum: { $ifNull: ['$units.inputTokens', 0] } }, outputTokens: { $sum: { $ifNull: ['$units.outputTokens', 0] } },
  characters: { $sum: { $ifNull: ['$units.characters', 0] } }, seconds: { $sum: { $ifNull: ['$units.seconds', 0] } },
  images: { $sum: { $ifNull: ['$units.images', 0] } },
};
const service = { provider: '$provider', kind: '$kind', model: '$model' };
const unitKeys = ['calls', 'failed', 'inputTokens', 'outputTokens', 'characters', 'seconds', 'images'] as const;
const emptyUnits = (): Units => ({ calls: 0, failed: 0, inputTokens: 0, outputTokens: 0, characters: 0, seconds: 0, images: 0 });

async function ownerIds() {
  return (await StudioUser.find({ role: 'admin' }, { _id: 1 }).lean()).map(user => user._id as Types.ObjectId);
}

export async function usageReport(query: z.infer<typeof usageQuery>, now = new Date()) {
  const { start, end } = rangeOf(query, now);
  const owners = query.mine === '0' ? await ownerIds() : [];
  const match: Record<string, unknown> = {};
  if (start || end) match.at = { ...(start ? { $gte: start } : {}), ...(end ? { $lt: end } : {}) };
  if (owners.length) match.userId = { $nin: owners.map(String) };
  const videos = mongoose.connection.db!.collection('videos');
  const reelMatch: Record<string, unknown> = {};
  if (start || end) reelMatch['session.createdAt'] = { ...(start ? { $gte: start.getTime() } : {}), ...(end ? { $lt: end.getTime() } : {}) };
  if (owners.length) reelMatch.userId = { $nin: owners };

  const [prices, facets, reelsMade, plans] = await Promise.all([
    savedPrices(),
    ApiCall.aggregate([{ $match: match }, { $facet: {
      byService: [{ $group: { _id: service, ...sums } }],
      byDay: [{ $group: { _id: { day: { $dateToString: { date: '$at', format: '%Y-%m-%d', timezone: IST_OFFSET } }, ...service }, ...sums } }],
      byReel: [{ $match: { reelId: { $ne: null } } }, { $group: { _id: { reelId: '$reelId', userId: '$userId', ...service }, ...sums } }],
      byUser: [{ $group: { _id: { userId: '$userId', ...service }, ...sums } }],
    } }]),
    videos.aggregate([{ $match: reelMatch }, { $group: { _id: '$userId', made: { $sum: 1 }, finished: { $sum: { $cond: ['$summary.hasVideo', 1, 0] } } } }]).toArray(),
    activePlans(now),
  ]);
  const priceOf = new Map(prices.rows.map(row => [keyOf(row), row]));
  const priced = (group: any) => costOf(group._id.kind, group, priceOf.get(keyOf(group._id)), prices.usdToInr);
  const { byService, byDay, byReel, byUser } = facets[0];

  // Totals and per service
  let cost = 0; let unpricedCalls = 0; const totals = emptyUnits();
  const services = byService.map((group: any) => {
    const value = priced(group);
    for (const key of unitKeys) totals[key] += group[key];
    if (value === null) unpricedCalls += group.calls - group.failed; else cost += value;
    return { provider: group._id.provider, kind: group._id.kind, model: group._id.model, ...Object.fromEntries(unitKeys.map(key => [key, group[key]])), cost: value };
  }).sort((a: any, b: any) => (b.cost ?? -1) - (a.cost ?? -1) || b.calls - a.calls);

  // Per day (newest first) with each provider's share
  const days = new Map<string, { day: string; calls: number; failed: number; cost: number; unpriced: number; providers: Record<string, number> }>();
  for (const group of byDay) {
    const row = days.get(group._id.day) ?? { day: group._id.day, calls: 0, failed: 0, cost: 0, unpriced: 0, providers: {} as Record<string, number> };
    const value = priced(group);
    row.calls += group.calls; row.failed += group.failed;
    if (value === null) row.unpriced += group.calls - group.failed;
    else { row.cost += value; row.providers[group._id.provider] = (row.providers[group._id.provider] ?? 0) + value; }
    days.set(group._id.day, row);
  }

  // Per reel
  const reels = new Map<string, { reelId: string; userId: string | null; calls: number; cost: number; unpriced: number }>();
  for (const group of byReel) {
    const row = reels.get(group._id.reelId) ?? { reelId: group._id.reelId, userId: group._id.userId, calls: 0, cost: 0, unpriced: 0 };
    const value = priced(group);
    row.calls += group.calls;
    if (value === null) row.unpriced += group.calls - group.failed; else row.cost += value;
    reels.set(group._id.reelId, row);
  }
  const reelRows = [...reels.values()];
  const reelCost = reelRows.reduce((sum, row) => sum + row.cost, 0);
  const reelCalls = reelRows.reduce((sum, row) => sum + row.calls, 0);
  const reelUnpriced = reelRows.reduce((sum, row) => sum + row.unpriced, 0);
  // The average is only trusted when every call for these reels has a price; otherwise it would look too low.
  const perReel = reelRows.length
    ? { cost: reelUnpriced ? null : reelCost / reelRows.length, calls: reelCalls / reelRows.length, unpricedCalls: reelUnpriced } : null;

  // Per user
  const users = new Map<string, { userId: string | null; calls: number; cost: number; reels: Set<string> }>();
  for (const group of byUser) {
    const id = group._id.userId ?? null;
    const row = users.get(String(id)) ?? { userId: id, calls: 0, cost: 0, reels: new Set<string>() };
    row.calls += group.calls; row.cost += priced(group) ?? 0;
    users.set(String(id), row);
  }
  for (const reel of reelRows) users.get(String(reel.userId))?.reels.add(reel.reelId);
  const made = new Map(reelsMade.map((row: any) => [String(row._id), row]));
  for (const id of made.keys()) if (!users.has(id)) users.set(id, { userId: id, calls: 0, cost: 0, reels: new Set() });

  // Names for users and reels shown
  const topReels = reelRows.sort((a, b) => b.cost - a.cost || b.calls - a.calls).slice(0, 20);
  const userIds = [...new Set([...users.keys(), ...topReels.map(reel => String(reel.userId))])].filter(id => Types.ObjectId.isValid(id));
  const [people, titles] = await Promise.all([
    StudioUser.find({ _id: { $in: userIds } }, { email: 1, firstName: 1, lastName: 1, role: 1 }).lean(),
    videos.find({ _id: { $in: topReels.map(reel => reel.reelId) } as any }, { projection: { 'summary.title': 1, 'summary.hasVideo': 1 } }).toArray(),
  ]);
  const person = new Map(people.map(user => [String(user._id), user]));
  const title = new Map(titles.map((video: any) => [String(video._id), video.summary]));
  const who = (id: string | null) => {
    const user = id ? person.get(id) : undefined;
    return { id, email: user?.email ?? null, name: user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || null : null, owner: user?.role === 'admin' };
  };

  const totalReelsMade = reelsMade.reduce((sum: number, row: any) => sum + row.made, 0);
  return {
    range: { start, end: end ? new Date(end.getTime() - 1) : null },
    pricesMissing: unpricedCalls, usdToInr: prices.usdToInr,
    totals: { ...totals, cost, reelsMade: totalReelsMade, reelsFinished: reelsMade.reduce((sum: number, row: any) => sum + row.finished, 0),
      reelsWithCalls: reelRows.length, unattributedCalls: totals.calls - reelCalls, perReel },
    services,
    days: [...days.values()].sort((a, b) => b.day.localeCompare(a.day)),
    reels: topReels.map(reel => ({ ...reel, title: title.get(reel.reelId)?.title ?? null, finished: Boolean(title.get(reel.reelId)?.hasVideo), user: who(reel.userId) })),
    users: [...users.values()].map(row => ({
      user: who(row.userId), calls: row.calls, cost: row.cost, reelsWithCalls: row.reels.size,
      reelsMade: made.get(String(row.userId))?.made ?? 0, finished: made.get(String(row.userId))?.finished ?? 0,
    })).sort((a, b) => b.cost - a.cost || b.reelsMade - a.reelsMade).slice(0, 50),
    packs: plans.map((plan: any) => {
      const pricePerReel = plan.price / plan.credits;
      const margin = perReel?.cost != null ? pricePerReel - perReel.cost : null;
      return { id: String(plan._id), name: plan.name, price: plan.price, credits: plan.credits, pricePerReel, margin,
        marginPct: margin === null || !pricePerReel ? null : (margin / pricePerReel) * 100 };
    }),
  };
}

// ---------- Calls list ----------

export const callsQuery = z.object({
  provider: z.string().trim().max(40).optional().default('all'),
  status: z.enum(['all', 'ok', 'failed']).optional().default('all'),
  reel: z.string().trim().max(80).optional().default(''),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});

export async function listCalls(query: z.infer<typeof callsQuery>, pageSize = 50) {
  const filter: Record<string, unknown> = {};
  if (query.provider !== 'all') filter.provider = query.provider;
  if (query.status === 'ok') filter.ok = true;
  if (query.status === 'failed') filter.ok = false;
  if (query.reel) filter.reelId = query.reel;
  const [total, calls, prices, providers] = await Promise.all([
    ApiCall.countDocuments(filter),
    ApiCall.find(filter).sort({ at: -1 }).skip((query.page - 1) * pageSize).limit(pageSize).lean(),
    savedPrices(),
    ApiCall.distinct('provider'),
  ]);
  const priceOf = new Map(prices.rows.map(row => [keyOf(row), row]));
  const userIds = [...new Set(calls.map((call: any) => call.userId).filter((id: string | null) => id && Types.ObjectId.isValid(id)))];
  const emails = new Map((await StudioUser.find({ _id: { $in: userIds } }, { email: 1 }).lean()).map(user => [String(user._id), user.email]));
  return {
    total, page: query.page, pages: Math.max(1, Math.ceil(total / pageSize)), providers: providers.sort(),
    calls: calls.map((call: any) => {
      const units = { ...emptyUnits(), ...call.units };
      return {
        id: String(call._id), at: call.at, provider: call.provider, kind: call.kind, model: call.model, ok: call.ok, status: call.status, ms: call.ms,
        units: call.units ?? {}, reelId: call.reelId, user: call.userId ? { id: call.userId, email: emails.get(call.userId) ?? null } : null,
        cost: call.ok ? costOf(call.kind, units, priceOf.get(keyOf(call)), prices.usdToInr) : 0,
      };
    }),
  };
}
