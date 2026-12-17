// Visual-plan job queue in MongoDB, next to the render queue: the API adds a job and answers at once; a worker in the API
// process claims it, plans the scenes, makes the story pictures and preview stills. Up to PLAN_CONCURRENCY plans run at a
// time across all users; the rest wait in line. One plan per reel at a time (a user may plan another reel meanwhile).
// The plan so far is saved after every finished scene, so a stopped worker or a time limit loses nothing: the next try
// (automatic for a stopped worker, "Finish scenes" for the user) plans only what is missing.

import { reportError } from '../../bootstrap/monitoring.js';
import os from 'node:os';
import { withApiUsage } from '../usage/api-meter.js';
import { randomUUID } from 'node:crypto';
import mongoose, { Schema } from 'mongoose';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { readStoredReel, reelMedia, restoreRenderInputs, saveStoredReel } from '../storage/reel-store.js';
import { refundCredits } from '../accounts/credits.js';
import { PlanIncomplete, runAutomaticDirector, type DirectorProgress } from './director.js';
import { KitCueError } from './resolve.js';
import { generateKitAsset, kitRevision, missingAssets, renderKitStills, type KitVisuals } from './session-kit.js';
import type { ReelSpec } from './reel-spec.js';
import { notePictureFailure, picturesBusy, settlePictures } from './picture-retry.js';

const HEARTBEAT_MS = 15_000;
const STALE_MS = 2 * 60_000;
const MAX_ATTEMPTS = 2;
const POLL_MS = 2_000;
const minutes = (name: string, fallback: number) => {
  const value = Number(process.env[name] ?? fallback);
  return (Number.isFinite(value) && value > 0 ? value : fallback) * 60_000;
};
/** Whole plan, then one scene: safety nets that keep the plan so far and let Try again finish it, never skip scenes. */
const planTimeLimit = () => minutes('PLAN_TIME_LIMIT_MIN', 20);
const sceneTimeLimit = () => minutes('PLAN_SCENE_TIME_LIMIT_MIN', 5);
/** Scenes planned at once inside one plan. Keep 1 on a free AI tier (per-minute limits); 3–4 on a paid one. */
const parallelScenes = () => Math.max(1, Math.min(6, Number(process.env.PLAN_PARALLEL_SCENES ?? 1) || 1));

const jobSchema = new Schema({
  reelId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  status: { type: String, required: true, enum: ['queued', 'planning', 'done', 'failed'], index: true },
  progress: { message: String, completed: Number, total: Number },
  attempts: { type: Number, default: 0 },
  /** Ledger key of the plan charge (null for the free first plan), refunded when no plan comes out. */
  chargeKey: { type: String, default: null },
  workerId: { type: String, default: null },
  heartbeatAt: { type: Date, default: null },
  startedAt: { type: Date, default: null },
  finishedAt: { type: Date, default: null },
  error: { type: String, default: null },
  /** Scenes still missing when the plan stopped part-way. */
  missing: { type: Number, default: null },
}, { timestamps: true, versionKey: false });
jobSchema.index({ status: 1, createdAt: 1 });

export const PlanJob = mongoose.model('PlanJob', jobSchema);

/** What the page shows about a reel's latest plan job. "running" covers both waiting in line and planning. */
export type PlanJobView = { status: 'running' | 'done' | 'failed'; progress: DirectorProgress; error?: string; missing?: number; waiting?: number };

/** The reel's plan job that is waiting or running, if any. */
export async function activePlanJob(reelId: string) {
  return PlanJob.findOne({ reelId, status: { $in: ['queued', 'planning'] } }).lean();
}

