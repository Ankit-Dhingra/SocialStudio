import assert from 'node:assert/strict';
import test from 'node:test';
import { privateMediaFromEnv } from '../src/modules/storage/private-media.js';
import { estimateBill, meterLimits, R2_FREE } from '../src/modules/storage/storage-meter.js';
import { cloudflareTotals, operationClass } from '../admin/server/cloudflare.js';

const GB = 1024 ** 3;
const r2 = {
  R2_ACCOUNT_ID: 'a'.repeat(32), R2_ACCESS_KEY_ID: 'key', R2_SECRET_ACCESS_KEY: 'secret', R2_BUCKET: 'socialstudio-reels',
};

test('storage: local disk with no R2 values, R2 with all four, an error when half set up', () => {
  assert.equal(privateMediaFromEnv({}), undefined);
  assert.throws(() => privateMediaFromEnv({ R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET: 'social-media' }), /fill R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY/);
  const media = privateMediaFromEnv(r2);
  assert.ok(media && typeof media.put === 'function' && typeof media.url === 'function');
  assert.throws(() => privateMediaFromEnv({ ...r2, R2_ACCOUNT_ID: 'not-an-id' }), /R2 configuration/);
  assert.throws(() => privateMediaFromEnv({ ...r2, R2_BUCKET: 'Bad_Bucket' }), /R2 configuration/);
  assert.throws(() => privateMediaFromEnv({ ...r2, R2_SECRET_ACCESS_KEY: '' }), /half set up/);
});

test('R2 private links are signed, expire and keep the bucket private', async () => {
  const media = privateMediaFromEnv(r2)!;
  const link = new URL(await media.url(`${'b'.repeat(64)}.mp4`));
  assert.equal(link.hostname, `${'a'.repeat(32)}.r2.cloudflarestorage.com`);
  assert.match(link.pathname, /socialstudio-reels\/socialstudio-private\/b{64}\.mp4$/);
  assert.equal(link.searchParams.get('X-Amz-Expires'), '900');
  assert.ok(link.searchParams.get('X-Amz-Signature'));
  await assert.rejects(media.url('../escape.mp4'), /Invalid private media key/);
});

test('usage guard limits stay inside the free tier by default and can be set in .env', () => {
  const limits = meterLimits({});
  assert.equal(limits.warnBytes, 8 * GB);
  assert.equal(limits.stopBytes, 9.5 * GB);
  assert.ok(limits.stopBytes < R2_FREE.bytes && limits.stopClassA < R2_FREE.classA && limits.stopClassB < R2_FREE.classB);
  assert.equal(meterLimits({ R2_STOP_GB: '5' }).stopBytes, 5 * GB);
  assert.throws(() => meterLimits({ R2_STOP_GB: '-1' }), /Invalid R2 limit/);
});

test('R2 bill estimate charges only above the free tier', () => {
  assert.equal(estimateBill(9 * GB, 500_000, 2_000_000).total, 0);
  const over = estimateBill(20 * GB, 2_000_000, 20_000_000);
  assert.ok(Math.abs(over.storage - 0.15) < 1e-9);
  assert.ok(Math.abs(over.classA - 4.5) < 1e-9);
  assert.ok(Math.abs(over.classB - 3.6) < 1e-9);
});

test('Cloudflare analytics: operations sorted into Class A, Class B and free', async () => {
  assert.equal(operationClass('PutObject'), 'A');
  assert.equal(operationClass('ListObjects'), 'A');
  assert.equal(operationClass('GetObject'), 'B');
  assert.equal(operationClass('HeadObject'), 'B');
  assert.equal(operationClass('DeleteObject'), 'free');

  assert.deepEqual(await cloudflareTotals({}), { error: 'not-set' });
  const fake = (async () => new Response(JSON.stringify({ data: { viewer: { accounts: [{
    storage: [{ max: { objectCount: 12, payloadSize: 3000, metadataSize: 100 } }],
    operations: [
      { sum: { requests: 40 }, dimensions: { actionType: 'PutObject' } },
      { sum: { requests: 300 }, dimensions: { actionType: 'GetObject' } },
      { sum: { requests: 5 }, dimensions: { actionType: 'DeleteObject' } },
    ],
  }] } } }), { status: 200 })) as unknown as typeof fetch;
  const { totals } = await cloudflareTotals({ ...r2, R2_ANALYTICS_TOKEN: 't' }, fake);
  assert.deepEqual(totals, { bytes: 3100, files: 12, classA: 40, classB: 300, free: 5 });

  const refused = (async () => new Response(JSON.stringify({ errors: [{ message: 'not authorized' }] }), { status: 200 })) as unknown as typeof fetch;
  assert.match((await cloudflareTotals({ ...r2, R2_ANALYTICS_TOKEN: 't' }, refused)).error!, /not authorized/);
});
