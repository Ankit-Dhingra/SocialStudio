import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, realpath, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import mongoose, { Types } from 'mongoose';
import type { ScriptSession } from '../ai-script/master-script-service.js';
import { sessionIdPattern } from '../pipeline/session-owner.js';
import { privateMediaFromEnv, type PrivateMedia } from './private-media.js';

type ReelRecord = {
  _id: string;
  userId: Types.ObjectId;
  updatedAt: number;
  session: ScriptSession;
  summary: ReturnType<typeof summarizeReel>;
  media: { source: string; key: string }[];
  deletedAt?: Date;
};

export const reelMedia = process.env.NODE_ENV === 'test' ? undefined : privateMediaFromEnv();

function collection() {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Reel database is unavailable.');
  return db.collection<ReelRecord>('videos');
}

export const initReelStorage = () => collection().createIndex({ userId: 1, deletedAt: 1, updatedAt: -1 });

/** The video to show: the finished render, or while a new one renders, the newest earlier version. */
export function shownVideo(session: ScriptSession) {
  return session.renderState?.mediaUrl || session.versions?.at(-1)?.mediaUrl || null;
}

/** Where a reel stands, for the Drafts list. */
export function reelStage(session: ScriptSession) {
  const kit = session.kitVisuals;
  const status = session.renderState?.status;
  if (session.pictureWait?.refundedAt) return 'refunded';
  if (status === 'queued' || status === 'rendering') return 'rendering';
  if (status === 'failed') return 'render-failed';
  if (session.pictureWait || (kit && kit.spec.assets.some(asset => !kit.assets[asset.id]?.url))) return 'pictures';
  if (kit) return 'scenes';
  if (session.kitDraft) return 'scenes-partial';
  if (session.audioResult) return 'voice';
  if (session.storyboard?.scenes?.length) return 'script';
  return 'started';
}

export function summarizeReel(session: ScriptSession) {
  return {
    stage: reelStage(session),
    id: session.id, jobId: session.jobId || session.job?.id, topic: session.topic, angle: session.angle,
    title: session.storyboard?.title || session.topic, finalized: session.finalized || false,
    hasAudio: Boolean(session.audioResult), hasVideo: Boolean(shownVideo(session)),
    mediaUrl: shownVideo(session), renderStatus: session.renderState?.status || 'idle',
    versions: session.versions?.length ?? 0, genre: session.genre ?? null,
    waitingForPictures: Boolean(session.pictureWait && !session.pictureWait.refundedAt), refunded: Boolean(session.pictureWait?.refundedAt),
    duration: Number.isFinite(session.renderState?.qa?.durationSec)
      ? `${Math.round(session.renderState?.qa?.durationSec)}s`
      : session.storyboard?.estimatedDurationSec ? `${session.storyboard.estimatedDurationSec}s` : undefined,
    scenesCount: session.storyboard?.scenes?.length || 0, sevenKeyScript: session.sevenKeyScript,
    hasStoryboard: Boolean(session.storyboard?.scenes?.length), job: session.job,
    updatedAt: session.updatedAt, createdAt: session.createdAt,
  };
}

const filter = (userId: string) => ({ userId: new Types.ObjectId(userId), deletedAt: { $exists: false } });

export async function listStoredReels(userId: string) {
  const records = await collection().find(filter(userId), { projection: { summary: 1 } }).sort({ updatedAt: -1 }).toArray();
  // Summaries saved before a field existed are rebuilt from the stored reel (and saved, so this happens once).
  const stale = records.filter(record => !(record.summary as any)?.stage).map(record => record._id);
  if (stale.length) {
    const fresh = await collection().find({ ...filter(userId), _id: { $in: stale } }, { projection: { session: 1 } }).toArray();
    for (const record of fresh) {
      if (!record.session) continue;
      const summary = summarizeReel(record.session);
      const target = records.find(item => item._id === record._id);
      if (target) target.summary = summary;
      await collection().updateOne({ _id: record._id }, { $set: { summary } });
    }
  }
  return records.map(record => record.summary);
}

/** Titles of a user's reels by id, deleted ones included (the credit history still names them). */
export async function reelTitles(userId: string, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map<string, { title: string; deleted: boolean }>();
  const records = await collection().find({ userId: new Types.ObjectId(userId), _id: { $in: unique } }, { projection: { 'summary.title': 1, deletedAt: 1 } }).toArray();
  return new Map(records.map(record => [record._id, { title: record.summary?.title || 'Untitled reel', deleted: !!record.deletedAt }]));
}

