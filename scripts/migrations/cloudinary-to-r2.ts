// One-time copy of stored reel files from Cloudinary to Cloudflare R2.
//
//   npx tsx scripts/migrations/cloudinary-to-r2.ts            dry run: what would be copied, how big, and whether it fits
//   npx tsx scripts/migrations/cloudinary-to-r2.ts --apply    copy
//
// Needs MONGODB_URI, the R2_* values, and the Cloudinary keys. The Cloudinary keys may stay commented out in .env
// ("# CLOUDINARY_API_KEY=..."): the script reads them from there. Files keep their keys (content hashes), so the reel
// records in MongoDB need no change. A file already in R2 is skipped, so the script can be run again after a failure.
// Uploads go through the app's usage guard, so the copy stops before the R2 free tier would run out.
// Nothing is deleted from Cloudinary: check the reels in the studio first, then remove the Cloudinary files yourself.
// After copying, set PRIVATE_MEDIA_DRIVER=r2 in .env and restart the server.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createWriteStream, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { v2 as cloudinary } from 'cloudinary';
import mongoose from 'mongoose';
import { privateMediaFromEnv } from '../../src/modules/storage/private-media.js';
import { meterLimits, StorageFullError, storedBytes } from '../../src/modules/storage/storage-meter.js';

const apply = process.argv.includes('--apply');
const keyPattern = /^[a-f0-9]{64}\.(?:mp4|mp3|wav|png|jpg|webp|svg)$/;
const maxBytes = 100 * 1024 * 1024;
const parallel = 3;

/** A Cloudinary value from the environment, or from its commented-out line in .env. */
function cloudinarySetting(name: string) {
  if (process.env[name]) return process.env[name]!.trim();
  try {
    const line = readFileSync('.env', 'utf8').split(/\r?\n/).find(row => row.replace(/^#\s*/, '').startsWith(`${name}=`));
    return line?.replace(/^#\s*/, '').slice(name.length + 1).trim().replace(/^["']|["']$/g, '') || undefined;
  } catch { return undefined; }
}

const cloudName = cloudinarySetting('CLOUDINARY_CLOUD_NAME');
const apiKey = cloudinarySetting('CLOUDINARY_API_KEY');
const apiSecret = cloudinarySetting('CLOUDINARY_API_SECRET');
const prefix = cloudinarySetting('CLOUDINARY_PRIVATE_PREFIX') || 'socialstudio-private';
if (!cloudName || !apiKey || !apiSecret) throw new Error('Cloudinary keys not found (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET).');
if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI.');
// The dry run also works before the R2 keys are in .env (it then can't tell what is already in R2).
const r2Ready = Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);
if (apply && !r2Ready) throw new Error('Fill R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET in .env first.');
const r2 = r2Ready ? privateMediaFromEnv({ ...process.env, PRIVATE_MEDIA_DRIVER: 'r2' })! : null;

cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });

/** The signed Cloudinary link for a stored key (same naming the Cloudinary driver used). */
function cloudinaryLink(key: string) {
  const extension = path.extname(key).slice(1);
  return cloudinary.utils.private_download_url(`${prefix}/${key.replace('.', '-')}`, extension, {
    type: 'authenticated',
    resource_type: /^(mp4|mp3|wav)$/.test(extension) ? 'video' : 'image',
    expires_at: Math.floor(Date.now() / 1000) + 15 * 60,
  });
}

