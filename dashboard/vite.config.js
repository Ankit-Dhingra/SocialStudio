import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const envDir = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  // Local settings live in env.dev at the repo root (.env also works); real environment variables win.
  const devFile = path.join(envDir, 'env.dev');
  const dev = fs.existsSync(devFile) ? parseEnv(fs.readFileSync(devFile, 'utf8')) : {};
  const env = { ...loadEnv(mode, envDir, ['CLERK_PUBLISHABLE_KEY', 'FRONTEND_URL', 'API_PORT', 'PORT', 'ADMIN_DEV_PORT']), ...dev, ...process.env };
  const backend = `http://127.0.0.1:${env.PORT || env.API_PORT || '4000'}`;
  const frontend = env.FRONTEND_URL ? new URL(env.FRONTEND_URL) : undefined;
  return {
    envDir,
    plugins: [react()],
    define: { 'import.meta.env.CLERK_PUBLISHABLE_KEY': JSON.stringify(env.CLERK_PUBLISHABLE_KEY || '') },
    server: {
      port: Number(frontend?.port || 5173),
      strictPort: true,
      proxy: {
        ...Object.fromEntries(['/api', '/media', '/output', '/previews', '/audio'].map(route => [route, backend])),
        // The admin app (admin/web) runs its own dev server; it is opened here at /admin so sign-in uses this origin.
        '^/admin(/|$)': { target: `http://127.0.0.1:${env.ADMIN_DEV_PORT || 5180}`, ws: true },
      },
    },
  };
});
