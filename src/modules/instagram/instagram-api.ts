// Meta's "Instagram API with Instagram Login": an Instagram professional account (Business or Creator) connects without
// Facebook, and we publish Reels to it. Every call goes through `send`, so tests can swap in a fake fetch.
//
// Settings: INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_REDIRECT_URI (https, ends in /api/instagram/callback),
// optional INSTAGRAM_API_VERSION (e.g. v23.0; blank uses the app's default version).

export type Fetch = typeof fetch;

export const instagramScopes = ['instagram_business_basic', 'instagram_business_content_publish'] as const;

export function instagramConfig(env: NodeJS.ProcessEnv = process.env) {
  const appId = env.INSTAGRAM_APP_ID?.trim();
  const appSecret = env.INSTAGRAM_APP_SECRET?.trim();
  const redirectUri = env.INSTAGRAM_REDIRECT_URI?.trim();
  if (!appId || !appSecret || !redirectUri) return null;
  if (!/^https:\/\//.test(redirectUri) && env.NODE_ENV === 'production') throw new Error('INSTAGRAM_REDIRECT_URI must be an https address.');
  const version = env.INSTAGRAM_API_VERSION?.trim().replace(/^\/|\/$/g, '');
  return { appId, appSecret, redirectUri, graph: `https://graph.instagram.com${version ? `/${version}` : ''}` };
}
export type InstagramConfig = NonNullable<ReturnType<typeof instagramConfig>>;

/** A refusal from Meta. `expired` means the login no longer works and the user must reconnect. */
export class InstagramError extends Error {
  constructor(message: string, readonly code?: number, readonly subcode?: number, readonly expired = false) { super(message); }
}

async function send(fetcher: Fetch, url: string, init?: RequestInit): Promise<any> {
  let response: Response;
  try { response = await fetcher(url, { ...init, signal: AbortSignal.timeout(30_000) }); } catch (error) {
    throw new InstagramError(`Instagram could not be reached (${(error as Error).message}).`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.error) {
    const error = data?.error ?? {};
    const message = String(error.error_user_msg || error.message || error.error_message || `Instagram answered HTTP ${response.status}.`);
    // 190: the token is invalid or expired; 10/200-299: a permission was taken back. Both need a new login.
    const code = Number(error.code ?? data?.code) || undefined;
    const expired = code === 190 || code === 10 || (code !== undefined && code >= 200 && code < 300) || error.type === 'OAuthException' && /session|token|expired|revoked/i.test(message);
    throw new InstagramError(message, code, Number(error.error_subcode) || undefined, expired);
  }
  return data;
}

const form = (fields: Record<string, string>) => ({ method: 'POST', body: new URLSearchParams(fields) });

export function instagramApi(config: InstagramConfig, fetcher: Fetch = fetch) {
  const { graph } = config;
  return {
    /** Instagram's own login page, where the person logs in and allows publishing (enable_fb_login=0: no Facebook option). */
    authorizeUrl(state: string) {
      const query = new URLSearchParams({
        enable_fb_login: '0', client_id: config.appId, redirect_uri: config.redirectUri, response_type: 'code', scope: instagramScopes.join(','), state,
      });
      return `https://www.instagram.com/oauth/authorize?${query}`;
    },
    /** Login code → a one-hour token → a 60-day token. */
    async exchangeCode(code: string) {
      const short = await send(fetcher, 'https://api.instagram.com/oauth/access_token', form({
        client_id: config.appId, client_secret: config.appSecret, grant_type: 'authorization_code', redirect_uri: config.redirectUri, code,
      }));
      const shortToken = short.access_token ?? short.data?.[0]?.access_token;
      if (!shortToken) throw new InstagramError('Instagram did not return a login token.');
      const long = await send(fetcher, `https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: config.appSecret, access_token: shortToken })}`);
      return { token: String(long.access_token), expiresAt: new Date(Date.now() + Number(long.expires_in ?? 60 * 86400) * 1000), permissions: String(short.permissions ?? '') };
    },
    /** A fresh 60-day token (the old one must be at least a day old and still valid). */
    async refresh(token: string) {
      const data = await send(fetcher, `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token })}`);
      return { token: String(data.access_token), expiresAt: new Date(Date.now() + Number(data.expires_in ?? 60 * 86400) * 1000) };
    },
    async profile(token: string) {
      const data = await send(fetcher, `${graph}/me?${new URLSearchParams({ fields: 'user_id,username,name,account_type,profile_picture_url', access_token: token })}`);
      return {
        igUserId: String(data.user_id ?? data.id), username: String(data.username ?? ''), name: data.name ? String(data.name) : undefined,
        accountType: String(data.account_type ?? ''), pictureUrl: data.profile_picture_url ? String(data.profile_picture_url) : undefined,
      };
    },
    /** Step 1 of publishing: Instagram downloads the video from `videoUrl` and processes it. */
    async createReel(igUserId: string, token: string, post: { videoUrl: string; caption: string; shareToFeed: boolean }) {
      const data = await send(fetcher, `${graph}/${igUserId}/media`, form({
        media_type: 'REELS', video_url: post.videoUrl, caption: post.caption, share_to_feed: String(post.shareToFeed), access_token: token,
      }));
      return String(data.id);
    },
    /** IN_PROGRESS while Instagram processes the video; FINISHED when it can be published; ERROR or EXPIRED otherwise. */
    async containerStatus(containerId: string, token: string) {
      const data = await send(fetcher, `${graph}/${containerId}?${new URLSearchParams({ fields: 'status_code,status', access_token: token })}`);
      return { code: String(data.status_code ?? ''), detail: data.status ? String(data.status) : undefined };
    },
    /** Step 2: makes the processed video a post. Returns the post's id. */
    async publish(igUserId: string, containerId: string, token: string) {
      const data = await send(fetcher, `${graph}/${igUserId}/media_publish`, form({ creation_id: containerId, access_token: token }));
      return String(data.id);
    },
    async permalink(mediaId: string, token: string) {
      const data = await send(fetcher, `${graph}/${mediaId}?${new URLSearchParams({ fields: 'permalink', access_token: token })}`);
      return data.permalink ? String(data.permalink) : undefined;
    },
  };
}
export type InstagramApi = ReturnType<typeof instagramApi>;

/** Instagram professional accounts (the only kind that can publish through the API). */
export const canPublish = (accountType: string) => ['BUSINESS', 'MEDIA_CREATOR', 'CREATOR'].includes(accountType.toUpperCase());
