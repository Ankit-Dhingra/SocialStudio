// The Express app: middleware, routes and the built dashboard. Started by server.ts; no side effects on import.
import { reportError } from './bootstrap/monitoring.js';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { adminRouter } from '../admin/server/routes.js';
import { accountRouter } from './modules/accounts/account.routes.js';
import { bannerRouter } from './modules/banner/banner.js';
import { contactRouter } from './modules/contact/contact.routes.js';
import { studioAuthConfig, studioAuthentication } from './modules/accounts/auth.js';
import { instagramRouter } from './modules/instagram/instagram.routes.js';
import { kitRouter } from './modules/kit/kit.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { mountMediaRoutes } from './modules/pipeline/media.routes.js';
import { reelRouter } from './modules/pipeline/reel.routes.js';
import { scriptRouter } from './modules/pipeline/script.routes.js';
import { persistPipelineSession, requireOwnSession } from './modules/pipeline/session-access.js';
import { voiceRouter } from './modules/pipeline/voice.routes.js';
import { studioWork } from './modules/pipeline/work-limit.js';
import { reelMedia } from './modules/storage/reel-store.js';

export function createApp(authConfig: ReturnType<typeof studioAuthConfig>) {
  const app = express();
  // Which proxies to trust for the visitor's address (used by the contact limit and the admin log).
  // Default: Caddy on the same server. TRUST_PROXY=<number> trusts that many hops (Vercel → Render is 2).
  app.set('trust proxy', trustProxy(process.env.TRUST_PROXY));
  const auth = studioAuthentication(authConfig);
  const persist = (session: Parameters<typeof persistPipelineSession>[0]) => persistPipelineSession(session);

  // JSON bodies, except kit routes that take uploads or raw text, and payments (the webhook needs the raw body).
  const jsonBody = express.json({ limit: '50kb' });
  app.use((req, res, next) => /^\/api\/(pipeline\/(manual-visual|kit)|payments)\//i.test(req.path) ? next() : jsonBody(req, res, next));
  app.use(cors({ origin: authConfig.frontendOrigin }));
  // API answers are per user: no browser or CDN (Vercel's rewrite cache) may keep them.
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  // Public
  app.get('/api/auth-config', (_req, res) => res.json({ publishableKey: authConfig.publishableKey }));
  app.get(['/health', '/ping'], (_req, res) => {
    res.json({ status: 'ok', service: 'DYC Studio API', uptime: Math.floor(process.uptime()), timestamp: new Date().toISOString() });
  });
  app.get('/ready', async (_req, res) => {
    try {
      const db = mongoose.connection.db;
      if (!db) return res.status(503).json({ ready: false });
      await db.command({ ping: 1 });
      return res.json({ ready: true, reelStorage: reelMedia ? 'r2' : 'local' });
    } catch {
      return res.status(503).json({ ready: false });
    }
  });

  app.use('/api/contact', contactRouter());
  app.use('/api/banner', bannerRouter());

  // Account (plans are public; the rest needs sign-in)
  app.use('/api', accountRouter(auth));
  app.use('/api/payments', paymentsRouter(auth));
  app.use('/api/instagram', instagramRouter({ auth, frontendOrigin: authConfig.frontendOrigin }));

  // Admin: owner only, with two-factor sign-in (code in admin/)
  app.use('/api/admin', adminRouter(auth));

  // Reel pipeline: signed in, and any reel named in the request must be the user's own.
  app.use('/api/pipeline', ...auth.api, requireOwnSession);
  app.use('/api/pipeline/kit', kitRouter({ persist, work: studioWork }));
  app.use('/api/pipeline/reel', reelRouter({ persist, work: studioWork }));
  app.use('/api/pipeline', scriptRouter(), voiceRouter());
  mountMediaRoutes(app, auth);

  // Built admin app at /admin, then the built dashboard (single-page apps)
  const adminDist = path.resolve('admin/web/dist');
  if (fs.existsSync(adminDist)) {
    app.use('/admin', express.static(adminDist));
    app.get(['/admin', '/admin/*'], (_req, res) => res.sendFile(path.join(adminDist, 'index.html')));
  }
  const dashboardDist = path.resolve('dashboard/dist');
  if (fs.existsSync(dashboardDist)) {
    app.use(express.static(dashboardDist));
    app.get('*', (req, res, next) => {
      if (/^\/(api|media|audio|previews|output)(\/|$)/i.test(req.path)) return next();
      res.sendFile(path.join(dashboardDist, 'index.html'));
    });
  }

  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err.status >= 400 && err.status < 500) return res.sendStatus(err.status);
    console.error('[API Error]:', err);
    reportError(err, { path: req.path, method: req.method, user: res.locals.studioUserId });
    res.status(500).json({ error: 'Internal server error', message: err.message });
  });

  return app;
}

/** TRUST_PROXY: a hop count ("2"), or a name/list Express knows ("loopback"). Empty: "loopback". */
export function trustProxy(value: string | undefined): number | string {
  const text = value?.trim();
  if (!text) return 'loopback';
  return /^\d+$/.test(text) ? Number(text) : text;
}