/** Size on Cloudinary, or null when the file isn't there. */
async function cloudinarySize(key: string) {
  const response = await fetch(cloudinaryLink(key), { headers: { Range: 'bytes=0-0' }, signal: AbortSignal.timeout(30_000) });
  await response.body?.cancel();
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Cloudinary answered HTTP ${response.status}`);
  const total = response.status === 206 ? /\/(\d+)$/.exec(response.headers.get('content-range') ?? '')?.[1] : response.headers.get('content-length');
  return Number(total) || 0;
}

async function download(key: string, target: string) {
  const response = await fetch(cloudinaryLink(key), { signal: AbortSignal.timeout(120_000) });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(response.status === 404 ? 'missing on Cloudinary' : `Cloudinary answered HTTP ${response.status}`);
  }
  let bytes = 0;
  const bound = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > maxBytes ? new Error('file is larger than 100 MB') : null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>), bound, createWriteStream(target, { flags: 'wx' }));
  return bytes;
}

async function inR2(key: string) {
  if (!r2) return false;
  try { await r2.verify(key); return true; } catch { return false; }
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
try {
  const records = await mongoose.connection.db!.collection('videos')
    .find({ deletedAt: { $exists: false }, 'media.0': { $exists: true } }, { projection: { media: 1 } }).toArray();
  const keys = [...new Set(records.flatMap(record => (record.media as { key: string }[]).map(entry => entry.key)))]
    .filter(key => keyPattern.test(key));
  console.log(`${records.length} reels with stored files, ${keys.length} files.${apply ? '' : ' (dry run: add --apply to copy)'}`);
  if (!r2) console.log('R2 keys not in .env yet: every file counts as still to copy.');

  const result = { copied: 0, copiedBytes: 0, already: 0, missing: [] as string[], failed: [] as string[], toCopy: 0, toCopyBytes: 0 };
  let stopped = false;
  for (let index = 0; index < keys.length && !stopped; index += parallel) {
    await Promise.all(keys.slice(index, index + parallel).map(async key => {
      try {
        if (await inR2(key)) { result.already++; return; }
        if (!apply) {
          const size = await cloudinarySize(key);
          if (size === null) result.missing.push(key);
          else { result.toCopy++; result.toCopyBytes += size; }
          return;
        }
        const temporary = path.join(os.tmpdir(), `ss-r2-${randomUUID()}${path.extname(key)}`);
        try {
          const bytes = await download(key, temporary);
          await r2!.put(key, temporary);
          result.copied++; result.copiedBytes += bytes;
        } finally { await rm(temporary, { force: true }); }
      } catch (error) {
        if (error instanceof StorageFullError) { stopped = true; console.error(`Stopped: ${error.message}`); return; }
        const message = (error as Error).message;
        if (message === 'missing on Cloudinary') result.missing.push(key);
        else result.failed.push(`${key}: ${message}`);
      }
    }));
    const done = Math.min(index + parallel, keys.length);
    if (done % 30 === 0 || done === keys.length) console.log(`  ${done}/${keys.length} checked`);
  }

  const mb = (bytes: number) => `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  console.log('');
  console.log(`Already in R2:       ${result.already}`);
  if (apply) console.log(`Copied now:          ${result.copied} (${mb(result.copiedBytes)})`);
  else {
    const { bytes } = await storedBytes();
    const { stopBytes } = meterLimits();
    console.log(`Would copy:          ${result.toCopy} (${mb(result.toCopyBytes)})`);
    console.log(`R2 after the copy:   ${mb(bytes + result.toCopyBytes)} of the ${mb(stopBytes)} the usage guard allows`
      + (bytes + result.toCopyBytes > stopBytes ? '  ← too big: the copy would stop part-way' : ''));
  }
  console.log(`Missing on Cloudinary: ${result.missing.length}${result.missing.length ? ' (those reels will show without these files)' : ''}`);
  for (const key of result.missing.slice(0, 20)) console.log(`  - ${key}`);
  console.log(`Failed:              ${result.failed.length}`);
  for (const line of result.failed.slice(0, 20)) console.log(`  - ${line}`);
  if (apply && !stopped && result.failed.length === 0) console.log('\nDone. Set PRIVATE_MEDIA_DRIVER=r2 in .env and restart the server.');
  else if (apply) console.log('\nRun the script again to retry: files already copied are skipped.');
  process.exitCode = result.failed.length || stopped ? 1 : 0;
} finally {
  await mongoose.disconnect();
}
