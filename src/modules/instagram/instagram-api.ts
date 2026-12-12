// Connects an Instagram professional account (Business or Creator) and publishes Reels to it. Two Meta logins:
//  - Unified login (INSTAGRAM_CONFIG_ID set): the only one Meta offers newer apps. Meta's login page offers
//    "Continue with Instagram", so creators log in with Instagram and need no Facebook account. Its configuration
//    ("Instagram API (Unified Login)", Instagram Login Compatible) gives a token that calls graph.facebook.com.
//  - Instagram login (no config id, older apps only): Instagram's own login page; 60-day tokens on graph.instagram.com.
// Every call goes through `send`, so tests can swap in a fake fetch.
//
// Settings: INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_REDIRECT_URI (https, ends in /api/instagram/callback),
// INSTAGRAM_CONFIG_ID (the configuration id on the app's "API setup with Unified login" page),
// optional INSTAGRAM_API_VERSION (e.g. v23.0; blank uses the app's default version).

export type Fetch = typeof fetch;

export const instagramScopes = ['instagram_business_basic', 'instagram_business_content_publish'] as const;
/** Unified-login permissions whose granted targets are the Instagram accounts the person shared. */
const unifiedScopes = ['instagram_content_publish', 'instagram_basic'];
/** Tokens Meta gives without an end date are stored with this far-off one, so expiry checks never fire. */
const neverExpires = () => new Date(Date.now() + 10 * 365 * 86_400_000);

export interface InstagramConfig { appId: string; appSecret: string; redirectUri: string; configId?: string; graph: string }

export function instagramConfig(env: NodeJS.ProcessEnv = process.env): InstagramConfig | null {
  const appId = env.INSTAGRAM_APP_ID?.trim();
  const appSecret = env.INSTAGRAM_APP_SECRET?.trim();
  const redirectUri = env.INSTAGRAM_REDIRECT_URI?.trim();
  if (!appId || !appSecret || !redirectUri) return null;
  if (!/^https:\/\//.test(redirectUri) && env.NODE_ENV === 'production') throw new Error('INSTAGRAM_REDIRECT_URI must be an https address.');
  const version = env.INSTAGRAM_API_VERSION?.trim().replace(/^\/|\/$/g, '');
  const configId = env.INSTAGRAM_CONFIG_ID?.trim() || undefined;
  const host = configId ? 'https://graph.facebook.com' : 'https://graph.instagram.com';
  return { appId, appSecret, redirectUri, configId, graph: `${host}${version ? `/${version}` : ''}` };
}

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

export interface InstagramProfile {
  igUserId: string; username: string; name?: string; accountType: string; pictureUrl?: string;
  /** Unified login: the id Meta's deauthorize / data-deletion callbacks name for this login. */
  metaUserId?: string;
}

export function instagramApi(config: InstagramConfig, fetcher: Fetch = fetch) {
  const { graph, configId } = config;
  const appToken = `${config.appId}|${config.appSecret}`;
  const get = (path: string, fields: Record<string, string>, token: string) =>
    send(fetcher, `${graph}/${path}?${new URLSearchParams({ ...fields, access_token: token })}`);
  const debugToken = async (token: string) =>
    (await send(fetcher, `${graph}/debug_token?${new URLSearchParams({ input_token: token, access_token: appToken })}`)).data ?? {};

  /** Unified login: the Instagram account shared during login, when the token's permissions don't name it. */
  async function sharedAccount(token: string): Promise<string | undefined> {
    const tries: Array<() => Promise<string | undefined>> = [
      async () => (await get('me/assigned_instagram_accounts', { fields: 'id,username' }, token)).data?.[0]?.id,
      async () => (await get('me/accounts', { fields: 'instagram_business_account{id}' }, token)).data
        ?.find((page: any) => page.instagram_business_account)?.instagram_business_account.id,
    ];
    for (const attempt of tries) {
      const found = await attempt().catch(() => undefined);
      if (found) return String(found);
    }
    return undefined;
  }

  return {
    /**
     * Unified login: Meta's login page, which offers "Continue with Instagram". Instagram login (older apps):
     * Instagram's own login page with no Facebook option.
     */
    authorizeUrl(state: string) {
      if (configId) {
        const query = new URLSearchParams({
          client_id: config.appId, config_id: configId, redirect_uri: config.redirectUri, response_type: 'code',
          override_default_response_type: 'true', state,
        });
        return `https://www.facebook.com/dialog/oauth?${query}`;
      }
      const query = new URLSearchParams({
        enable_fb_login: '0', client_id: config.appId, redirect_uri: config.redirectUri, response_type: 'code', scope: instagramScopes.join(','), state,
      });
      return `https://www.instagram.com/oauth/authorize?${query}`;
    },
    /** Unified: code → the configuration's token (long-lived if Meta gives a short one). Instagram: code → 1 h → 60 days. */
    async exchangeCode(code: string): Promise<{ token: string; expiresAt: Date; permissions: string }> {
      if (configId) {
        const data = await send(fetcher, `${graph}/oauth/access_token?${new URLSearchParams({
          client_id: config.appId, client_secret: config.appSecret, redirect_uri: config.redirectUri, code,
        })}`);
        if (!data.access_token) throw new InstagramError('Meta did not return a login token.');
        if (!data.expires_in) return { token: String(data.access_token), expiresAt: neverExpires(), permissions: '' };
        const long = await send(fetcher, `${graph}/oauth/access_token?${new URLSearchParams({
          grant_type: 'fb_exchange_token', client_id: config.appId, client_secret: config.appSecret, fb_exchange_token: String(data.access_token),
        })}`);
        return {
          token: String(long.access_token ?? data.access_token),
          expiresAt: long.expires_in ? new Date(Date.now() + Number(long.expires_in) * 1000) : neverExpires(), permissions: '',
        };
      }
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
      if (configId) {
        // Unified tokens are not renewed: check with Meta that the login still works, and until when.
        const info = await debugToken(token);
        if (!info.is_valid) throw new InstagramError('The Instagram login was removed.', 190, undefined, true);
        const ends = Number(info.expires_at) || 0;
        return { token, expiresAt: ends > 0 ? new Date(ends * 1000) : neverExpires() };
      }
      const data = await send(fetcher, `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token })}`);
      return { token: String(data.access_token), expiresAt: new Date(Date.now() + Number(data.expires_in ?? 60 * 86400) * 1000) };
    },
    async profile(token: string): Promise<InstagramProfile> {
      if (configId) {
        const info = await debugToken(token);
        const scopes: Array<{ scope: string; target_ids?: string[] }> = info.granular_scopes ?? [];
        const igUserId = unifiedScopes.map(name => scopes.find(scope => scope.scope === name)?.target_ids?.[0]).find(Boolean)
          ?? await sharedAccount(token);
        if (!igUserId) throw new InstagramError('No Instagram account was shared during login. Connect again and pick your Instagram account.');
        const data = await get(String(igUserId), { fields: 'id,username,name,profile_picture_url' }, token);
        return {
          // Only professional accounts can be shared through this login; Meta doesn't say which kind here.
          igUserId: String(data.id ?? igUserId), username: String(data.username ?? ''), name: data.name ? String(data.name) : undefined,
          accountType: 'PROFESSIONAL', pictureUrl: data.profile_picture_url ? String(data.profile_picture_url) : undefined,
          metaUserId: info.user_id ? String(info.user_id) : undefined,
        };
      }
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
export const canPublish = (accountType: string) => ['BUSINESS', 'MEDIA_CREATOR', 'CREATOR', 'PROFESSIONAL'].includes(accountType.toUpperCase());
