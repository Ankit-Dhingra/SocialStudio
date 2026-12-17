// Daily API-cost alert: every hour the API adds up today's cost of the paid AI services (Indian time, every account
// including the owner's). The first time a day's cost passes COST_ALERT_INR (default ₹500) it is reported to Sentry, which
// emails the owner, and shown on Admin → Overview. Calls without an entered price can't be costed: they are counted
// and mentioned, so a missing price never hides spending.
import mongoose, { Schema } from 'mongoose';
import * as Sentry from '@sentry/node';
import { usageReport } from './usage.js';

const alertSchema = new Schema({
  /** The Indian-time day, e.g. 2026-12-17. */
  _id: { type: String },
  cost: Number, limit: Number, unpricedCalls: Number, calls: Number, at: Date,
}, { versionKey: false, collection: 'cost_alerts' });
export const CostAlert = mongoose.models.CostAlert ?? mongoose.model('CostAlert', alertSchema);

export const costLimit = (env = process.env) => {
  const value = Number(env.COST_ALERT_INR ?? 500);
  return Number.isFinite(value) && value > 0 ? value : 500;
};
const istDay = (now: Date) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** Today's spend so far against the limit; raises the alert once a day. */
export async function checkCost(now = new Date(), notify: (message: string) => void = message => Sentry.captureMessage(message, 'warning')) {
  const report = await usageReport({ range: 'today', mine: '1' }, now);
  const cost = Math.round(report.totals.cost * 100) / 100;
  const unpricedCalls = report.pricesMissing;
  const limit = costLimit();
  const day = istDay(now);
  if (cost < limit) return { day, cost, limit, unpricedCalls, alerted: false };
  const created = await CostAlert.updateOne({ _id: day }, { $setOnInsert: { cost, limit, unpricedCalls, calls: report.totals.calls, at: now } }, { upsert: true });
  if (created.upsertedCount === 1) {
    const message = `DYC Studio: API cost today is ₹${cost.toFixed(0)}, over the ₹${limit} daily limit (${report.totals.calls} calls${unpricedCalls ? `, ${unpricedCalls} more without a price` : ''}). Check Admin → API usage.`;
    console.warn(`[Cost alert] ${message}`);
    notify(message);
  }
  return { day, cost, limit, unpricedCalls, alerted: true };
}

/** The alert to show on Admin → Overview: today's, if raised. */
export async function todaysAlert(now = new Date()) {
  const alert: any = await CostAlert.findById(istDay(now)).lean();
  return alert ? { day: alert._id, cost: alert.cost, limit: alert.limit, unpricedCalls: alert.unpricedCalls } : null;
}

let timer: NodeJS.Timeout | undefined;
export function startCostAlert(everyMs = 60 * 60_000) {
  if (timer || process.env.COST_ALERT === 'off') return;
  const run = () => checkCost().catch(error => console.error('[Cost alert] Check failed:', error instanceof Error ? error.message : error));
  setTimeout(run, 60_000).unref();
  timer = setInterval(run, everyMs);
  timer.unref();
}