export const readStoredReel = (userId: string, id: string) => collection().findOne({ ...filter(userId), _id: id });

export async function removeStoredReel(userId: string, id: string) {
  const record = await collection().findOne({ ...filter(userId), _id: id }, { projection: { media: 1 } });
  const result = await collection().updateOne({ ...filter(userId), _id: id }, { $set: { deletedAt: new Date() } });
  if (result.modifiedCount !== 1) return false;
  // The record stays (the credit history names it); its files go.
  void removeReelFiles(id, (record?.media ?? []).map(entry => entry.key))
    .then(() => collection().updateOne({ _id: id }, { $set: { media: [] }, $unset: { session: '' } }))
    .catch(error => console.error(`[Reel store] Could not delete the files of ${id}:`, error));
  return true;
}

/** Deletes stored files by key, and the reel's local working folders when no sources are given. */
export async function removeReelFiles(id: string, keys: string[], sources?: string[]) {
  if (!sessionIdPattern.test(id)) throw new Error('Invalid reel ID.');
  for (const key of keys) {
    try { await reelMedia?.remove(key); } catch (error) { console.warn(`[Reel store] ${(error as Error).message}`); }
  }
  if (sources) {
    for (const source of sources) {
      const entry = mediaLocation(id, source);
      if (entry) await rm(entry.file, { force: true });
    }
    return;
  }
  for (const [, directory] of roots) {
    if (directory === 'media/generated-reel-visuals') continue;
    await rm(path.resolve(directory, id), { recursive: true, force: true });
  }
}

/** Deletes the files of versions that are no longer kept (local copy and stored copy). */
export async function removeVersionFiles(session: ScriptSession, mediaUrls: string[]) {
  if (!mediaUrls.length) return;
  const record = session.userId ? await collection().findOne({ _id: session.id }, { projection: { media: 1 } }) : null;
  const sources = mediaUrls.map(url => mediaLocation(session.id, url)?.source).filter((source): source is string => Boolean(source));
  const keys = (record?.media ?? []).filter(entry => sources.includes(entry.source)).map(entry => entry.key);
  await removeReelFiles(session.id, keys, sources);
}

const roots = [
  ['/media/runs/', 'media/runs'],
  ['/audio/runs/', 'remotion/public/audio/runs'],
  ['/previews/', 'remotion/public/previews'],
  ['/generated-reel-visuals/', 'media/generated-reel-visuals'],
] as const;

