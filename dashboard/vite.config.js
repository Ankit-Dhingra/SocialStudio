import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const envDir = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, ['CLERK_PUBLISHABLE_KEY', 'FRONTEND_URL', 'API_PORT', 'PORT', 'ADMIN_DEV_PORT']);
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
