import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';
import mongoose from 'mongoose';
import { instagramApi, InstagramError, type InstagramConfig } from '../src/modules/instagram/instagram-api.js';
import { checkLoginState, loginState, openToken, readSignedRequest, sealToken } from '../src/modules/instagram/token-box.js';
import { createHmac, randomBytes } from 'node:crypto';

const config: InstagramConfig = { appId: 'app1', appSecret: 'secret1', redirectUri: 'https://studio.test/api/instagram/callback', graph: 'https://graph.instagram.com' };

/** A fake fetch: each call is answered by the first route whose pattern matches the URL. */
function fakeFetch(routes: Array<[RegExp, (url: string, body?: URLSearchParams) => { status?: number; body: unknown }]>, calls: string[] = []) {
  return (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const route = routes.find(([pattern]) => pattern.test(url));
    if (!route) throw new Error(`unexpected call ${url}`);
    const answer = route[1](url, init?.body as URLSearchParams | undefined);
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

describe('token box', () => {
  test('tokens are sealed with AES-GCM and any change is refused', () => {
    const key = randomBytes(32);
    const sealed = sealToken('IGQ-token', key);
    assert.equal(sealed.includes("IGQ-token"), false);
    assert.equal(openToken(sealed, key), 'IGQ-token');
    const parts = sealed.split(':');
    parts[3] = Buffer.from('IGQ-tokem').toString('base64');
    assert.throws(() => openToken(parts.join(':'), key));
    assert.throws(() => openToken(sealed, randomBytes(32)));
  });

  test('a login state works only for the user who started it, signed by us, in time', () => {
    const state = loginState('user_a', 'secret1', 1_000);
    assert.equal(checkLoginState(state, 'user_a', 'secret1', 2_000), true);
    assert.equal(checkLoginState(state, 'user_b', 'secret1', 2_000), false, 'someone else');
    assert.equal(checkLoginState(state, 'user_a', 'other-secret', 2_000), false, 'not signed by us');
    assert.equal(checkLoginState(state, 'user_a', 'secret1', 1_000 + 16 * 60_000), false, 'too late');
    assert.equal(checkLoginState(`${state}x`, 'user_a', 'secret1', 2_000), false);
    assert.equal(checkLoginState(undefined, 'user_a', 'secret1'), false);
  });

  test("Meta's signed request is read only when its signature is right", () => {
    const payload = Buffer.from(JSON.stringify({ algorithm: 'HMAC-SHA256', user_id: '1789' })).toString('base64url');
    const signature = createHmac('sha256', 'secret1').update(payload).digest('base64url');
    assert.deepEqual(readSignedRequest(`${signature}.${payload}`, 'secret1'), { userId: '1789' });
    assert.equal(readSignedRequest(`${signature}.${payload}`, 'secret2'), null);
    assert.equal(readSignedRequest('nonsense', 'secret1'), null);
  });
});

describe('Instagram API client', () => {
  test('the login code becomes a 60-day token in two calls', async () => {
    const calls: string[] = [];
    const api = instagramApi(config, fakeFetch([
      [/api\.instagram\.com\/oauth\/access_token/, (_url, body) => {
        assert.equal(body?.get('code'), 'CODE');
        assert.equal(body?.get('redirect_uri'), config.redirectUri);
        return { body: { access_token: 'short', user_id: 17, permissions: 'instagram_business_basic,instagram_business_content_publish' } };
      }],
      [/ig_exchange_token/, url => { assert.match(url, /access_token=short/); return { body: { access_token: 'long', expires_in: 5_184_000 } }; }],
    ], calls));
    const login = await api.exchangeCode('CODE');
    assert.equal(login.token, 'long');
    assert.ok(login.expiresAt.getTime() > Date.now() + 59 * 86_400_000);
    assert.equal(calls.length, 2);
    const page = new URL(api.authorizeUrl('S'));
    assert.equal(page.origin + page.pathname, 'https://www.instagram.com/oauth/authorize', "Instagram's own login page");
    assert.equal(page.searchParams.get('enable_fb_login'), '0', 'no "Log in with Facebook" option');
    assert.equal(page.searchParams.get('scope'), 'instagram_business_basic,instagram_business_content_publish');
    assert.equal(page.searchParams.get('redirect_uri'), config.redirectUri);
  });

  test("unified login: Meta's login page with the config id, a lasting token, the shared Instagram account", async () => {
    const unified: InstagramConfig = { ...config, configId: 'cfg9', graph: 'https://graph.facebook.com' };
    const calls: string[] = [];
    const api = instagramApi(unified, fakeFetch([
      [/graph\.facebook\.com\/oauth\/access_token\?client_id/, url => { assert.match(url, /code=CODE/); return { body: { access_token: 'suat', token_type: 'bearer' } }; }],
      [/debug_token/, url => {
        assert.match(url, /access_token=app1%7Csecret1/);
        return { body: { data: { is_valid: true, expires_at: 0, user_id: 'fb7', granular_scopes: [{ scope: 'instagram_basic', target_ids: ['ig55'] }, { scope: 'instagram_content_publish', target_ids: ['ig55'] }] } } };
      }],
      [/graph\.facebook\.com\/ig55\?/, () => ({ body: { id: 'ig55', username: 'behind', name: 'Behind' } })],
    ], calls));
    const page = new URL(api.authorizeUrl('S'));
    assert.equal(page.origin + page.pathname, 'https://www.facebook.com/dialog/oauth');
    assert.equal(page.searchParams.get('config_id'), 'cfg9');
    assert.equal(page.searchParams.get('state'), 'S');
    assert.equal(page.searchParams.get('scope'), null, 'the permissions come from the configuration');
    const login = await api.exchangeCode('CODE');
    assert.equal(login.token, 'suat');
    assert.ok(login.expiresAt.getTime() > Date.now() + 365 * 86_400_000);
    const profile = await api.profile('suat');
    assert.deepEqual([profile.igUserId, profile.username, profile.accountType, profile.metaUserId], ['ig55', 'behind', 'PROFESSIONAL', 'fb7']);
    assert.equal((await api.refresh('suat')).token, 'suat');
    assert.ok(calls.every(call => !/graph\.instagram\.com|api\.instagram\.com/.test(call)), 'nothing goes to the Instagram-login hosts');
  });

  test('unified login: the shared account is found when the permissions do not name it; a removed login is expired', async () => {
    const unified: InstagramConfig = { ...config, configId: 'cfg9', graph: 'https://graph.facebook.com' };
    const api = instagramApi(unified, fakeFetch([
      [/debug_token\?input_token=suat/, () => ({ body: { data: { is_valid: true, type: 'SYSTEM_USER', granular_scopes: [{ scope: 'instagram_basic' }] } } })],
      [/debug_token\?input_token=gone/, () => ({ body: { data: { is_valid: false } } })],
      [/me\/assigned_instagram_accounts/, () => ({ body: { data: [{ id: 'ig77', username: 'behind' }] } })],
      [/graph\.facebook\.com\/ig77\?/, () => ({ body: { id: 'ig77', username: 'behind' } })],
      [/fb_exchange_token/, () => ({ body: { access_token: 'long', expires_in: 5_184_000 } })],
      [/oauth\/access_token/, () => ({ body: { access_token: 'short', expires_in: 3600 } })],
    ]));
    assert.equal((await api.profile('suat')).igUserId, 'ig77');
    const login = await api.exchangeCode('CODE');
    assert.equal(login.token, 'long', 'a short user token is made long-lived');
    await assert.rejects(api.refresh('gone'), (error: InstagramError) => error.expired);
  });

  test('a dead token is reported as expired; other refusals are not', async () => {
    const api = instagramApi(config, fakeFetch([
      [/\/me\?/, () => ({ status: 400, body: { error: { message: 'Error validating access token', type: 'OAuthException', code: 190 } } })],
      [/media_publish/, () => ({ status: 400, body: { error: { message: 'Rate limit', code: 4 } } })],
    ]));
    await assert.rejects(api.profile('t'), (error: InstagramError) => error.expired && error.code === 190);
    await assert.rejects(api.publish('1', 'c', 't'), (error: InstagramError) => !error.expired && /Rate limit/.test(error.message));
  });
});

// ── Queue and routes: a throwaway database on the local MongoDB (skipped when it isn't running).
const testUri = process.env.INSTAGRAM_TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27029/socialstudio_instagram_test?directConnection=true';
let dbReady = false;
before(async () => {
  try { await mongoose.connect(testUri, { serverSelectionTimeoutMS: 1500 }); dbReady = true; await mongoose.connection.db!.dropDatabase(); }
  catch { dbReady = false; }
});
after(async () => {
  if (dbReady) await mongoose.connection.db!.dropDatabase();
  await mongoose.disconnect();
});

describe('publish queue', () => {
  test('a due post is created, checked, then published; a future one waits', async t => {
    if (!dbReady) return t.skip('local MongoDB not running');
    const { InstagramAccount, InstagramPost, pinnedVersions } = await import('../src/modules/instagram/instagram-store.js');
    const { runDuePosts } = await import('../src/modules/instagram/publish-queue.js');
    await InstagramAccount.create({ userId: 'u1', igUserId: 'ig1', username: 'qa', tokenBox: sealToken('tok'), tokenExpiresAt: new Date(Date.now() + 86_400_000), tokenRefreshedAt: new Date() });
    const due = await InstagramPost.create({ userId: 'u1', reelId: 'session_aaaaaaaa', igUserId: 'ig1', mediaUrl: '/media/runs/session_aaaaaaaa/v1.mp4', caption: 'Hi #tag', publishAt: new Date(Date.now() - 1000) });
    const later = await InstagramPost.create({ userId: 'u1', reelId: 'session_aaaaaaaa', igUserId: 'ig1', mediaUrl: '/media/runs/session_aaaaaaaa/v2.mp4', publishAt: new Date(Date.now() + 3_600_000), scheduled: true });
    assert.deepEqual([...await pinnedVersions('session_aaaaaaaa')].sort(), ['/media/runs/session_aaaaaaaa/v1.mp4', '/media/runs/session_aaaaaaaa/v2.mp4']);

    let status = 'IN_PROGRESS';
    const sent: string[] = [];
    const api = instagramApi(config, fakeFetch([
      [/\/ig1\/media$/, (_url, body) => { sent.push(`create ${body?.get('video_url')} ${body?.get('caption')} feed=${body?.get('share_to_feed')} type=${body?.get('media_type')}`); return { body: { id: 'c1' } }; }],
      [/\/c1\?/, () => ({ body: { status_code: status } })],
      [/media_publish/, () => { sent.push('publish'); return { body: { id: 'm1' } }; }],
      [/\/m1\?/, () => ({ body: { permalink: 'https://www.instagram.com/reel/abc/' } })],
    ]));
    let clock = Date.now();
    const deps = { api, videoLink: async (post: any) => `https://cdn.test${post.mediaUrl}?signed`, now: () => clock };

    assert.equal(await runDuePosts(deps), 1, 'only the due post runs');
    assert.deepEqual(sent, ['create https://cdn.test/media/runs/session_aaaaaaaa/v1.mp4?signed Hi #tag feed=true type=REELS']);
    assert.equal((await InstagramPost.findById(due._id).lean())!.status, 'processing');
    assert.equal(await runDuePosts(deps), 0, 'not checked again before its next check time');
    clock += 16_000;
    await runDuePosts(deps);
    assert.equal((await InstagramPost.findById(due._id).lean())!.status, 'processing', 'still processing');
    status = 'FINISHED';
    clock += 16_000;
    await runDuePosts(deps);
    const done = (await InstagramPost.findById(due._id).lean())!;
    assert.equal(done.status, 'published');
    assert.equal(done.permalink, 'https://www.instagram.com/reel/abc/');
    assert.equal((await InstagramPost.findById(later._id).lean())!.status, 'scheduled');
    assert.deepEqual([...await pinnedVersions('session_aaaaaaaa')], ['/media/runs/session_aaaaaaaa/v2.mp4']);
  });

  test('an expired login fails the post and marks the account; a passing error is retried', async t => {
    if (!dbReady) return t.skip('local MongoDB not running');
    const { InstagramAccount, InstagramPost } = await import('../src/modules/instagram/instagram-store.js');
    const { runDuePosts, reconnectMessage } = await import('../src/modules/instagram/publish-queue.js');
    await InstagramAccount.create({ userId: 'u2', igUserId: 'ig2', username: 'qa2', tokenBox: sealToken('tok'), tokenExpiresAt: new Date(Date.now() + 86_400_000), tokenRefreshedAt: new Date() });
    await InstagramAccount.create({ userId: 'u3', igUserId: 'ig3', username: 'qa3', tokenBox: sealToken('tok'), tokenExpiresAt: new Date(Date.now() + 86_400_000), tokenRefreshedAt: new Date() });
    const dead = await InstagramPost.create({ userId: 'u2', reelId: 'session_bbbbbbbb', igUserId: 'ig2', mediaUrl: '/x.mp4', publishAt: new Date(Date.now() - 1000) });
    const flaky = await InstagramPost.create({ userId: 'u3', reelId: 'session_cccccccc', igUserId: 'ig3', mediaUrl: '/y.mp4', publishAt: new Date(Date.now() - 500) });
    const api = instagramApi(config, fakeFetch([
      [/\/ig2\/media$/, () => ({ status: 400, body: { error: { message: 'Session has expired', type: 'OAuthException', code: 190 } } })],
      [/\/ig3\/media$/, () => ({ status: 500, body: { error: { message: 'An unexpected error has occurred', code: 2 } } })],
    ]));
    const clock = Date.now();
    await runDuePosts({ api, videoLink: async () => 'https://cdn.test/v.mp4', now: () => clock });
    const failed = (await InstagramPost.findById(dead._id).lean())!;
    assert.equal(failed.status, 'failed');
    assert.equal(failed.error, reconnectMessage);
    assert.equal((await InstagramAccount.findOne({ userId: 'u2' }).lean())!.status, 'expired');
    const retried = (await InstagramPost.findById(flaky._id).lean())!;
    assert.equal(retried.status, 'scheduled');
    assert.equal(retried.attempts, 1);
    assert.ok(retried.nextCheckAt!.getTime() >= clock + 60_000, 'tried again in a minute');
  });
});

describe('Instagram routes', () => {
  let base = '';
  let server: ReturnType<express.Express['listen']> | undefined;
  const reel = {
    id: 'session_dddddddd-1', userId: 'r1', sevenKeyScript: { title: 'FASTag' },
    versions: [{ n: 1, mediaUrl: '/media/runs/session_dddddddd-1/v1.mp4', createdAt: 1, revision: '' }, { n: 2, mediaUrl: '/media/runs/session_dddddddd-1/v2.mp4', createdAt: 2, revision: '' }],
  };
  let profileType = 'PERSONAL';
  let profileId = 'ig-r1';

  before(async () => {
    if (!dbReady) return;
    const { instagramRouter } = await import('../src/modules/instagram/instagram.routes.js');
    const app = express();
    app.use(express.json());
    const auth = { api: [((req, res, next) => { res.locals.studioUserId = String(req.headers['x-user'] ?? ''); next(); }) as express.RequestHandler] };
    const fetcher = fakeFetch([
      [/oauth\/access_token/, () => ({ body: { access_token: 'short' } })],
      [/ig_exchange_token/, () => ({ body: { access_token: 'long', expires_in: 5_184_000 } })],
      [/\/me\?/, () => ({ body: { user_id: profileId, username: 'qa_reels', account_type: profileType } })],
    ]);
    app.use('/api/instagram', instagramRouter({
      auth, frontendOrigin: 'https://studio.test', fetcher, cloudVideos: () => true,
      env: { INSTAGRAM_APP_ID: 'app1', INSTAGRAM_APP_SECRET: 'secret1', INSTAGRAM_REDIRECT_URI: config.redirectUri } as NodeJS.ProcessEnv,
      findReel: async (userId, reelId) => (userId === reel.userId && reelId === reel.id ? reel as any : null),
    }));
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/instagram`;
  });
  after(() => { server?.close(); });

  const call = async (user: string, method: string, path: string, body?: unknown) => {
    const response = await fetch(`${base}${path}`, { method, redirect: 'manual', headers: { 'x-user': user, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json().catch(() => null), location: response.headers.get('location') };
  };

  test('connecting needs a matching state and a professional account; one account per user and per studio', async t => {
    if (!dbReady) return t.skip('local MongoDB not running');
    const back = await call('', 'GET', '/callback?code=AB%23_&state=S1');
    assert.equal(back.status, 302);
    assert.equal(back.location, 'https://studio.test/?instagram=callback&code=AB&state=S1');

    const { data: { url } } = await call('r1', 'POST', '/connect');
    const state = new URL(url).searchParams.get('state')!;
    assert.equal((await call('r1', 'POST', '/complete', { code: 'C', state: loginState('someone-else', 'secret1') })).status, 400, 'state of another user');
    const personal = await call('r1', 'POST', '/complete', { code: 'C', state });
    assert.equal(personal.data.code, 'not-professional');
    profileType = 'MEDIA_CREATOR';
    const ok = await call('r1', 'POST', '/complete', { code: 'C', state });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.account.username, 'qa_reels');
    assert.equal(JSON.stringify(ok.data).includes('long'), false, 'the token never leaves the server');

    const other = await call('r2', 'POST', '/complete', { code: 'C', state: loginState('r2', 'secret1') });
    assert.equal(other.status, 409, 'the same Instagram account in a second studio account');
    profileId = 'ig-other';
    const second = await call('r1', 'POST', '/complete', { code: 'C', state });
    assert.equal(second.status, 409, 'a second Instagram account for the same user');
    profileId = 'ig-r1';
  });

  test('publishing checks the reel, the time window and the pending limit', async t => {
    if (!dbReady) return t.skip('local MongoDB not running');
    const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    assert.equal((await call('r1', 'POST', '/posts', { reelId: 'session_zzzzzzzz', caption: '' })).status, 404);
    assert.equal((await call('r1', 'POST', '/posts', { reelId: reel.id, when: 'schedule', publishAt: soon(11 * 24 * 60) })).status, 400, 'more than 10 days ahead');
    assert.equal((await call('r1', 'POST', '/posts', { reelId: reel.id, when: 'schedule', publishAt: soon(1) })).status, 400, 'too soon');
    const first = await call('r1', 'POST', '/posts', { reelId: reel.id, version: 1, caption: 'Toll in 2 s #fastag', shareToFeed: false, when: 'schedule', publishAt: soon(60) });
    assert.equal(first.status, 201);
    assert.equal(first.data.post.version, 1);
    assert.equal(first.data.post.shareToFeed, false);
    assert.equal(first.data.post.reelTitle, 'FASTag');
    for (let i = 1; i < 10; i++) assert.equal((await call('r1', 'POST', '/posts', { reelId: reel.id, when: 'schedule', publishAt: soon(60 + i) })).status, 201);
    const eleventh = await call('r1', 'POST', '/posts', { reelId: reel.id, when: 'schedule', publishAt: soon(90) });
    assert.equal(eleventh.status, 429);

    const id = first.data.post.id;
    assert.equal((await call('r2', 'PATCH', `/posts/${id}`, { caption: 'x' })).status, 404, "someone else's post");
    const edited = await call('r1', 'PATCH', `/posts/${id}`, { caption: 'New caption', publishAt: soon(120) });
    assert.equal(edited.data.post.caption, 'New caption');
    const cancelled = await call('r1', 'DELETE', `/posts/${id}`);
    assert.equal(cancelled.data.post.status, 'cancelled');
    const list = await call('r1', 'GET', '/posts');
    assert.equal(list.data.pending.length, 9);
    assert.equal(list.data.recent[0].status, 'cancelled');

    const gone = await call('r1', 'DELETE', '/account');
    assert.equal(gone.data.cancelled, 9, 'disconnecting cancels what has not gone out');
  });
});
