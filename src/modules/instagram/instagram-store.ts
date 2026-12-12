// Connected Instagram accounts (one per studio user, and each Instagram account in one studio only) and the posts
// waiting for, or done by, the publish queue.
import mongoose, { Schema } from 'mongoose';

const accountSchema = new Schema({
  userId: { type: String, required: true, unique: true, immutable: true },
  igUserId: { type: String, required: true, unique: true },
  username: { type: String, required: true },
  name: String,
  accountType: String,
  pictureUrl: String,
  /** Unified login only: the id Meta's deauthorize / data-deletion callbacks name. */
  metaUserId: { type: String, index: true },
  /** The login token, encrypted (token-box.ts). */
  tokenBox: { type: String, required: true },
  tokenExpiresAt: { type: Date, required: true },
  tokenRefreshedAt: { type: Date, required: true },
  /** 'expired': the login stopped working; the user must connect again. */
  status: { type: String, enum: ['active', 'expired'], default: 'active' },
  connectedAt: { type: Date, default: () => new Date() },
}, { timestamps: true, versionKey: false, collection: 'instagram_accounts' });

export const InstagramAccount = mongoose.model('InstagramAccount', accountSchema);

export const postStatuses = ['scheduled', 'processing', 'published', 'failed', 'cancelled'] as const;
export type PostStatus = typeof postStatuses[number];
/** Posts that still hold a place in the user's limit and keep their video file. */
export const pendingStatuses: PostStatus[] = ['scheduled', 'processing'];

const postSchema = new Schema({
  userId: { type: String, required: true, index: true },
  reelId: { type: String, required: true, index: true },
  reelTitle: String,
  igUserId: { type: String, required: true },
  username: String,
  versionN: Number,
  /** The reel version's stored video (its path, e.g. /media/runs/<reel>/<file>.mp4). */
  mediaUrl: { type: String, required: true },
  caption: { type: String, default: '' },
  shareToFeed: { type: Boolean, default: true },
  /** When it goes out ("now" is the moment it was approved). */
  publishAt: { type: Date, required: true },
  scheduled: { type: Boolean, default: false },
  status: { type: String, enum: postStatuses, default: 'scheduled' },
  containerId: String,
  containerAt: Date,
  mediaId: String,
  permalink: String,
  error: String,
  attempts: { type: Number, default: 0 },
  nextCheckAt: Date,
  lockedAt: Date,
  publishedAt: Date,
}, { timestamps: true, versionKey: false, collection: 'instagram_posts' });
postSchema.index({ status: 1, publishAt: 1 });

export const InstagramPost = mongoose.model('InstagramPost', postSchema);

export const publishLimits = { scheduleDaysAhead: 10, pendingPerUser: 10, minLeadMinutes: 5 } as const;

/** Versions (by video path) a pending post still needs, so trimming old versions keeps their files. */
export async function pinnedVersions(reelId: string): Promise<Set<string>> {
  const posts = await InstagramPost.find({ reelId, status: { $in: pendingStatuses } }, { mediaUrl: 1 }).lean();
  return new Set(posts.map(post => post.mediaUrl));
}

/** Cancels the reel's posts that have not gone to Instagram yet (the reel was deleted). */
export async function cancelReelPosts(userId: string, reelId: string, reason: string) {
  const result = await InstagramPost.updateMany({ userId, reelId, status: 'scheduled', containerId: { $exists: false } },
    { $set: { status: 'cancelled', error: reason }, $unset: { lockedAt: '' } });
  return result.modifiedCount;
}

export function postView(post: any) {
  return {
    id: String(post._id), reelId: post.reelId, reelTitle: post.reelTitle ?? null, version: post.versionN ?? null,
    caption: post.caption ?? '', shareToFeed: post.shareToFeed !== false, username: post.username ?? null,
    publishAt: post.publishAt, scheduled: Boolean(post.scheduled), status: post.status as PostStatus,
    permalink: post.permalink ?? null, error: post.error ?? null, publishedAt: post.publishedAt ?? null, createdAt: post.createdAt,
  };
}

export function accountView(account: any) {
  if (!account) return null;
  return {
    username: account.username, name: account.name ?? null, accountType: account.accountType ?? null,
    pictureUrl: account.pictureUrl ?? null, status: account.status, connectedAt: account.connectedAt,
    tokenExpiresAt: account.tokenExpiresAt,
  };
}

export const initInstagramStorage = () => Promise.all([InstagramAccount.init(), InstagramPost.init()]);
