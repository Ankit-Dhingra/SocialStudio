// /api/instagram: connect an Instagram professional account (no Facebook needed), publish or schedule a reel to it,
// and Meta's deauthorize / data-deletion callbacks. Publishing costs no credits.
import { createHash } from 'node:crypto';
import express, { type RequestHandler } from 'express';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { captionIssues } from '../ai-script/post-caption.js';
import { accountId } from '../accounts/auth.js';
import { readStoredReel, reelMedia, shownVideo } from '../storage/reel-store.js';
import { canPublish, instagramApi, instagramConfig, InstagramError, type Fetch } from './instagram-api.js';
import {
  accountView, cancelReelPosts, InstagramAccount, InstagramPost, pendingStatuses, postView, publishLimits,
} from './instagram-store.js';
import { runPublishQueueSoon } from './publish-queue.js';
import { checkLoginState, loginState, readSignedRequest, sealToken } from './token-box.js';

interface Options {
  auth: { api: RequestHandler[] };
  frontendOrigin: string;
  fetcher?: Fetch;
  env?: NodeJS.ProcessEnv;
  /** Swappable in tests: the user's reel, and whether videos are in cloud storage Instagram can download from. */
  findReel?: (userId: string, reelId: string) => Promise<ScriptSession | null>;
  cloudVideos?: () => boolean;
}

const day = 86_400_000;

/** The user's reel, from memory or (with cloud storage) the database; null when it is not theirs. */
async function ownReel(userId: string, reelId: string): Promise<ScriptSession | null> {
  if (!/^session_[A-Za-z0-9-]{8,80}$/.test(reelId)) return null;
  const cached = masterScriptService.getCachedSession(reelId);
  if (cached) return cached.userId === userId ? cached : null;
  if (reelMedia) return (await readStoredReel(userId, reelId))?.session as ScriptSession ?? null;
  const session = masterScriptService.getSession(reelId);
  return session?.userId === userId ? session : null;
}

