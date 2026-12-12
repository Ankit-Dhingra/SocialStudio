// The publish queue: posts whose time has come go to Instagram in two steps (Instagram fetches and processes the video,
// then we publish it), checked every few seconds. It also keeps each 60-day login fresh. Runs in the API process.
import { reelMedia, storedMediaUrl } from '../storage/reel-store.js';
import { instagramApi, instagramConfig, InstagramError, type InstagramApi } from './instagram-api.js';
import { InstagramAccount, InstagramPost } from './instagram-store.js';
import { openToken, sealToken } from './token-box.js';

export interface PublishDeps {
  api: InstagramApi;
  /** A link Instagram can download the video from (signed, short-lived). */
  videoLink: (post: { userId: string; reelId: string; mediaUrl: string }) => Promise<string | null | undefined>;
  now?: () => number;
}

const tickMs = 10_000;
const staleLockMs = 5 * 60_000;
const processingLimitMs = 30 * 60_000;
const checkEveryMs = 15_000;
const retryAfterMs = [60_000, 5 * 60_000, 15 * 60_000];
const refreshAfterMs = 7 * 86_400_000;

export const reconnectMessage = 'Your Instagram login has expired or was removed. Connect Instagram again, then publish this reel again.';

/** The stored video's signed address (cloud storage only: Instagram cannot reach this computer). */
export async function storedVideoLink(post: { userId: string; reelId: string; mediaUrl: string }) {
  if (!reelMedia) return null;
  const source = post.mediaUrl.split(/[?#]/, 1)[0];
  return storedMediaUrl(post.userId, post.reelId, source.startsWith('/') ? source : `/${source}`);
}

async function finish(id: unknown, set: Record<string, unknown>) {
  await InstagramPost.updateOne({ _id: id }, { $set: set, $unset: { lockedAt: '', nextCheckAt: '' } });
}

/** One step for one claimed post: create the container, check it, or publish it. */
export async function publishStep(post: any, deps: PublishDeps) {
  const now = deps.now?.() ?? Date.now();
  const fail = (error: string) => finish(post._id, { status: 'failed', error });
  try {
    const account = await InstagramAccount.findOne({ userId: post.userId }).lean();
    if (!account || account.igUserId !== post.igUserId) return fail('This Instagram account is no longer connected. Connect it again, then publish this reel again.');
    if (account.status === 'expired' || account.tokenExpiresAt.getTime() <= now) return fail(reconnectMessage);
    const token = openToken(account.tokenBox);

    if (!post.containerId) {
      const videoUrl = await deps.videoLink(post);
      if (!videoUrl) return fail("This version's video file is no longer stored. Render the reel again and publish the new version.");
      const containerId = await deps.api.createReel(post.igUserId, token, { videoUrl, caption: post.caption ?? '', shareToFeed: post.shareToFeed !== false });
      await InstagramPost.updateOne({ _id: post._id }, {
        $set: { status: 'processing', containerId, containerAt: new Date(now), nextCheckAt: new Date(now + checkEveryMs), attempts: 0 },
        $unset: { lockedAt: '', error: '' },
      });
      return;
    }

    const state = await deps.api.containerStatus(post.containerId, token);
    if (state.code === 'FINISHED' || state.code === 'PUBLISHED') {
      const mediaId = await deps.api.publish(post.igUserId, post.containerId, token);
      const permalink = await deps.api.permalink(mediaId, token).catch(() => undefined);
      return finish(post._id, { status: 'published', mediaId, permalink, publishedAt: new Date(now), error: null });
    }
    if (state.code === 'ERROR' || state.code === 'EXPIRED') {
      return fail(`Instagram could not process the video${state.detail ? ` (${state.detail})` : ''}. Try publishing again.`);
    }
    if (post.containerAt && now - new Date(post.containerAt).getTime() > processingLimitMs) {
      return fail('Instagram took too long to process the video. Try publishing again.');
    }
    await InstagramPost.updateOne({ _id: post._id }, { $set: { nextCheckAt: new Date(now + checkEveryMs) }, $unset: { lockedAt: '' } });
  } catch (error) {
    if (error instanceof InstagramError && error.expired) {
      await InstagramAccount.updateOne({ userId: post.userId }, { $set: { status: 'expired' } });
      return fail(reconnectMessage);
    }
    const attempts = (post.attempts ?? 0) + 1;
    const message = (error as Error).message || 'Instagram did not answer.';
    console.warn(`[Instagram] Post ${post._id} try ${attempts} failed: ${message}`);
    if (attempts > retryAfterMs.length) return fail(`Publishing failed: ${message}`);
    await InstagramPost.updateOne({ _id: post._id }, {
      $set: { attempts, error: message, nextCheckAt: new Date(now + retryAfterMs[attempts - 1]) }, $unset: { lockedAt: '' },
    });
  }
}

/** Claims the next due post (or one waiting for its next check) so only one worker handles it. */
export async function claimDuePost(now = Date.now()) {
  return InstagramPost.findOneAndUpdate({
    status: { $in: ['scheduled', 'processing'] },
    publishAt: { $lte: new Date(now) },
    lockedAt: { $exists: false },
    $or: [{ nextCheckAt: { $exists: false } }, { nextCheckAt: null }, { nextCheckAt: { $lte: new Date(now) } }],
  }, { $set: { lockedAt: new Date(now) } }, { sort: { publishAt: 1 }, new: true }).lean();
}

/** Runs every due step (at most `limit`), after freeing posts whose worker stopped mid-step. */
export async function runDuePosts(deps: PublishDeps, limit = 20) {
  const now = deps.now?.() ?? Date.now();
  await InstagramPost.updateMany({ lockedAt: { $lt: new Date(now - staleLockMs) } }, { $unset: { lockedAt: '' } });
  let done = 0;
  for (; done < limit; done++) {
    const post = await claimDuePost(now);
    if (!post) break;
    await publishStep(post, deps);
  }
  return done;
}

/** Renews logins older than a week (Instagram allows it once a token is a day old); marks dead ones expired. */
export async function refreshLogins(api: InstagramApi, now = Date.now()) {
  await InstagramAccount.updateMany({ status: 'active', tokenExpiresAt: { $lte: new Date(now) } }, { $set: { status: 'expired' } });
  const due = await InstagramAccount.find({ status: 'active', tokenRefreshedAt: { $lte: new Date(now - refreshAfterMs) } }).lean();
  for (const account of due) {
    try {
      const fresh = await api.refresh(openToken(account.tokenBox));
      await InstagramAccount.updateOne({ _id: account._id }, { $set: { tokenBox: sealToken(fresh.token), tokenExpiresAt: fresh.expiresAt, tokenRefreshedAt: new Date(now) } });
    } catch (error) {
      if (error instanceof InstagramError && error.expired) await InstagramAccount.updateOne({ _id: account._id }, { $set: { status: 'expired' } });
      else console.warn(`[Instagram] Could not renew the login of @${account.username}: ${(error as Error).message}`);
    }
  }
  return due.length;
}

let kick: (() => void) | undefined;
/** Runs the queue now (after "Publish now"), instead of at the next tick. */
export const runPublishQueueSoon = () => kick?.();

export function startPublishWorker() {
  const config = instagramConfig();
  if (!config) return;
  const deps: PublishDeps = { api: instagramApi(config), videoLink: storedVideoLink };
  let running = false;
  let lastRefresh = 0;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runDuePosts(deps);
      if (Date.now() - lastRefresh > 3_600_000) { lastRefresh = Date.now(); await refreshLogins(deps.api); }
    } catch (error) {
      console.error('[Instagram] Publish queue tick failed:', error);
    } finally { running = false; }
  };
  kick = () => { void tick(); };
  setInterval(tick, tickMs).unref();
  void tick();
  console.log('[Instagram] Publish queue started.');
}
