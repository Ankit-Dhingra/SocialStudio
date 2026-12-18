// API entry point: `npm run api` (development) or `npm start` (production).
import './bootstrap/runtime-env.js';
import './bootstrap/monitoring.js';
import { startCostAlert } from '../admin/server/cost-alert.js';
import { createApp } from './app.js';
import { masterScriptService } from './modules/ai-script/master-script-service.js';
import { studioAuthConfig } from './modules/accounts/auth.js';
import { preparePurchases } from './modules/accounts/credits.js';
import { prepareUserPhones } from './modules/accounts/phones.js';
import { seedPlans } from './modules/accounts/plans.js';
import { connectAccounts } from './modules/accounts/users.js';
import { isStudioUserBusy } from './modules/pipeline/work-limit.js';
import { startRenderWorker } from './modules/render/render-queue.js';
import { startPlanWorker } from './modules/kit/plan-queue.js';
import { startPictureRetry } from './modules/kit/picture-retry.js';
import { initReelStorage, reelMedia } from './modules/storage/reel-store.js';
import { initInstagramStorage } from './modules/instagram/instagram-store.js';
import { startPublishWorker } from './modules/instagram/publish-queue.js';
import { currentMode, markRazorpayPurchasesTest, paymentProblems } from './modules/payments/cashfree.js';
import { startPaymentCheck } from './modules/payments/payments.routes.js';
import { installApiMeter } from './modules/usage/api-meter.js';

const authConfig = studioAuthConfig(process.env);
if (process.env.NODE_ENV === 'production' && !reelMedia) throw new Error('Hosted Studio requires private reel storage: fill the R2_* values in .env.');

await connectAccounts(authConfig.mongodbUri);
// Record every paid AI call (admin → API usage).
installApiMeter();
if (reelMedia) {
  await initReelStorage();
  setInterval(() => masterScriptService.pruneCachedSessions(isStudioUserBusy), 60_000).unref();
}
await seedPlans();
await preparePurchases();
await prepareUserPhones();
await markRazorpayPurchasesTest();
for (const problem of paymentProblems(await currentMode())) console.warn(`[Payments] ${problem}`);
startPaymentCheck();
startCostAlert();
// Render jobs run in this process unless RENDER_WORKER=off (then separate `npm run worker` processes render them).
if (process.env.RENDER_WORKER !== 'off') startRenderWorker();
// Plans and picture retries stay in this process: they change reels through its session cache.
if (process.env.PLAN_WORKER !== 'off') startPlanWorker();
if (process.env.PICTURE_RETRY !== 'off') startPictureRetry();
// Instagram posts go out from this process (needs INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET and INSTAGRAM_REDIRECT_URI).
await initInstagramStorage();
if (process.env.INSTAGRAM_PUBLISHER !== 'off') startPublishWorker();

const port = Number(process.env.PORT || process.env.API_PORT || 4000);
createApp(authConfig).listen(port, () => console.log(`DYC Studio API running at http://localhost:${port}`));
