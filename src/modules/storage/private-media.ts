import { createReadStream } from 'node:fs';
import { lstat, open, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable, Transform } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { checkRoom, recordPut, recordRead, recordRemove } from './storage-meter.js';

const keyPattern = /^[a-f0-9]{64}\.(?:mp4|mp3|wav|png|jpg|webp|svg)$/;
const linkLifetime = 15 * 60;
const maxAssetBytes = 100 * 1024 * 1024;

export interface PrivateMedia {
  put(key: string, source: string): Promise<void>;
  url(key: string): Promise<string>;
  verify(key: string): Promise<void>;
  get(key: string, target: string): Promise<void>;
  /** Deletes a stored file; a missing file is not an error. */
  remove(key: string): Promise<void>;
}

function assertKey(key: string) {
  if (!keyPattern.test(key)) throw new Error('Invalid private media key.');
}

async function checkSource(source: string, maxBytes = maxAssetBytes) {
  const info = await lstat(source);
  if (!info.isFile() || info.size < 1 || info.size > maxBytes) throw new Error('Invalid private media source size or type.');
  return info.size;
}

const contentTypes: Record<string, string> = {
  mp4: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml',
};

/**
 * Private reel storage on Cloudflare R2 (S3-compatible). The bucket stays private: the app hands out links that expire
 * after 15 minutes. Every upload goes through the usage guard (storage-meter.ts), which stops new files before the free
 * tier runs out. The R2 values in .env decide it: all four set → R2; none set → local disk (development only);
 * some set → an error naming the missing ones, so a half-filled .env never silently falls back to disk.
 */
export const R2_SETTINGS = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'] as const;

export function privateMediaFromEnv(env: NodeJS.ProcessEnv = process.env): PrivateMedia | undefined {
  const missing = R2_SETTINGS.filter(name => !env[name]?.trim());
  if (missing.length === R2_SETTINGS.length) return undefined;
  if (missing.length) throw new Error(`Cloudflare R2 storage is half set up: fill ${missing.join(', ')} in .env (or clear all R2 values for local disk).`);
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = env.R2_BUCKET?.trim();
  const prefix = env.R2_PREFIX?.trim() || 'socialstudio-private';
  if (!accountId || !/^[a-f0-9]{32}$/.test(accountId) || !accessKeyId || !secretAccessKey ||
      !bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(prefix)) {
    throw new Error('Required Cloudflare R2 configuration is invalid or missing.');
  }
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    // Bucket in the path, not the hostname: always valid for R2 and its TLS certificate.
    forcePathStyle: true,
  });

  function objectKey(key: string) {
    assertKey(key);
    return `${prefix}/${key}`;
  }
  const failed = (action: string, error: unknown): never => {
    const status = error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;
    throw new Error(`R2 private media ${action} failed${status ? ` (HTTP ${status})` : ''}.`);
  };

  return {
    async verify(key) {
      const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey(key) })).catch(error => failed('check', error));
      recordRead();
      const size = head.ContentLength ?? 0;
      if (!Number.isSafeInteger(size) || size < 1 || size > maxAssetBytes) throw new Error('Invalid stored media size.');
    },
    async get(key, target) {
      const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey(key) })).catch(error => failed('download', error));
      recordRead();
      const body = response.Body as Readable | undefined;
      if (!body) throw new Error('R2 private media download failed.');
      const file = await open(target, 'wx', 0o600).catch(error => {
        body.destroy();
        throw error;
      });
      let bytes = 0;
      const bound = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          bytes += chunk.length;
          if (bytes > maxAssetBytes) return callback(new Error('Invalid stored media size.'));
          callback(null, chunk);
        },
        flush(callback) { callback(bytes ? undefined : new Error('Invalid stored media size.')); },
      });
      try {
        await pipeline(body, bound, file.createWriteStream());
      } catch (error) {
        await rm(target, { force: true });
        throw error;
      }
    },
    async put(key, source) {
      const name = objectKey(key);
      const size = await checkSource(source);
      await checkRoom(size);
      try {
        await client.send(new PutObjectCommand({
          Bucket: bucket, Key: name, Body: createReadStream(path.resolve(source)), ContentLength: size,
          ContentType: contentTypes[path.extname(key).slice(1)] ?? 'application/octet-stream',
          // Keys are content hashes: if the file is already there, it is the same file.
          IfNoneMatch: '*',
        }));
      } catch (error) {
        if (!(error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412)) failed('upload', error);
      }
      await recordPut(key, size);
    },
    async url(key) {
      const link = await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: objectKey(key) }), { expiresIn: linkLifetime });
      recordRead();
      return link;
    },
    async remove(key) {
      // Deleting a missing object is not an error on R2.
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey(key) })).catch(error => failed('delete', error));
      await recordRemove(key);
    },
  };
}