/** The latest plan job of a reel, as the page shows it (finished jobs older than a day are not shown). */
export async function planJobView(reelId: string): Promise<PlanJobView | null> {
  const job = await PlanJob.findOne({ reelId }).sort({ createdAt: -1 }).lean();
  if (!job || (job.finishedAt && Date.now() - job.finishedAt.getTime() > 24 * 3600_000)) return null;
  const progress = { message: job.progress?.message ?? 'Starting…', completed: job.progress?.completed ?? 0, total: job.progress?.total ?? 1 };
  if (job.status === 'queued') {
    const ahead = await PlanJob.countDocuments({ status: 'queued', createdAt: { $lt: job.createdAt } });
    const running = await PlanJob.countDocuments({ status: 'planning' });
    const waiting = ahead + (running >= planConcurrency() ? 1 : 0);
    return { status: 'running', waiting, progress: { message: waiting ? `Waiting in line (${waiting} ahead)…` : 'Starting…', completed: 0, total: 1 } };
  }
  if (job.status === 'planning') return { status: 'running', progress };
  return { status: job.status as 'done' | 'failed', progress, ...(job.error ? { error: job.error } : {}), ...(job.missing ? { missing: job.missing } : {}) };
}

/** Adds a plan job for a reel. */
export async function enqueuePlan(session: ScriptSession, chargeKey: string | null) {
  return PlanJob.create({ reelId: session.id, userId: session.userId, status: 'queued', chargeKey, progress: { message: 'Starting…', completed: 0, total: 1 } });
}

async function loadSession(reelId: string, userId: string) {
  const cached = masterScriptService.getSession(reelId);
  if (cached) return cached;
  if (!reelMedia) return undefined;
  const stored = await readStoredReel(userId, reelId);
  return stored ? masterScriptService.setRestoredSession(stored.session) : undefined;
}

const persist = async (session: ScriptSession) => {
  session.updatedAt = Date.now();
  masterScriptService.updateSession(session);
  await saveStoredReel(session);
};

async function claimJob(workerId: string) {
  const now = new Date();
  return PlanJob.findOneAndUpdate(
    {
      $or: [
        { status: 'queued' },
        { status: 'planning', heartbeatAt: { $lt: new Date(now.getTime() - STALE_MS) }, attempts: { $lt: MAX_ATTEMPTS } },
      ],
    },
    { $set: { status: 'planning', workerId, heartbeatAt: now, startedAt: now, error: null }, $inc: { attempts: 1 } },
    { sort: { createdAt: 1 }, returnDocument: 'after' },
  );
}

async function finishFailed(job: InstanceType<typeof PlanJob>, message: string, missing?: number) {
  const updated = await PlanJob.findOneAndUpdate({ _id: job._id, status: { $in: ['queued', 'planning'] } },
    { $set: { status: 'failed', error: message, finishedAt: new Date(), ...(missing ? { missing } : {}) } }, { returnDocument: 'after' });
  if (!updated || !job.chargeKey) return;
  try { await refundCredits(job.userId, job.chargeKey, 'Visual plan failed'); }
  catch (error) { console.error(`[Plan queue] Refund failed for ${job.chargeKey}:`, error); reportError(error, { refund: job.chargeKey }); }
}

/** Jobs left behind by a worker that stopped after its last try: fail them and give the credit back (the draft stays). */
async function failAbandoned() {
  const abandoned = await PlanJob.find({ status: 'planning', heartbeatAt: { $lt: new Date(Date.now() - STALE_MS) }, attempts: { $gte: MAX_ATTEMPTS } });
  for (const job of abandoned) await finishFailed(job, 'Planning stopped twice before finishing. Try again to finish the scenes.');
}

function acceptPlan(session: ScriptSession, spec: ReelSpec, extra: Partial<KitVisuals>) {
  const previous = session.kitVisuals?.assets ?? {};
  const assets = Object.fromEntries(spec.assets.filter(asset => previous[asset.id]).map(asset => [asset.id, previous[asset.id]]));
  session.kitVisuals = { source: 'automatic', spec, assets, updatedAt: Date.now(), ...extra };
  delete session.kitDraft;
}

