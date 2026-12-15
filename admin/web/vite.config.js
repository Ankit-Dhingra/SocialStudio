// Admin app, served at /admin. In development open it through the dashboard address (FRONTEND_URL + /admin):
// the dashboard dev server forwards /admin here, so sign-in works on the same origin as in production.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const envDir = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  // Local settings live in env.dev at the repo root (.env also works); real environment variables win.
  const devFile = path.join(envDir, 'env.dev');
  const dev = fs.existsSync(devFile) ? parseEnv(fs.readFileSync(devFile, 'utf8')) : {};
  const env = { ...loadEnv(mode, envDir, ['CLERK_PUBLISHABLE_KEY', 'API_PORT', 'PORT', 'ADMIN_DEV_PORT']), ...dev, ...process.env };
  return {
    envDir,
    base: '/admin/',
    plugins: [react(), {
      // Vite serves the app only at /admin/; send the bare /admin there too (production does this already).
      name: 'admin-bare-path',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!/^\/admin(\?.*)?$/.test(req.url || '')) return next();
          res.statusCode = 302; res.setHeader('Location', req.url.replace('/admin', '/admin/')); res.end();
        });
      },
    }],
    define: { 'import.meta.env.CLERK_PUBLISHABLE_KEY': JSON.stringify(env.CLERK_PUBLISHABLE_KEY || '') },
    server: {
      port: Number(env.ADMIN_DEV_PORT || 5180),
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${env.PORT || env.API_PORT || '4000'}` },
    },
  };
});
