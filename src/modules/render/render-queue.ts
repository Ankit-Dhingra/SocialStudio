import { reportError } from '../../bootstrap/monitoring.js';
import os from 'node:os';
import { withApiUsage } from '../usage/api-meter.js';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import mongoose, { Schema } from 'mongoose';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { performMediaQA } from '../qa/media-qa.js';
import { pinnedVersions } from '../instagram/instagram-store.js';
import { readStoredReel, reelMedia, removeVersionFiles, restoreRenderInputs, saveStoredReel } from '../storage/reel-store.js';
import { renderKitReel, renderRevision } from '../kit/session-kit.js';
import { KitCueError } from '../kit/resolve.js';
import { needsWatermark, refundCredits } from '../accounts/credits.js';

// Render job queue in MongoDB (no Redis): the API adds a job, a worker claims it, renders and marks it done.
// Workers run inside the API process by default (RENDER_WORKER=inline). On a bigger setup, set RENDER_WORKER=off on the API
// and run `npm run worker` on render machines; they share MongoDB and the private reel storage (Cloudflare R2), not local disk.
// A worker sends a heartbeat while rendering; a job whose worker stopped is picked up again by another worker.

/** Versions kept per reel. */
export const keptVersions = 3;
const HEARTBEAT_MS = 15_000;
const STALE_MS = 2 * 60_000;
const MAX_ATTEMPTS = 2;
const POLL_MS = 2_000;

const jobSchema = new Schema({
  reelId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  status: { type: String, required: true, enum: ['queued', 'rendering', 'done', 'failed'], index: true },
  progress: { type: Number, default: 0 },
  attempts: { type: Number, default: 0 },
  /** Ledger key of the credit charge, refunded when the job fails. */
  chargeKey: { type: String, default: null },
  workerId: { type: String, default: null },
  heartbeatAt: { type: Date, default: null },
  startedAt: { type: Date, default: null },
  finishedAt: { type: Date, default: null },
  mediaUrl: { type: String, default: null },
  error: { type: String, default: null },
}, { timestamps: true, versionKey: false });
jobSchema.index({ status: 1, createdAt: 1 });

export const RenderJob = mongoose.model('RenderJob', jobSchema);


/** True while a reel has a job waiting or rendering. */
export async function activeRenderJob(reelId: string) {
  return RenderJob.findOne({ reelId, status: { $in: ['queued', 'rendering'] } }).lean();
}

/** Adds a render job for a reel and marks the reel as queued. */
export async function enqueueRender(session: ScriptSession, chargeKey: string | null, persist: (session: ScriptSession) => Promise<void>) {
  const job = await RenderJob.create({ reelId: session.id, userId: session.userId, status: 'queued', chargeKey });
  session.renderJobId = String(job._id);
  // A video made before versions existed becomes version 1, so it stays while the new one renders.
  if (!session.versions?.length && session.renderState?.mediaUrl) {
    session.versions = [{ n: 1, mediaUrl: session.renderState.mediaUrl, createdAt: session.updatedAt ?? Date.now(), revision: '' }];
  }
  session.renderState = { status: 'queued', progress: 0 };
  await persist(session);
  return job;
}

/** Where the job sits in the queue (1 = next), or 0 when it is not waiting. */
export async function queuePosition(jobId: string) {
  const job = await RenderJob.findById(jobId, { status: 1, createdAt: 1 }).lean();
  if (!job || job.status !== 'queued') return 0;
  return 1 + await RenderJob.countDocuments({ status: 'queued', createdAt: { $lt: job.createdAt } });
}

async function loadSession(reelId: string, userId: string) {
  const cached = masterScriptService.getSession(reelId);
  if (cached) return cached;
  if (!reelMedia) return undefined;
  const stored = await readStoredReel(userId, reelId);
  return stored ? masterScriptService.setRestoredSession(stored.session) : undefined;
}

async function claimJob(workerId: string) {
  const now = new Date();
  return RenderJob.findOneAndUpdate(
    {
      $or: [
        { status: 'queued' },
        { status: 'rendering', heartbeatAt: { $lt: new Date(now.getTime() - STALE_MS) }, attempts: { $lt: MAX_ATTEMPTS } },
      ],
    },
    { $set: { status: 'rendering', workerId, heartbeatAt: now, startedAt: now, error: null }, $inc: { attempts: 1 } },
    { sort: { createdAt: 1 }, returnDocument: 'after' },
  );
}

/** Jobs left behind by a worker that stopped after its last try: fail them and give the credit back. */
async function failAbandoned() {
  const abandoned = await RenderJob.find({ status: 'rendering', heartbeatAt: { $lt: new Date(Date.now() - STALE_MS) }, attempts: { $gte: MAX_ATTEMPTS } });
  for (const job of abandoned) {
    await finishFailed(job, 'The render stopped twice before finishing. Render again.');
  }
}

