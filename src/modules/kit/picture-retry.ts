// Story pictures that could not be made: the reel keeps its credit and waits in Drafts while the studio tries again in
// the background (10 min, 30 min, 1 h, 2 h, then every 4 h). The creator's own tries are free meanwhile. After about a day
// without pictures the reel's credit is put back; the reel stays in Drafts marked Refunded, and finishing it later
// (drawing or uploading the pictures) takes the credit again after a confirm.

import { randomUUID } from 'node:crypto';
import { withApiUsage } from '../usage/api-meter.js';
import mongoose from 'mongoose';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { refundCredits } from '../accounts/credits.js';
import { readStoredReel, reelMedia, restoreRenderInputs, saveStoredReel } from '../storage/reel-store.js';
import { generateKitAsset, kitRevision, missingAssets, renderKitStills } from './session-kit.js';

const delaysMin = [10, 30, 60, 120, 240];
const refundAfter = () => Math.max(1, Number(process.env.PICTURE_REFUND_HOURS ?? 24) || 24) * 3600_000;
const TICK_MS = 60_000;

/** Reels whose pictures are being drawn in this process right now (the page's own tries and the background ones). */
export const picturesBusy = new Set<string>();

export type PictureWait = NonNullable<ScriptSession['pictureWait']>;

/** Notes that pictures are missing after a failed try, and when the background should try next. */
export function notePictureFailure(session: ScriptSession, now = Date.now()) {
  const wait = session.pictureWait;
  if (wait?.refundedAt) return;
  const tries = (wait?.tries ?? 0) + 1;
  session.pictureWait = {
    since: wait?.since ?? now,
    tries,
    nextAt: now + delaysMin[Math.min(tries - 1, delaysMin.length - 1)] * 60_000,
    chargeKey: wait?.chargeKey ?? `reel:${session.id}`,
  };
}

/** Clears the wait once every picture is there. */
export function settlePictures(session: ScriptSession) {
  if (session.kitVisuals && !missingAssets(session.kitVisuals).length) {
    delete session.kitVisuals.imageError;
    delete session.pictureWait;
  }
}

/** A refunded reel takes its credit again to be finished; this is the key that charge uses. */
export const reactivationKey = (session: ScriptSession) => `reel:${session.id}:again:${randomUUID()}`;

/** After a refunded reel is paid again: it is a normal reel, and the new charge is the one a later refund puts back. */
export function reactivated(session: ScriptSession, chargeKey: string | null) {
  delete session.pictureWait;
  if (session.kitVisuals && missingAssets(session.kitVisuals).length && chargeKey) {
    session.pictureWait = { since: Date.now(), tries: 0, nextAt: Date.now() + delaysMin[0] * 60_000, chargeKey };
  }
}

const persist = async (session: ScriptSession) => {
  session.updatedAt = Date.now();
  masterScriptService.updateSession(session);
  await saveStoredReel(session);
};

async function loadSession(reelId: string, userId: string) {
  const cached = masterScriptService.getSession(reelId);
  if (cached) return cached;
  if (!reelMedia) return undefined;
  const stored = await readStoredReel(userId, reelId);
  return stored ? masterScriptService.setRestoredSession(stored.session) : undefined;
}

/** Tries one waiting reel: draws its missing pictures, or puts the credit back once it has waited a day. */
export async function retryPictures(session: ScriptSession, now = Date.now(), draw = generateKitAsset) {
  const kit = session.kitVisuals;
  const wait = session.pictureWait;
  if (!kit || !wait || wait.refundedAt) return 'skipped';
  if (!missingAssets(kit).length) { settlePictures(session); await persist(session); return 'done'; }
  if (now - wait.since >= refundAfter()) {
    let refunded = false;
    try { refunded = await refundCredits(session.userId!, wait.chargeKey ?? `reel:${session.id}`, 'Pictures could not be made within a day'); }
    catch (error) { console.error(`[Pictures] Refund failed for ${session.id}:`, error); return 'failed'; }
    session.pictureWait = { ...wait, refundedAt: now, refunded };
    await persist(session);
    return 'refunded';
  }
  delete kit.imageError;
  for (const assetId of missingAssets(kit)) {
    try { await draw(session, assetId); } catch (error) {
      kit.imageError ??= (error as Error).message;
    }
  }
  if (missingAssets(kit).length) {
    notePictureFailure(session, now);
    await persist(session);
    return 'failed';
  }
  settlePictures(session);
  await persist(session);
  try {
    await restoreRenderInputs(session);
    kit.stills = await renderKitStills(session);
    kit.stillsRevision = kitRevision(kit, session);
    await persist(session);
  } catch (error) { console.warn(`[Pictures] Stills for ${session.id} will be drawn on the page: ${(error as Error).message}`); }
  return 'done';
}

/** Background loop: every minute, takes waiting reels whose next try is due (one at a time). Returns a stop function. */
export function startPictureRetry() {
  let running = false;
  const tick = async () => {
    if (running || mongoose.connection.readyState !== 1) return;
    running = true;
    try {
      const due = await mongoose.connection.db!.collection('videos').find(
        { deletedAt: { $exists: false }, 'session.pictureWait.nextAt': { $lte: Date.now() }, 'session.pictureWait.refundedAt': { $exists: false } },
        { projection: { 'session.userId': 1 } },
      ).limit(5).toArray();
      for (const record of due) {
        const reelId = String(record._id);
        if (picturesBusy.has(reelId)) continue;
        const session = await loadSession(reelId, String((record as any).session?.userId));
        if (!session?.pictureWait || session.pictureWait.refundedAt) continue;
        if (session.pictureWait.nextAt > Date.now()) continue;
        picturesBusy.add(reelId);
        try {
          const outcome = await withApiUsage({ userId: session.userId ?? null, reelId }, () => retryPictures(session));
          console.log(`[Pictures] ${reelId}: ${outcome}.`);
        } catch (error) {
          console.error(`[Pictures] Retry failed for ${reelId}:`, error);
        } finally { picturesBusy.delete(reelId); }
      }
    } catch (error) {
      console.error('[Pictures] Retry tick failed:', error);
    } finally { running = false; }
  };
  const timer = setInterval(tick, TICK_MS);
  timer.unref();
  return () => clearInterval(timer);
}
