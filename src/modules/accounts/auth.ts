import { clerkMiddleware, createClerkClient, getAuth } from '@clerk/express';
import type { RequestHandler } from 'express';
import { StudioUser, VerifiedEmailRequired } from './users.js';

export function studioAuthConfig(env: NodeJS.ProcessEnv) {
  const { FRONTEND_URL, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, MONGODB_URI } = env;
  if (!FRONTEND_URL || !CLERK_PUBLISHABLE_KEY || !CLERK_SECRET_KEY || !MONGODB_URI) {
    throw new Error('Set FRONTEND_URL, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY and MONGODB_URI in the root environment.');
  }
  const frontend = new URL(FRONTEND_URL);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(frontend.hostname);
  if (frontend.origin !== FRONTEND_URL.replace(/\/$/, '') || (frontend.protocol !== 'https:' && !(local && env.NODE_ENV !== 'production' && frontend.protocol === 'http:'))) {
    throw new Error('FRONTEND_URL must be the exact dashboard origin.');
  }
  if (env.NODE_ENV === 'production' && (!CLERK_PUBLISHABLE_KEY.startsWith('pk_live_') || !CLERK_SECRET_KEY.startsWith('sk_live_'))) {
    // CLERK_TEST_KEYS_IN_PRODUCTION=yes: a temporary bridge while the Clerk production instance is being set up.
    if (env.CLERK_TEST_KEYS_IN_PRODUCTION?.trim().toLowerCase() !== 'yes') throw new Error('Production requires Clerk production keys.');
    console.warn('Warning: running in production with Clerk development keys (CLERK_TEST_KEYS_IN_PRODUCTION=yes). Switch to pk_live_/sk_live_ keys soon.');
  }
  if (env.NODE_ENV === 'production') {
    const mongoOptions = new URLSearchParams(MONGODB_URI.split('?')[1]?.toLowerCase());
    const tlsOptions = ['tls', 'ssl'];
    const tlsEnabled = MONGODB_URI.startsWith('mongodb+srv://') || tlsOptions.some(key => mongoOptions.getAll(key).includes('true'));
    const tlsDisabled = tlsOptions.some(key => mongoOptions.getAll(key).includes('false'));
    const insecure = ['tlsinsecure', 'tlsallowinvalidcertificates', 'tlsallowinvalidhostnames']
      .some(key => mongoOptions.getAll(key).includes('true'));
    if (!tlsEnabled || tlsDisabled || insecure || env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
      throw new Error('Hosted MongoDB requires TLS with certificate and hostname verification.');
    }
  }
  const encodedHost = CLERK_PUBLISHABLE_KEY.match(/^pk_(?:test|live)_(.+)$/)?.[1];
  const frontendHost = encodedHost && Buffer.from(encodedHost, 'base64').toString('utf8');
  if (!frontendHost || !/^[a-z0-9.-]+\$$/i.test(frontendHost)) throw new Error('Invalid Clerk publishable key.');
  return {
    frontendOrigin: frontend.origin,
    issuer: `https://${frontendHost.slice(0, -1)}`,
    publishableKey: CLERK_PUBLISHABLE_KEY,
    secretKey: CLERK_SECRET_KEY,
    jwtKey: env.CLERK_JWT_KEY?.replace(/\\n/g, '\n'),
    mongodbUri: MONGODB_URI,
    ownerClerkUserId: env.OWNER_CLERK_USER_ID?.trim(),
    ownerEmail: env.OWNER_EMAIL?.trim().toLowerCase(),
  };
}

export const accountId = (res: { locals: Record<string, unknown> }) => String(res.locals.studioUserId);

export function studioAuthentication(config: ReturnType<typeof studioAuthConfig>) {
  const client = createClerkClient({ secretKey: config.secretKey });
  const verify = clerkMiddleware({
    publishableKey: config.publishableKey,
    secretKey: config.secretKey,
    jwtKey: config.jwtKey,
    authorizedParties: [config.frontendOrigin],
  });

  const authenticate = (provision: boolean): RequestHandler => async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const auth = getAuth(req, { acceptsToken: 'session_token' });
      if (!auth.isAuthenticated || !auth.userId || auth.sessionClaims.iss !== config.issuer ||
          auth.sessionClaims.azp !== config.frontendOrigin) {
        return res.status(401).json({ error: 'Sign in to continue.' });
      }
      let account = await StudioUser.findOne({ clerkUserId: auth.userId });
      if (account && account.isActive !== true) {
        return res.status(403).json({ error: 'This account is unavailable.' });
      }
      if (provision) {
        const profile = await client.users.getUser(auth.userId);
        const primary = profile.primaryEmailAddress;
        if (profile.id !== auth.userId || primary?.verification?.status !== 'verified') throw new VerifiedEmailRequired();
        const phone = profile.phoneNumbers.find(item => item.id === profile.primaryPhoneNumberId);
        const fields = {
          email: primary.emailAddress.trim().toLowerCase(),
          mobile: phone?.verification?.status === 'verified' ? phone.phoneNumber : null,
          firstName: profile.firstName,
          lastName: profile.lastName,
        };
        if (!account) {
          try {
            account = await StudioUser.findOneAndUpdate({ clerkUserId: auth.userId }, {
              $setOnInsert: { clerkUserId: auth.userId, ...fields, isActive: true },
            }, { upsert: true, returnDocument: 'after', runValidators: true });
          } catch (error) {
            if (!(error instanceof Error) || !('code' in error) || error.code !== 11000) throw error;
            account = await StudioUser.findOne({ clerkUserId: auth.userId });
          }
        } else if (Object.entries(fields).some(([key, value]) => account!.get(key) !== value)) {
          account = await StudioUser.findOneAndUpdate({ _id: account._id, isActive: true }, {
            $set: fields,
          }, { returnDocument: 'after', runValidators: true });
        }
      }
      if (!account || account.isActive !== true) {
        return res.status(403).json({ error: 'This account is unavailable.' });
      }
      res.locals.studioAccount = account;
      res.locals.studioUserId = String(account._id);
      res.locals.studioOwner = auth.userId === config.ownerClerkUserId && account.email === config.ownerEmail;
      next();
    } catch (error) {
      if (error instanceof VerifiedEmailRequired) return res.status(403).json({ error: 'Verify your email to continue.' });
      console.error('[Auth] Account services unavailable.');
      return res.status(503).json({ error: 'Account services temporarily unavailable.' });
    }
  };

  const bearer: RequestHandler = (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!/^Bearer [^\s,]+$/i.test(req.get('Authorization') ?? '')) {
      res.status(401).json({ error: 'Sign in to continue.' });
      return;
    }
    next();
  };
  return {
    account: [bearer, verify, authenticate(true)],
    api: [bearer, verify, authenticate(false)],
    media: [verify, authenticate(false)],
  };
}

/** The middleware sets: `account` (sign-in + provision), `api` (signed-in API) and `media` (signed-in media files). */
export type StudioAuth = ReturnType<typeof studioAuthentication>;
