import { createReadStream } from 'node:fs';
import { lstat, open, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable, Transform } from 'node:stream';
// import type { ReadableStream as NodeReadableStream } from 'node:stream/web'; // used by the Cloudinary driver below
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { checkRoom, recordPut, recordRead, recordRemove } from './storage-meter.js';
// Cloudinary was the earlier driver; its code is kept, switched off, at the end of this file.
// import { v2 as cloudinary } from 'cloudinary';

const keyPattern = /^[a-f0-9]{64}\.(?:mp4|mp3|wav|png|jpg|webp|svg)$/;
const linkLifetime = 15 * 60;
const maxAssetBytes = 100 * 1024 * 1024;
// const cloudinaryVideoBytes = 100_000_000;
// const cloudinaryImageBytes = 10_000_000;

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
 * tier runs out. Set PRIVATE_MEDIA_DRIVER=r2 with R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.
 */
export function privateMediaFromEnv(env: NodeJS.ProcessEnv = process.env): PrivateMedia | undefined {
  if (!env.PRIVATE_MEDIA_DRIVER) return undefined;
  if (env.PRIVATE_MEDIA_DRIVER !== 'r2') throw new Error('Hosted private media must use the r2 driver (Cloudinary is switched off).');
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

// ---------- Cloudinary driver: switched off 14 Dec 2026 (storage moved to Cloudflare R2); kept for reference ----------

// function cloudinaryUploadLimit(value: string | undefined, maximum: number, setting: string) {
//   if (value === undefined || value === '') return maximum;
//   const limit = Number(value);
//   if (!/^\d+$/.test(value) || !Number.isSafeInteger(limit) || limit < 1 || limit > maximum) {
//     throw new Error(`${setting} must be a positive byte count up to ${maximum}.`);
//   }
//   return limit;
// }
//
// function cloudinaryMediaFromEnv(env: NodeJS.ProcessEnv = process.env): PrivateMedia | undefined {
//   if (!env.PRIVATE_MEDIA_DRIVER) return undefined;
//   if (env.PRIVATE_MEDIA_DRIVER !== 'cloudinary') throw new Error('Hosted private media must use the Cloudinary driver.');
//   const cloudName = env.CLOUDINARY_CLOUD_NAME;
//   const apiKey = env.CLOUDINARY_API_KEY;
//   const apiSecret = env.CLOUDINARY_API_SECRET;
//   const prefix = env.CLOUDINARY_PRIVATE_PREFIX ?? 'socialstudio-private';
//   if (!cloudName || !/^[a-z0-9][a-z0-9_-]*$/.test(cloudName) || !apiKey || !/^\d+$/.test(apiKey) ||
//       !apiSecret?.trim() || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(prefix)) {
//     throw new Error('Required private Cloudinary configuration is invalid or missing.');
//   }
//   const credentials = { cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret };
//   const deliveryType = 'authenticated' as const;
//   const imageUploadLimit = cloudinaryUploadLimit(env.CLOUDINARY_MAX_IMAGE_UPLOAD_BYTES, cloudinaryImageBytes,
//     'CLOUDINARY_MAX_IMAGE_UPLOAD_BYTES');
//   const videoUploadLimit = cloudinaryUploadLimit(env.CLOUDINARY_MAX_VIDEO_UPLOAD_BYTES, cloudinaryVideoBytes,
//     'CLOUDINARY_MAX_VIDEO_UPLOAD_BYTES');
//
//   function asset(key: string) {
//     assertKey(key);
//     const extension = path.extname(key);
//     const resourceType = /\.(mp4|mp3|wav)$/.test(extension) ? 'video' as const : 'image' as const;
//     return {
//       publicId: `${prefix}/${key.replace('.', '-')}`,
//       format: extension.slice(1),
//       resourceType,
//       maxBytes: resourceType === 'video' ? cloudinaryVideoBytes : cloudinaryImageBytes,
//     };
//   }
//
//   function signedUrl({ publicId, format, resourceType }: ReturnType<typeof asset>) {
//     return cloudinary.utils.private_download_url(publicId, format, {
//       ...credentials, type: deliveryType, resource_type: resourceType,
//       expires_at: Math.floor(Date.now() / 1000) + linkLifetime,
//     });
//   }
//
//   async function download(entry: ReturnType<typeof asset>, range?: string) {
//     const response = await fetch(signedUrl(entry), { headers: range ? { Range: range } : undefined,
//       redirect: 'error', signal: AbortSignal.timeout(60_000) }).catch(() => {
//       throw new Error('Cloudinary private media download failed.');
//     });
//     if (!response.ok || !response.body || (!range && response.status !== 200)) {
//       await response.body?.cancel();
//       throw new Error('Cloudinary private media download failed.');
//     }
//     return response;
//   }
//
//   return {
//     async verify(key) {
//       const entry = asset(key);
//       const response = await download(entry, 'bytes=0-0');
//       const total = response.status === 206
//         ? /^bytes 0-0\/(\d+)$/.exec(response.headers.get('content-range') ?? '')?.[1]
//         : response.headers.get('content-length');
//       await response.body!.cancel();
//       const size = Number(total);
//       if (!Number.isSafeInteger(size) || size < 1 || size > entry.maxBytes) throw new Error('Invalid stored media size.');
//     },
//     async get(key, target) {
//       const entry = asset(key);
//       const response = await download(entry);
//       const file = await open(target, 'wx', 0o600).catch(async error => {
//         await response.body!.cancel();
//         throw error;
//       });
//       let bytes = 0;
//       const bound = new Transform({
//         transform(chunk: Buffer, _encoding, callback) {
//           bytes += chunk.length;
//           if (bytes > entry.maxBytes) return callback(new Error('Invalid stored media size.'));
//           callback(null, chunk);
//         },
//         flush(callback) { callback(bytes ? undefined : new Error('Invalid stored media size.')); },
//       });
//       try {
//         await pipeline(Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>), bound, file.createWriteStream());
//       } catch (error) {
//         await rm(target, { force: true });
//         throw error;
//       }
//     },
//     async put(key, source) {
//       const entry = asset(key);
//       await checkSource(source, entry.resourceType === 'video' ? videoUploadLimit : imageUploadLimit);
//       const result = await cloudinary.uploader.upload(path.resolve(source), {
//         ...credentials, type: deliveryType, resource_type: entry.resourceType,
//         public_id: entry.publicId, asset_folder: prefix, overwrite: false, timeout: 120_000,
//       }).catch((error: { message?: string; http_code?: number; error?: { message?: string; http_code?: number } }) => {
//         const reason = error?.error?.message ?? error?.message;
//         const code = error?.error?.http_code ?? error?.http_code;
//         throw new Error(`Cloudinary private media upload failed${code ? ` (HTTP ${code})` : ''}${reason ? `: ${String(reason).slice(0, 200)}` : '.'}`);
//       });
//       if (result.public_id !== entry.publicId || result.type !== deliveryType || result.format !== entry.format ||
//           result.resource_type !== entry.resourceType || !result.bytes || result.bytes > entry.maxBytes) {
//         throw new Error('Cloudinary returned an unexpected private media asset.');
//       }
//     },
//     async url(key) {
//       return signedUrl(asset(key));
//     },
//     async remove(key) {
//       const entry = asset(key);
//       const result = await cloudinary.uploader.destroy(entry.publicId, { ...credentials, type: deliveryType, resource_type: entry.resourceType, invalidate: true });
//       if (result?.result !== 'ok' && result?.result !== 'not found') throw new Error(`Cloudinary could not delete the file (${String(result?.result ?? 'no answer').slice(0, 60)}).`);
//     },
//   };
// }
