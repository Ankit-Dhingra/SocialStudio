// Admin → Cloudflare: R2 storage (from the app's own meter, and from Cloudflare's analytics when R2_ANALYTICS_TOKEN is set)
// and Workers AI pictures (Flux, from the API usage meter). R2 can't be hard-capped at Cloudflare, so this page shows how
// close the app's own guard is to stopping uploads, and what the month would cost above the free tier.
import { R2_SETTINGS } from '../../src/modules/storage/private-media.js';
import { ApiCall } from '../../src/modules/usage/api-meter.js';
import { estimateBill, meterLimits, monthKey, R2_FREE, R2Month, storedBytes } from '../../src/modules/storage/storage-meter.js';

type CloudflareTotals = { bytes: number; files: number; classA: number; classB: number; free: number };

const FREE_ACTIONS = new Set(['DeleteObject', 'DeleteBucket', 'AbortMultipartUpload']);
const CLASS_B = new Set(['HeadBucket', 'HeadObject', 'GetObject', 'UsageSummary', 'GetBucketEncryption', 'GetBucketLocation',
  'GetBucketCors', 'GetBucketLifecycleConfiguration']);

/** Which R2 class an operation is billed as (Cloudflare's list; everything else that writes or lists is Class A). */
export function operationClass(action: string): 'A' | 'B' | 'free' {
  return FREE_ACTIONS.has(action) ? 'free' : CLASS_B.has(action) ? 'B' : 'A';
}

/** Cloudflare's own numbers for this month (GraphQL Analytics API), or why they aren't available. */
export async function cloudflareTotals(env = process.env, fetcher: typeof fetch = fetch): Promise<{ totals?: CloudflareTotals; error?: string }> {
  const token = env.R2_ANALYTICS_TOKEN?.trim();
  if (!token) return { error: 'not-set' };
  if (!env.R2_ACCOUNT_ID || !env.R2_BUCKET) return { error: 'R2_ACCOUNT_ID and R2_BUCKET are needed too.' };
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const query = `query ($accountTag: string!, $start: Time!, $end: Time!, $bucket: string!) {
    viewer { accounts(filter: { accountTag: $accountTag }) {
      storage: r2StorageAdaptiveGroups(limit: 1, filter: { datetime_geq: $start, datetime_leq: $end, bucketName: $bucket }, orderBy: [datetime_DESC]) {
        max { objectCount payloadSize metadataSize }
      }
      operations: r2OperationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: $start, datetime_leq: $end, bucketName: $bucket }) {
        sum { requests } dimensions { actionType }
      }
    } } }`;
  try {
    const response = await fetcher('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { accountTag: env.R2_ACCOUNT_ID, start: start.toISOString(), end: now.toISOString(), bucket: env.R2_BUCKET } }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await response.json().catch(() => ({})) as any;
    if (!response.ok || body.errors?.length) return { error: `Cloudflare said: ${String(body.errors?.[0]?.message ?? `HTTP ${response.status}`).slice(0, 160)}` };
    const account = body.data?.viewer?.accounts?.[0];
    if (!account) return { error: 'Cloudflare returned no data for this account.' };
    const storage = account.storage?.[0]?.max ?? {};
    const totals: CloudflareTotals = { bytes: (storage.payloadSize ?? 0) + (storage.metadataSize ?? 0), files: storage.objectCount ?? 0, classA: 0, classB: 0, free: 0 };
    for (const row of account.operations ?? []) {
      const kind = operationClass(row.dimensions?.actionType ?? '');
      const requests = row.sum?.requests ?? 0;
      if (kind === 'A') totals.classA += requests; else if (kind === 'B') totals.classB += requests; else totals.free += requests;
    }
    return { totals };
  } catch (error) {
    return { error: `Could not reach Cloudflare (${(error as Error).message.slice(0, 80)}).` };
  }
}

/** UTC day, as Workers AI's free daily allowance resets at 00:00 UTC. */
const utcDay = (date: Date) => date.toISOString().slice(0, 10);

async function pictureUsage() {
  const since = new Date(Date.now() - 29 * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);
  const rows = await ApiCall.aggregate([
    { $match: { provider: 'cloudflare', kind: 'image', at: { $gte: since } } },
    { $group: {
      _id: { $dateToString: { date: '$at', format: '%Y-%m-%d', timezone: 'UTC' } },
      ok: { $sum: { $cond: ['$ok', { $ifNull: ['$units.images', 1] }, 0] } },
      failed: { $sum: { $cond: ['$ok', 0, 1] } },
    } },
    { $sort: { _id: 1 } },
  ]);
  const byDay = new Map(rows.map(row => [row._id as string, { ok: row.ok as number, failed: row.failed as number }]));
  const days = Array.from({ length: 30 }, (_, index) => {
    const day = utcDay(new Date(since.getTime() + index * 86_400_000));
    return { day, ...(byDay.get(day) ?? { ok: 0, failed: 0 }) };
  });
  const today = days.at(-1)!;
  const month = days.filter(day => day.day.startsWith(monthKey()));
  return {
    today, days,
    month: { ok: month.reduce((sum, day) => sum + day.ok, 0), failed: month.reduce((sum, day) => sum + day.failed, 0) },
  };
}

export async function cloudflareReport(env = process.env) {
  const limits = meterLimits(env);
  const [stored, month, history, remote, pictures] = await Promise.all([
    storedBytes(),
    R2Month.findById(monthKey()).lean<any>(),
    R2Month.find({}).sort({ _id: -1 }).limit(6).lean<any[]>(),
    cloudflareTotals(env),
    pictureUsage(),
  ]);
  const classA = month?.classA ?? 0;
  const classB = month?.classB ?? 0;
  // Bill from Cloudflare's numbers when we have them, else from the app's own count.
  const basis = remote.totals ?? { bytes: stored.bytes, classA, classB };
  return {
    storage: {
      enabled: R2_SETTINGS.every(name => Boolean(env[name]?.trim())),
      bucket: env.R2_BUCKET || null,
      month: monthKey(),
      app: { bytes: stored.bytes, files: stored.files, classA, classB, uploads: month?.uploads ?? 0,
        uploadedBytes: month?.uploadedBytes ?? 0, deletes: month?.deletes ?? 0, blocked: month?.blocked ?? 0 },
      cloudflare: remote.totals ?? null,
      cloudflareError: remote.error ?? null,
      free: R2_FREE,
      limits,
      state: stored.bytes >= limits.stopBytes || classA >= limits.stopClassA || classB >= limits.stopClassB ? 'stopped'
        : stored.bytes >= limits.warnBytes ? 'warning' : 'ok',
      bill: estimateBill(basis.bytes, basis.classA, basis.classB),
      history: history.map(row => ({ month: row._id, classA: row.classA ?? 0, classB: row.classB ?? 0, uploads: row.uploads ?? 0,
        uploadedBytes: row.uploadedBytes ?? 0, deletes: row.deletes ?? 0, blocked: row.blocked ?? 0 })),
    },
    pictures: {
      enabled: Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN),
      model: env.REEL_KIT_IMAGE_MODEL?.trim() || '@cf/black-forest-labs/flux-2-klein-9b',
      ...pictures,
    },
  };
}
