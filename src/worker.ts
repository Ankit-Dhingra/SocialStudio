import './bootstrap/runtime-env.js';
import './bootstrap/monitoring.js';
import { connectAccounts } from './modules/accounts/users.js';
import { initReelStorage, reelMedia } from './modules/storage/reel-store.js';
import { startRenderWorker } from './modules/render/render-queue.js';
import { installApiMeter } from './modules/usage/api-meter.js';

// A render-only process: claims jobs from the MongoDB render queue and renders them.
// Run it on extra machines with the same MONGODB_URI and private reel storage (Cloudflare R2) as the API, and RENDER_WORKER=off on the API.
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('MONGODB_URI is required for the render worker.');
if (process.env.NODE_ENV === 'production' && !reelMedia) throw new Error('A separate render worker needs private reel storage (Cloudflare R2): it cannot read the API server\'s disk.');

await connectAccounts(uri);
installApiMeter();
if (reelMedia) await initReelStorage();
const stop = startRenderWorker();
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => { stop(); console.log('[Render worker] Stopping; an unfinished render is picked up again by another worker.'); setTimeout(() => process.exit(0), 1000).unref(); });
}