export function instagramRouter({ auth, frontendOrigin, fetcher, env = process.env, findReel = ownReel, cloudVideos = () => Boolean(reelMedia) }: Options) {
  const router = express.Router();
  const config = () => instagramConfig(env);
  const api = () => { const c = config(); return c ? instagramApi(c, fetcher) : null; };
  const formBody = express.urlencoded({ extended: false, limit: '10kb' });
  const needsSetup = (res: express.Response) => res.status(503).json({ code: 'not-configured', error: "Instagram publishing isn't set up on this server yet." });
  const handle = (fn: (req: express.Request, res: express.Response) => Promise<unknown>): RequestHandler =>
    (req, res, next) => { fn(req, res).catch(next); };

  // ── Public: Instagram's login sends the browser back here; the dashboard finishes the connection while signed in,
  // so a login link sent by someone else can never attach an Instagram account to their studio account.
  router.get('/callback', (req, res) => {
    const query = new URLSearchParams({ instagram: 'callback' });
    const code = typeof req.query.code === 'string' ? req.query.code.replace(/#_$/, '') : '';
    if (code) query.set('code', code);
    if (typeof req.query.state === 'string') query.set('state', req.query.state);
    if (!code) query.set('error', String(req.query.error_reason || req.query.error || 'cancelled').slice(0, 60));
    res.redirect(302, `${frontendOrigin}/?${query}`);
  });

  // Meta calls these when a person removes the app from their Instagram settings or asks for their data to be deleted.
  async function forget(req: express.Request) {
    const c = config();
    const who = c && readSignedRequest(req.body?.signed_request, c.appSecret);
    if (!who) return null;
    // Instagram login names the Instagram account; unified login names its own login id.
    const account = await InstagramAccount.findOneAndDelete({ $or: [{ igUserId: who.userId }, { metaUserId: who.userId }] }).lean();
    if (account) {
      await InstagramPost.updateMany({ userId: account.userId, status: 'scheduled' }, { $set: { status: 'cancelled', error: 'Instagram was disconnected.' } });
    }
    return who.userId;
  }
  router.post('/deauthorize', formBody, handle(async (req, res) => {
    if (!(await forget(req))) return res.sendStatus(400);
    res.sendStatus(200);
  }));
  router.post('/data-deletion', formBody, handle(async (req, res) => {
    const igUserId = await forget(req);
    if (!igUserId) return res.sendStatus(400);
    const code = createHash('sha256').update(`${igUserId}:${Date.now()}`).digest('hex').slice(0, 16);
    res.json({ url: `${frontendOrigin}/api/instagram/deletion/${code}`, confirmation_code: code });
  }));
  router.get('/deletion/:code', (req, res) => {
    res.type('text/plain').send(`Deletion request ${req.params.code.replace(/[^a-f0-9]/g, '').slice(0, 16)}: your Instagram login and scheduled posts were removed from SocialStudio.`);
  });

  // ── Signed in from here on.
  router.use(...auth.api);

  router.get('/account', handle(async (_req, res) => {
    const userId = accountId(res);
    const [account, pending] = await Promise.all([
      InstagramAccount.findOne({ userId }).lean(),
      InstagramPost.countDocuments({ userId, status: { $in: pendingStatuses } }),
    ]);
    res.json({ configured: Boolean(config()), account: accountView(account), pending, limits: publishLimits });
  }));

  router.post('/connect', handle(async (_req, res) => {
    const c = config();
    if (!c) return needsSetup(res);
    res.json({ url: instagramApi(c, fetcher).authorizeUrl(loginState(accountId(res), c.appSecret)) });
  }));

  router.post('/complete', handle(async (req, res) => {
    const c = config();
    const client = api();
    if (!c || !client) return needsSetup(res);
    const userId = accountId(res);
    const { code, state } = req.body ?? {};
    if (!checkLoginState(state, userId, c.appSecret)) return res.status(400).json({ error: 'This Instagram login link has expired or belongs to someone else. Click Connect Instagram again.' });
    if (typeof code !== 'string' || !code || code.length > 2000) return res.status(400).json({ error: 'Instagram did not send a login code. Try connecting again.' });
    let login, profile;
    try {
      login = await client.exchangeCode(code);
      profile = await client.profile(login.token);
    } catch (error) {
      return res.status(502).json({ error: `Instagram refused the connection: ${(error as Error).message}` });
    }
    if (!canPublish(profile.accountType)) {
      return res.status(400).json({ code: 'not-professional', error: `@${profile.username} is a personal account. In the Instagram app, switch it to a Creator or Business account (Settings → Account type and tools), then connect again.` });
    }
    const takenBy = await InstagramAccount.findOne({ igUserId: profile.igUserId }, { userId: 1 }).lean();
    if (takenBy && takenBy.userId !== userId) return res.status(409).json({ error: `@${profile.username} is already connected to another SocialStudio account. Disconnect it there first.` });
    const current = await InstagramAccount.findOne({ userId }, { igUserId: 1, username: 1 }).lean();
    if (current && current.igUserId !== profile.igUserId) return res.status(409).json({ error: `You already connected @${current.username}. Disconnect it first to connect @${profile.username}.` });
    const now = new Date();
    try {
      await InstagramAccount.updateOne({ userId }, {
        $set: {
          igUserId: profile.igUserId, username: profile.username, name: profile.name, accountType: profile.accountType,
          pictureUrl: profile.pictureUrl, ...(profile.metaUserId ? { metaUserId: profile.metaUserId } : {}), tokenBox: sealToken(login.token), tokenExpiresAt: login.expiresAt, tokenRefreshedAt: now, status: 'active',
        },
        $setOnInsert: { userId, connectedAt: now },
      }, { upsert: true });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return res.status(409).json({ error: `@${profile.username} is already connected to another SocialStudio account.` });
      throw error;
    }
    res.json({ account: accountView(await InstagramAccount.findOne({ userId }).lean()) });
  }));

  router.delete('/account', handle(async (_req, res) => {
    const userId = accountId(res);
    const account = await InstagramAccount.findOneAndDelete({ userId }).lean();
    const cancelled = account ? (await InstagramPost.updateMany({ userId, status: 'scheduled', containerId: { $exists: false } },
      { $set: { status: 'cancelled', error: 'Instagram was disconnected.' } })).modifiedCount : 0;
    res.json({ disconnected: Boolean(account), cancelled });
  }));

  router.get('/posts', handle(async (req, res) => {
    const userId = accountId(res);
    const reelId = typeof req.query.reelId === 'string' ? req.query.reelId : undefined;
    const [pending, recent] = await Promise.all([
      InstagramPost.find({ userId, status: { $in: pendingStatuses }, ...(reelId ? { reelId } : {}) }).sort({ publishAt: 1 }).lean(),
      InstagramPost.find({ userId, status: { $nin: pendingStatuses }, ...(reelId ? { reelId } : {}) }).sort({ updatedAt: -1 }).limit(20).lean(),
    ]);
    res.json({ pending: pending.map(postView), recent: recent.map(postView) });
  }));

  /** Checks the time asked for: "now", or between a few minutes and 10 days ahead. */
  function publishTime(body: any, now = Date.now()): Date | string {
    if (body?.when !== 'schedule') return new Date(now);
    const at = new Date(String(body?.publishAt ?? ''));
    if (Number.isNaN(at.getTime())) return 'Pick a date and time.';
    if (at.getTime() < now + publishLimits.minLeadMinutes * 60_000) return `Pick a time at least ${publishLimits.minLeadMinutes} minutes from now, or publish now.`;
    if (at.getTime() > now + publishLimits.scheduleDaysAhead * day) return `You can schedule up to ${publishLimits.scheduleDaysAhead} days ahead.`;
    return at;
  }
  const captionOf = (body: any) => typeof body?.caption === 'string' ? body.caption.replace(/\r\n?/g, '\n').trim() : '';

  router.post('/posts', handle(async (req, res) => {
    if (!config()) return needsSetup(res);
    if (!cloudVideos()) return res.status(503).json({ error: 'Publishing needs cloud storage for videos, so Instagram can download them.' });
    const userId = accountId(res);
    const account = await InstagramAccount.findOne({ userId }).lean();
    if (!account) return res.status(409).json({ code: 'not-connected', error: 'Connect your Instagram account first.' });
    if (account.status === 'expired') return res.status(409).json({ code: 'expired', error: 'Your Instagram login has expired. Connect Instagram again first.' });
    const reel = await findReel(userId, String(req.body?.reelId ?? ''));
    if (!reel) return res.status(404).json({ error: 'Reel not found.' });
    const versionN = Number(req.body?.version);
    const version = Number.isInteger(versionN) ? reel.versions?.find(v => v.n === versionN) : reel.versions?.at(-1);
    const mediaUrl = version?.mediaUrl ?? (Number.isInteger(versionN) ? undefined : shownVideo(reel));
    if (!mediaUrl) return res.status(400).json({ error: 'Render the reel before publishing it.' });
    const caption = captionOf(req.body);
    const issues = captionIssues(caption);
    if (issues.length) return res.status(400).json({ error: issues.join(' ') });
    const at = publishTime(req.body);
    if (typeof at === 'string') return res.status(400).json({ error: at });
    const scheduled = req.body?.when === 'schedule';
    const pending = await InstagramPost.countDocuments({ userId, status: { $in: pendingStatuses } });
    if (pending >= publishLimits.pendingPerUser) {
      return res.status(429).json({ code: 'limit', error: `You already have ${pending} reels waiting to post. Wait for one to go out or cancel one (at most ${publishLimits.pendingPerUser}).` });
    }
    const post = await InstagramPost.create({
      userId, reelId: reel.id, reelTitle: reel.sevenKeyScript?.title ?? null, igUserId: account.igUserId, username: account.username,
      versionN: version?.n, mediaUrl, caption, shareToFeed: req.body?.shareToFeed !== false, publishAt: at, scheduled, status: 'scheduled',
    });
    if (!scheduled) runPublishQueueSoon();
    res.status(201).json({ post: postView(post.toObject()) });
  }));

  router.get('/posts/:id', handle(async (req, res) => {
    const post = await findOwnPost(req, res);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    res.json({ post: postView(post) });
  }));

  async function findOwnPost(req: express.Request, res: express.Response) {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) return null;
    return InstagramPost.findOne({ _id: req.params.id, userId: accountId(res) }).lean();
  }

  // Change a scheduled post's time or caption (not once it has started going out).
  router.patch('/posts/:id', handle(async (req, res) => {
    const post = await findOwnPost(req, res);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    const set: Record<string, unknown> = {};
    if (req.body?.caption !== undefined) {
      const caption = captionOf(req.body);
      const issues = captionIssues(caption);
      if (issues.length) return res.status(400).json({ error: issues.join(' ') });
      set.caption = caption;
    }
    if (req.body?.publishAt !== undefined) {
      const at = publishTime({ when: 'schedule', publishAt: req.body.publishAt });
      if (typeof at === 'string') return res.status(400).json({ error: at });
      set.publishAt = at;
      set.scheduled = true;
    }
    if (typeof req.body?.shareToFeed === 'boolean') set.shareToFeed = req.body.shareToFeed;
    const updated = await InstagramPost.findOneAndUpdate({ _id: post._id, status: 'scheduled', lockedAt: { $exists: false }, containerId: { $exists: false } },
      { $set: set }, { new: true }).lean();
    if (!updated) return res.status(409).json({ error: 'This post is already going out and can no longer be changed.' });
    res.json({ post: postView(updated) });
  }));

  router.delete('/posts/:id', handle(async (req, res) => {
    const post = await findOwnPost(req, res);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    const updated = await InstagramPost.findOneAndUpdate({ _id: post._id, status: 'scheduled', lockedAt: { $exists: false }, containerId: { $exists: false } },
      { $set: { status: 'cancelled', error: 'Cancelled by you.' } }, { new: true }).lean();
    if (!updated) return res.status(409).json({ error: 'This post is already going out and can no longer be cancelled.' });
    res.json({ post: postView(updated) });
  }));

  router.use(((error, _req, res, next) => {
    if (!(error instanceof InstagramError)) return next(error);
    res.status(502).json({ error: error.message });
  }) as express.ErrorRequestHandler);

  return router;
}

export { cancelReelPosts };
