// R2 usage meter and guard. Cloudflare can't hard-stop R2 spending (its spending limits cover only Workers and Durable
// Objects), so the app keeps its own count: every file stored (size), every upload (Class A) and every read (Class B)
// this month. New uploads stop before the free tier runs out (10 GB stored, 1M Class A, 10M Class B a month), so the
// bill stays at $0. Admin → Cloudflare shows these numbers. Counting never breaks a read; only the upload guard can refuse.
import mongoose, { Schema } from 'mongoose';

const GB = 1024 ** 3;

/** R2's free tier per month (Standard storage) and the prices above it, in US dollars. */
export const R2_FREE = { bytes: 10 * GB, classA: 1_000_000, classB: 10_000_000 };
export const R2_PRICE = { perGbMonth: 0.015, perMillionA: 4.5, perMillionB: 0.36 };

const objectSchema = new Schema({ _id: String, bytes: { type: Number, required: true }, at: { type: Date, default: Date.now } },
  { versionKey: false, collection: 'r2_objects' });
export const R2Object = mongoose.models.R2Object ?? mongoose.model('R2Object', objectSchema);

const monthSchema = new Schema({
  _id: String, // YYYY-MM in UTC, as Cloudflare bills
  classA: { type: Number, default: 0 },
  classB: { type: Number, default: 0 },
  uploads: { type: Number, default: 0 },
  uploadedBytes: { type: Number, default: 0 },
  deletes: { type: Number, default: 0 },
  blocked: { type: Number, default: 0 },
}, { versionKey: false, collection: 'r2_usage' });
export const R2Month = mongoose.models.R2Month ?? mongoose.model('R2Month', monthSchema);

export class StorageFullError extends Error {
  constructor(message: string) { super(message); this.name = 'StorageFullError'; }
}

export const monthKey = (date = new Date()) => date.toISOString().slice(0, 7);

function number(value: string | undefined, fallback: number, max: number) {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > max) throw new Error(`Invalid R2 limit: ${value}`);
  return parsed;
}

/** Where the guard warns and stops. Defaults stay inside the free tier; .env can lower or raise them. */
export function meterLimits(env: NodeJS.ProcessEnv = process.env) {
  return {
    warnBytes: number(env.R2_WARN_GB, 8, 10_000) * GB,
    stopBytes: number(env.R2_STOP_GB, 9.5, 10_000) * GB,
    stopClassA: number(env.R2_CLASS_A_STOP, 900_000, 1e12),
    stopClassB: number(env.R2_CLASS_B_STOP, 9_000_000, 1e12),
  };
}

const connected = () => mongoose.connection.readyState === 1;

export async function storedBytes() {
  const [row] = await R2Object.aggregate([{ $group: { _id: null, bytes: { $sum: '$bytes' }, files: { $sum: 1 } } }]);
  return { bytes: row?.bytes ?? 0, files: row?.files ?? 0 };
}

/** Refuses an upload that would pass the stop line (storage, or this month's uploads or reads). */
export async function checkRoom(bytes: number, env: NodeJS.ProcessEnv = process.env) {
  if (!connected()) throw new StorageFullError('Cloud storage can’t check its usage (database unavailable), so the upload was stopped.');
  const limits = meterLimits(env);
  const [{ bytes: stored }, month] = await Promise.all([storedBytes(), R2Month.findById(monthKey()).lean<{ classA?: number; classB?: number }>()]);
  const reason = stored + bytes > limits.stopBytes ? 'storage is nearly full'
    : (month?.classA ?? 0) >= limits.stopClassA ? 'this month’s uploads are nearly used up'
      : (month?.classB ?? 0) >= limits.stopClassB ? 'this month’s reads are nearly used up' : null;
  if (reason) {
    await R2Month.updateOne({ _id: monthKey() }, { $inc: { blocked: 1 } }, { upsert: true }).catch(() => undefined);
    console.warn(`[R2] Upload stopped: ${reason} (see Admin → Cloudflare).`);
    throw new StorageFullError(`Cloud storage limit reached: ${reason}. New files are paused to stay on the free tier.`);
  }
}

/** One upload (Class A); a file already stored under the same key isn't counted twice. */
export async function recordPut(key: string, bytes: number) {
  if (!connected()) return;
  await Promise.all([
    R2Object.updateOne({ _id: key }, { $setOnInsert: { bytes, at: new Date() } }, { upsert: true }),
    R2Month.updateOne({ _id: monthKey() }, { $inc: { classA: 1, uploads: 1, uploadedBytes: bytes } }, { upsert: true }),
  ]).catch(error => console.warn(`[R2] Could not record an upload: ${(error as Error).message}`));
}

/** One read: a download, a size check or a private link handed out (each link is about one Class B read). */
export function recordRead() {
  if (!connected()) return;
  void R2Month.updateOne({ _id: monthKey() }, { $inc: { classB: 1 } }, { upsert: true }).catch(() => undefined);
}

/** A delete (free on R2): the file no longer counts as stored. */
export async function recordRemove(key: string) {
  if (!connected()) return;
  await Promise.all([
    R2Object.deleteOne({ _id: key }),
    R2Month.updateOne({ _id: monthKey() }, { $inc: { deletes: 1 } }, { upsert: true }),
  ]).catch(error => console.warn(`[R2] Could not record a delete: ${(error as Error).message}`));
}

/** What this month would cost above the free tier, in US dollars. */
export function estimateBill(bytes: number, classA: number, classB: number) {
  const storage = Math.max(0, bytes - R2_FREE.bytes) / GB * R2_PRICE.perGbMonth;
  const a = Math.max(0, classA - R2_FREE.classA) / 1e6 * R2_PRICE.perMillionA;
  const b = Math.max(0, classB - R2_FREE.classB) / 1e6 * R2_PRICE.perMillionB;
  return { storage, classA: a, classB: b, total: storage + a + b };
}