async function runJob(job: InstanceType<typeof PlanJob>, workerId: string) {
  const session = await loadSession(job.reelId, job.userId);
  if (!session || session.userId !== job.userId) return finishFailed(job, 'The reel was not found.');
  let lastProgress = '';
  const setProgress = (progress: DirectorProgress) => {
    const text = JSON.stringify(progress);
    if (text === lastProgress) return;
    lastProgress = text;
    PlanJob.updateOne({ _id: job._id, workerId }, { $set: { progress, heartbeatAt: new Date() } }).catch(() => {});
  };
  const heartbeat = setInterval(() => {
    PlanJob.updateOne({ _id: job._id, workerId }, { $set: { heartbeatAt: new Date() } }).catch(() => {});
  }, HEARTBEAT_MS);
  let planned = false;
  try {
    const started = Date.now();
    const result = await runAutomaticDirector(session, setProgress, {
      draft: session.kitDraft,
      onDraft: async draft => { session.kitDraft = draft; await persist(session).catch(error => console.warn(`[Plan queue] Could not save the plan so far: ${(error as Error).message}`)); },
      deadline: started + planTimeLimit(),
      sceneBudgetMs: sceneTimeLimit(),
      parallel: parallelScenes(),
    });
    acceptPlan(session, result.spec, { model: result.model, issues: result.issues });
    session.usage = { ...session.usage, plans: (session.usage?.plans ?? 0) + 1 };
    planned = true;
    await persist(session);
    const kit = session.kitVisuals!;
    picturesBusy.add(session.id);
    try {
      for (const missing of missingAssets(kit)) {
        setProgress({ message: `Drawing the story pictures…`, completed: 0, total: 1 });
        try { await generateKitAsset(session, missing); } catch (error) {
          // The first failure is the cause; later ones are usually "make the character sheet first".
          kit.imageError ??= (error as Error).message;
        }
      }
    } finally { picturesBusy.delete(session.id); }
    // Missing pictures keep the reel's credit and are tried again in the background (picture-retry.ts).
    if (missingAssets(kit).length) notePictureFailure(session); else settlePictures(session);
    await persist(session);
    if (!missingAssets(kit).length) {
      setProgress({ message: 'Rendering preview stills…', completed: 0, total: 1 });
      await restoreRenderInputs(session);
      kit.stills = await renderKitStills(session);
      kit.stillsRevision = kitRevision(kit, session);
      await persist(session);
    }
    await PlanJob.updateOne({ _id: job._id }, { $set: { status: 'done', finishedAt: new Date(), progress: { message: 'Visual plan ready.', completed: 1, total: 1 } } });
    console.log(`[Plan queue] Planned ${job.reelId} in ${Math.round((Date.now() - started) / 1000)} s${result.issues.length ? ` (${result.issues.length} note(s))` : ''}.`);
  } catch (error) {
    if (error instanceof PlanIncomplete) {
      // Keep what was planned; Try again plans only the missing scenes.
      session.kitDraft = error.draft;
      await persist(session).catch(saveError => console.warn(`[Plan queue] Could not save the partial plan for ${job.reelId}: ${(saveError as Error).message}`));
    } else console.error(`[Plan queue] Plan failed for ${job.reelId}:`, error);
    const message = error instanceof KitCueError ? error.issues.slice(0, 6).join(' · ') : (error as Error).message;
    // After the plan is in, a failed picture or still does not undo it (the charge stays; pictures are retried from the page).
    if (planned) await PlanJob.updateOne({ _id: job._id }, { $set: { status: 'done', finishedAt: new Date(), error: message } });
    else await finishFailed(job, message, error instanceof PlanIncomplete ? error.failed : undefined);
  } finally {
    clearInterval(heartbeat);
  }
}

const planConcurrency = () => Math.max(1, Math.min(8, Number(process.env.PLAN_CONCURRENCY ?? 2) || 2));

/** Starts a worker loop that plans up to PLAN_CONCURRENCY reels at once. Returns a stop function. */
export function startPlanWorker(concurrency = planConcurrency()) {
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
        console.log(`[Plan queue] ${workerId} planning ${job.reelId} (try ${job.attempts}).`);
        void withApiUsage({ userId: job.userId, reelId: job.reelId }, () => runJob(job, workerId)).finally(() => { running--; void tick(); });
      }
    } catch (error) {
      console.error('[Plan queue] Worker tick failed:', error);
    } finally {
      ticking = false;
    }
  };
  const timer = setInterval(tick, POLL_MS);
  timer.unref();
  void tick();
  console.log(`[Plan queue] Worker ${workerId} started (concurrency ${concurrency}, ${parallelScenes()} scene(s) at once).`);
  return () => { stopped = true; clearInterval(timer); };
}