function mediaLocation(id: string, value: string) {
  const pathname = value.split(/[?#]/, 1)[0];
  const source = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const root = roots.find(([prefix]) => source.startsWith(prefix));
  if (!root) return undefined;
  const [prefix, directory] = root;
  const relative = source.slice(prefix.length);
  if (!/^[a-zA-Z0-9_./-]+\.(mp4|mp3|wav|png|jpg|webp|svg)$/.test(relative) ||
      relative.split('/').some(part => !part || part === '.' || part === '..')) return undefined;
  if (prefix === '/generated-reel-visuals/' ? !/^[a-f0-9]{64}\.[a-z0-9]+$/.test(relative) : !relative.startsWith(`${id}/`)) return undefined;
  return { source, directory: path.resolve(directory), file: path.resolve(directory, relative), extension: path.extname(relative) };
}

function collectMedia(session: ScriptSession) {
  const found = new Map<string, NonNullable<ReturnType<typeof mediaLocation>>>();
  const add = (source: unknown) => {
    if (typeof source !== 'string') return;
    const location = mediaLocation(session.id, source);
    if (location) found.set(location.source, location);
  };
  add(session.renderState?.mediaUrl);
  for (const version of session.versions ?? []) add(version.mediaUrl);
  add(session.motionPreview?.mediaUrl);
  add(session.audioResult?.fullAudioUrl);
  for (const clip of session.audioResult?.clips ?? []) add(clip.url);
  for (const segment of session.timeline?.segments ?? []) add(segment.audioSrc);
  for (const preview of session.stillPreviews ?? []) {
    add(preview.url);
    for (const frame of preview.motionFrames ?? []) add(frame.url);
  }
  for (const asset of Object.values(session.kitVisuals?.assets ?? {})) add(asset.url);
  for (const still of session.kitVisuals?.stills ?? []) add(still.url);
  for (const shot of session.visualAssets?.shots.flat() ?? []) {
    add(shot.asset);
    add(shot.beatAsset);
    add(shot.clip?.asset);
    for (const layer of shot.vector?.layers ?? []) add(layer.asset);
    for (const layer of shot.layers?.subjects ?? []) add(layer.asset);
  }
  const serialized = JSON.stringify(session, function (key, value) {
    if (key === 'ownerDigest') return undefined;
    if (key === 'filePath' && typeof this.url === 'string') return mediaLocation(session.id, this.url)?.source ?? value;
    return value;
  });
  if (Buffer.byteLength(serialized) > 8 * 1024 * 1024) throw new Error('Reel metadata exceeds the storage limit.');
  return { data: JSON.parse(serialized) as ScriptSession, found };
}

async function uploadAsset(session: ScriptSession, entry: NonNullable<ReturnType<typeof mediaLocation>>, storage: PrivateMedia, legacy: boolean) {
  const [directory, file] = await Promise.all([realpath(entry.directory), realpath(entry.file)]).catch(error => {
    if (legacy && error.code === 'ENOENT') return [undefined, undefined];
    throw error;
  });
  if (!directory || !file) return undefined;
  const relative = path.relative(directory, file);
  if (!relative || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('Invalid reel media location.');
  const hash = createHash('sha256').update(`${session.userId}\0${session.id}\0${entry.source}\0`);
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  const key = `${hash.digest('hex')}${entry.extension}`;
  await storage.put(key, file);
  return { source: entry.source, key };
}

export async function saveStoredReel(session: ScriptSession, storage = reelMedia, legacy = false) {
  if (!storage || !session.userId) return;
  if (!sessionIdPattern.test(session.id)) throw new Error('Invalid reel ID.');
  const { data, found } = collectMedia(session);
  const userId = new Types.ObjectId(session.userId);
  const previous = await collection().findOne({ _id: session.id }, { projection: { userId: 1, media: 1, deletedAt: 1 } });
  if (previous && (previous.deletedAt || !previous.userId.equals(userId))) throw new Error('Reel ownership changed.');
  const media = new Map((previous?.media ?? []).map(entry => [entry.source, entry]));
  const pending = [...found.values()].filter(entry => !media.has(entry.source));
  for (let index = 0; index < pending.length; index += 3) {
    const uploads = await Promise.allSettled(pending.slice(index, index + 3).map(entry => uploadAsset(session, entry, storage, legacy)));
    for (const result of uploads) {
      if (result.status === 'rejected') throw result.reason;
      if (result.value) media.set(result.value.source, result.value);
    }
  }
  if (data.renderState?.mediaUrl && !media.has(mediaLocation(data.id, data.renderState.mediaUrl)?.source ?? '')) {
    throw new Error('The final video could not be saved to private storage.');
  }
  await collection().updateOne({ _id: session.id, ...filter(session.userId) }, {
    $set: { session: data, summary: summarizeReel(data), updatedAt: data.updatedAt,
      media: [...found.keys()].flatMap(source => media.get(source) ?? []) },
    $setOnInsert: { userId },
  }, { upsert: true });
}

export async function restoreRenderInputs(session: ScriptSession) {
  if (!reelMedia || !session.userId) return;
  const record = await readStoredReel(session.userId, session.id);
  for (const binding of record?.media ?? []) {
    if (!/^\/(audio\/runs|generated-reel-visuals)\/|^\/media\/runs\/[^/]+\/kit-assets\//.test(binding.source)) continue;
    const entry = mediaLocation(session.id, binding.source);
    if (!entry) continue;
    if (await lstat(entry.file).then(info => info.isFile()).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return false;
    })) continue;
    await mkdir(path.dirname(entry.file), { recursive: true });
    const temporary = `${entry.file}.${randomUUID()}.tmp`;
    try {
      await reelMedia.get(binding.key, temporary);
      await rename(temporary, entry.file);
    } finally { await rm(temporary, { force: true }); }
  }
  for (const clip of session.audioResult?.clips ?? []) {
    if (typeof clip.url === 'string') clip.filePath = mediaLocation(session.id, clip.url)?.file ?? clip.filePath;
  }
}

export async function storedMediaUrl(userId: string, id: string, source: string) {
  const record = await collection().findOne({ ...filter(userId), _id: id, 'media.source': source }, { projection: { 'media.$': 1 } });
  return record?.media[0] && reelMedia?.url(record.media[0].key);
}