async function finishFailed(job: InstanceType<typeof RenderJob>, message: string) {
  const updated = await RenderJob.findOneAndUpdate({ _id: job._id, status: { $in: ['queued', 'rendering'] } },
    { $set: { status: 'failed', error: message, finishedAt: new Date() } }, { returnDocument: 'after' });
  if (!updated) return;
  if (job.chargeKey) {
    try { await refundCredits(job.userId, job.chargeKey, 'Render failed'); }
    catch (error) { console.error(`[Render queue] Refund failed for ${job.chargeKey}:`, error); reportError(error, { refund: job.chargeKey }); }
  }
  const session = await loadSession(job.reelId, job.userId).catch(() => undefined);
  if (session && session.renderJobId === String(job._id)) {
    session.renderState = { status: 'failed', progress: 0, error: message };
    delete session.renderJobId;
    masterScriptService.updateSession(session);
    await saveStoredReel(session).catch(error => console.error('[Render queue] Could not save the failed state:', error));
  }
}

async function runJob(job: InstanceType<typeof RenderJob>, workerId: string) {
  const session = await loadSession(job.reelId, job.userId);
  if (!session || session.userId !== job.userId) return finishFailed(job, 'The reel was not found.');
  const heartbeat = setInterval(() => {
    RenderJob.updateOne({ _id: job._id, workerId }, { $set: { heartbeatAt: new Date() } }).catch(() => {});
  }, HEARTBEAT_MS);
  try {
    session.renderJobId = String(job._id);
    session.renderState = { status: 'rendering', progress: 2 };
    masterScriptService.updateSession(session);
    await restoreRenderInputs(session);
    const revision = renderRevision(session);
    const filename = `final-${randomUUID()}.mp4`;
    const output = path.resolve('media/runs', session.id, filename);
    let lastSaved = 0;
    // Decided when the render starts, so a pack bought while waiting in line already counts.
    const watermark = await needsWatermark(job.userId);
    const result = await renderKitReel(session, output, watermark, percent => {
      const progress = Math.min(99, Math.max(2, Math.round(percent)));
      if (session.renderState?.status === 'rendering' && progress > session.renderState.progress) {
        session.renderState = { status: 'rendering', progress };
        masterScriptService.updateSession(session);
        if (progress - lastSaved >= 5) {
          lastSaved = progress;
          RenderJob.updateOne({ _id: job._id, workerId }, { $set: { progress, heartbeatAt: new Date() } }).catch(() => {});
        }
      }
    });
    const qa = performMediaQA(result, session.timeline);
    if (!qa.passed) throw new Error(qa.errors.join('. '));
    const mediaUrl = `/media/runs/${session.id}/${filename}`;
    const completed = { status: 'completed' as const, progress: 100, mediaUrl, qa };
    session.usage = { ...session.usage, renders: (session.usage?.renders ?? 0) + 1 };
    delete session.renderJobId;
    // Keep the newest versions; older files are deleted once the new one is saved.
    const previous = session.versions ?? [];
    const version = { n: (previous.at(-1)?.n ?? 0) + 1, mediaUrl, createdAt: Date.now(), revision, ...(watermark ? { watermark } : {}),
      ...(Number.isFinite(qa?.durationSec) ? { durationSec: Math.round(qa.durationSec) } : {}) };
    // A version waiting to be posted on Instagram stays until it has gone out.
    const all = [...previous, version];
    const pinned = await pinnedVersions(session.id).catch(() => new Set<string>());
    const newest = new Set(all.slice(-keptVersions).map(kept => kept.mediaUrl));
    const versions = all.filter(kept => newest.has(kept.mediaUrl) || pinned.has(kept.mediaUrl));
    const dropped = all.filter(old => !versions.includes(old)).map(old => old.mediaUrl);
    await saveStoredReel({ ...session, versions, renderState: completed, updatedAt: Date.now() });
    session.versions = versions;
    session.renderState = completed;
    masterScriptService.updateSession(session);
    void removeVersionFiles(session, dropped).catch(error => console.warn(`[Render queue] Could not delete old versions of ${session.id}: ${(error as Error).message}`));
    await RenderJob.updateOne({ _id: job._id }, { $set: { status: 'done', progress: 100, mediaUrl, finishedAt: new Date() } });
  } catch (error) {
    console.error(`[Render queue] Render failed for ${job.reelId}:`, error);
    reportError(error, { render: job.reelId });
    await finishFailed(job, error instanceof KitCueError ? error.issues.join(' · ') : (error as Error).message);
  } finally {
    clearInterval(heartbeat);
  }
}

/** Starts a worker loop that renders up to `concurrency` jobs at once. Returns a stop function. */
export function startRenderWorker(concurrency = Number(process.env.RENDER_CONCURRENCY ?? 1)) {
  const workerId = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
  let running = 0;
  let stopped = false;
  let ticking = false;
  const tick = async () => {
    if (stopped || ticking) return;
    ticking = true;
    try {
      await failAbandoned();
      while (!stopped && running < concurrency) {
        const job = await claimJob(workerId);
        if (!job) break;
        running++;
        console.log(`[Render queue] ${workerId} rendering ${job.reelId} (try ${job.attempts}).`);
        void withApiUsage({ userId: job.userId, reelId: job.reelId }, () => runJob(job, workerId)).finally(() => { running--; void tick(); });
      }
    } catch (error) {
      console.error('[Render queue] Worker tick failed:', error);
    } finally {
      ticking = false;
    }
  };
  const timer = setInterval(tick, POLL_MS);
  timer.unref();
  void tick();
  console.log(`[Render queue] Worker ${workerId} started (concurrency ${concurrency}).`);
  return () => { stopped = true; clearInterval(timer); };
}
