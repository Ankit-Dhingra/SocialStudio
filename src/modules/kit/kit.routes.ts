// Scene-kit API: /api/pipeline/kit/* (mounted after auth and session-ownership checks).
import { randomUUID } from 'node:crypto';
import express, { type RequestHandler } from 'express';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { restoreRenderInputs } from '../storage/reel-store.js';
import { assetPrompts, manualDirectorPrompt, planDraftKey, repairPrompt, sourcePack } from './director.js';
import { activePlanJob, enqueuePlan, planJobView } from './plan-queue.js';
import { notePictureFailure, picturesBusy, reactivated, reactivationKey, settlePictures } from './picture-retry.js';
import { KitCueError, normalizeSpec } from './resolve.js';
import {
  generateWithDependents, redrawPictures, kitRevision, missingAssets, renderKitStills, renderRevision, resolveForSession, saveKitAsset, strippedJson, type KitVisuals,
} from './session-kit.js';
import type { ReelSpec } from './reel-spec.js';
import { logoNames, resolveLogo, saveCustomLogo, saveLogoAlias } from './logos.js';
import { defaultTheme, themeIds, themes, type ThemeId } from './themes.js';
import { defaultGenre, genreIds, genres, type GenreId } from './genres.js';
import { scriptPrompt } from '../ai-script/script-prompts.js';
import { channelFor } from '../accounts/preferences.js';
import { chargeAccount, creditCost, NotEnoughCredits, refundAccount } from '../accounts/credits.js';
import { activeRenderJob, enqueueRender } from '../render/render-queue.js';

type Deps = { persist: (session: ScriptSession) => Promise<void>; work: (handler: RequestHandler) => RequestHandler };
const busy = new Set<string>();


function needsNarration(session: ScriptSession | undefined): string | undefined {
  if (!session) return 'Session not found.';
  if (!session.audioResult?.clips?.length || !session.timeline?.segments?.length) return 'Generate the voiceover (Stage 2) first: visuals are timed to the spoken words.';
  if (session.timeline.segments.some((segment: any) => !segment.wordFrames?.length)) return 'The voiceover has no word timings. Regenerate it in Stage 2.';
  return undefined;
}

async function kitState(session: ScriptSession) {
  const kit = session.kitVisuals;
  const auto = await planJobView(session.id).catch(() => null);
  return {
    kit: kit ?? null,
    revision: kit ? kitRevision(kit, session) : null,
    missingAssets: kit ? missingAssets(kit) : [],
    imagePrompts: kit ? assetPrompts(kit.spec, session.theme) : [],
    theme: session.theme ?? defaultTheme,
    themes: themeIds.map(id => ({ id, label: themes[id].label, description: themes[id].description })),
    genre: session.genre ?? defaultGenre,
    genres: genreIds.map(id => ({ id, label: genres[id].label, description: genres[id].description })),
    stillsCurrent: Boolean(kit?.stills?.length && kit.stillsRevision === kitRevision(kit, session)),
    warnings: kit ? (() => { try { return resolveForSession(session, kit.spec, kit.assets).warnings; } catch { return []; } })() : [],
    auto,
    draft: draftState(session),
    busy: busy.has(session.id) || picturesBusy.has(session.id),
    // What the paid extras cost now, so the page can ask first (the first plan is part of the reel's credit).
    // Drawing the story pictures again is free the first time for each reel (2 pictures cost us little; a bad one costs the creator a reel).
    costs: { plan: (session.usage?.plans ?? 0) >= 1 ? creditCost.plan : 0, redraw: redrawCost(session) },
    // What each missing picture should show, so the creator can upload their own.
    missingPictures: kit ? missingAssets(kit).map(id => ({ id, about: shortAbout(kit.spec.assets.find(asset => asset.id === id)?.prompt) })) : [],
    pictures: session.pictureWait
      ? { waiting: !session.pictureWait.refundedAt, refunded: Boolean(session.pictureWait.refundedAt), nextAt: session.pictureWait.nextAt, cost: creditCost.reel }
      : null,
  };
}

const redrawCost = (session: ScriptSession) => (session.usage?.redraws ?? 0) >= 1 ? creditCost.image : 0;

function shortAbout(prompt = '') {
  const first = prompt.split(/(?<=[.!?])\s/)[0] ?? '';
  return first.length > 160 ? `${first.slice(0, 157).trimEnd()}…` : first;
}

/**
 * A reel whose credit was put back (no pictures within a day) takes it again to be finished. Returns the charge key,
 * undefined when nothing needs charging, or sends the confirm / not-enough-credits answer and returns false.
 */
async function reactivation(session: ScriptSession, req: express.Request, res: express.Response): Promise<string | null | undefined | false> {
  if (!session.pictureWait?.refundedAt) return undefined;
  if (req.query.confirm !== '1' && req.body?.confirm !== true) {
    res.status(409).json({ error: `Your credit for this reel was put back. Finishing it uses ${creditCost.reel} credit.`, code: 'confirm', cost: creditCost.reel });
    return false;
  }
  try { return await chargeAccount(res, creditCost.reel, 'reel', reactivationKey(session), session.id); } catch (error) {
    if (error instanceof NotEnoughCredits) { res.status(402).json({ error: error.message, code: 'credits' }); return false; }
    throw error;
  }
}

/** Progress of a plan that stopped part-way, while it still matches the voice (survives a server restart, unlike the job). */
function draftState(session: ScriptSession) {
  const draft = session.kitDraft;
  if (!draft || !session.timeline?.segments?.length) return null;
  try { if (draft.key !== planDraftKey(session)) return null; } catch { return null; }
  return { done: draft.beats.filter(Boolean).length, total: draft.beats.length };
}

function acceptSpec(session: ScriptSession, spec: ReelSpec, source: KitVisuals['source'], extra: Partial<KitVisuals> = {}) {
  const previous = session.kitVisuals?.assets ?? {};
  const assets = Object.fromEntries(spec.assets.filter(asset => previous[asset.id]).map(asset => [asset.id, previous[asset.id]]));
  session.kitVisuals = { source, spec, assets, updatedAt: Date.now(), ...extra };
  delete session.kitDraft;
}

export function kitRouter({ persist, work }: Deps) {
  const router = express.Router();
  const json = express.json({ limit: '64kb' });
  const text = express.text({ type: () => true, limit: '512kb' });
  const image = express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'], limit: '12mb' });
  const session = (id: string) => masterScriptService.getSession(id);
  const guard = async (id: string) => {
    if (busy.has(id) || picturesBusy.has(id)) return 'Another visual step is running for this reel. Wait for it to finish.';
    if (await activePlanJob(id)) return 'The scenes for this reel are still being planned.';
    if (['queued', 'rendering'].includes(session(id)?.renderState?.status ?? '')) return 'Wait for the current video export to finish.';
    return undefined;
  };

  // Manual ChatGPT path: the same genre script prompt the app uses, with the account's channel name.
  router.get('/script-prompt', async (req, res) => {
    const topic = String(req.query.topic ?? '').trim().slice(0, 200);
    const angle = String(req.query.angle ?? '').trim().slice(0, 300);
    const prompt = scriptPrompt(String(req.query.genre ?? ''), await channelFor(res));
    res.json({ prompt: `${prompt}\n\n---\n\nTOPIC: ${topic || '<topic>'}${angle ? `\nANGLE: ${angle}` : ''}` });
  });

  router.get('/source-pack', async (req, res) => res.json({ files: sourcePack(scriptPrompt(String(req.query.genre ?? ''), await channelFor(res))) }));

  // Logos: every brand named in the plan, found in your uploads or the Simple Icons library, or missing.
  router.get('/:sessionId/logos', (req, res) => {
    const current = session(req.params.sessionId);
    if (!current) return res.status(404).json({ error: 'Session not found.' });
    const names = current.kitVisuals ? logoNames(current.kitVisuals.spec) : [];
    res.json({ logos: names.map(name => { const { logo: _logo, file: _file, ...status } = resolveLogo(name, true); return status; }) });
  });
  const logoImage = express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/octet-stream'], limit: '2mb' });
  router.put('/logos/:name', logoImage, (req, res) => {
    if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Upload a PNG, JPEG, WebP or SVG logo.' });
    try { saveCustomLogo(req.params.name, req.body); } catch (error) { return res.status(400).json({ error: (error as Error).message }); }
    res.json({ ok: true });
  });
  router.post('/logos/:name/alias', json, (req, res) => {
    const library = String(req.body?.library ?? '').trim();
    if (!library) return res.status(400).json({ error: 'Type the library logo name, e.g. PostgreSQL.' });
    try { res.json({ ok: true, title: saveLogoAlias(req.params.name, library) }); } catch (error) { res.status(400).json({ error: (error as Error).message }); }
  });

  router.get('/:sessionId', async (req, res, next) => {
    try {
      const current = session(req.params.sessionId);
      if (!current) return res.status(404).json({ error: 'Session not found.' });
      const blocked = needsNarration(current);
      res.json({ ...(await kitState(current)), blocked: blocked ?? null,
        prompts: blocked ? null : { short: manualDirectorPrompt(current, { withGuide: false }), full: manualDirectorPrompt(current, { withGuide: true }) } });
    } catch (error) { next(error); }
  });

  router.post('/:sessionId/spec', text, work(async (req, res) => {
    const current = session(req.params.sessionId);
    const blocked = needsNarration(current) ?? await guard(req.params.sessionId);
    if (blocked) return res.status(409).json({ error: blocked });
    let parsed: unknown;
    try { parsed = strippedJson(String(req.body ?? '')); } catch {
      const issues = ['The text is not valid JSON. Return exactly one JSON object.'];
      return res.status(422).json({ ok: false, issues, repairPrompt: repairPrompt(issues) });
    }
    try {
      resolveForSession(current!, parsed);
    } catch (error) {
      if (!(error instanceof KitCueError)) throw error;
      return res.status(422).json({ ok: false, issues: error.issues, repairPrompt: repairPrompt(error.issues) });
    }
    acceptSpec(current!, normalizeSpec(parsed) as ReelSpec, 'manual');
    await persist(current!);
    res.json({ ok: true, ...(await kitState(current!)) });
  }));

  router.post('/:sessionId/auto', work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = needsNarration(current) ?? await guard(id);
    if (blocked) return res.status(409).json({ error: blocked });
    // The first automatic plan is part of the reel's credit; each new plan after it costs extra.
    let charge: string | null;
    try {
      charge = await chargeAccount(res, (current!.usage?.plans ?? 0) >= 1 ? creditCost.plan : 0, 'plan', `plan:${id}:${randomUUID()}`, id);
    } catch (error) {
      if (error instanceof NotEnoughCredits) return res.status(402).json({ error: error.message, code: 'credits' });
      throw error;
    }
    // The plan runs in the plan queue (plan-queue.ts): this answers at once and frees the studio for other work.
    try { await enqueuePlan(current!, charge); } catch (error) {
      await refundAccount(res, charge, 'Visual plan could not be queued');
      throw error;
    }
    res.status(202).json({ ok: true, ...(await kitState(current!)) });
  }));

  router.put('/:sessionId/assets/:assetId', image, work(async (req, res) => {
    const current = session(req.params.sessionId);
    const blocked = await guard(req.params.sessionId);
    if (!current?.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    if (blocked) return res.status(409).json({ error: blocked });
    if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Upload a PNG, JPEG or WebP image.' });
    const again = await reactivation(current, req, res);
    if (again === false) return;
    try { await saveKitAsset(current, req.params.assetId, req.body, 'upload'); } catch (error) {
      await refundAccount(res, again ?? null, 'Picture upload failed');
      return res.status(400).json({ error: (error as Error).message });
    }
    if (again !== undefined) reactivated(current, again);
    settlePictures(current);
    await persist(current);
    res.json({ ok: true, ...(await kitState(current)) });
  }));

  router.post('/:sessionId/assets/:assetId/generate', work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = await guard(id);
    if (!current?.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    if (blocked) return res.status(409).json({ error: blocked });
    // A missing image is part of the reel's credit; replacing one that exists costs extra.
    const replacing = !missingAssets(current.kitVisuals).includes(req.params.assetId);
    // Finishing a refunded reel takes its credit again (put back if the picture still can't be made).
    const again = replacing ? undefined : await reactivation(current, req, res);
    if (again === false) return;
    let charge: string | null = again ?? null;
    if (again === undefined) {
      try {
        charge = await chargeAccount(res, replacing ? creditCost.image : 0, 'image', `image:${id}:${randomUUID()}`, id);
      } catch (error) {
        if (error instanceof NotEnoughCredits) return res.status(402).json({ error: error.message, code: 'credits' });
        throw error;
      }
    }
    busy.add(id);
    // A picture drawn from this one (picture 2 from picture 1) is drawn again too, at no extra cost.
    try { await generateWithDependents(current, req.params.assetId); } catch (error) {
      await refundAccount(res, charge, 'Image could not be generated');
      current.kitVisuals.imageError = (error as Error).message;
      // A missing picture keeps the reel's credit; the background tries again (a refunded reel stays refunded).
      if (!replacing || missingAssets(current.kitVisuals).length) notePictureFailure(current);
      await persist(current);
      return res.status(502).json({ error: (error as Error).message, code: 'image' });
    }
    finally { busy.delete(id); }
    if (again !== undefined) reactivated(current, again);
    settlePictures(current);
    await persist(current);
    res.json({ ok: true, ...(await kitState(current)) });
  }));

  // Draw all story pictures again (picture 1, then picture 2 from it). The first time per reel is free; then it costs an image.
  router.post('/:sessionId/pictures/redraw', json, work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = await guard(id);
    if (!current?.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    if (blocked) return res.status(409).json({ error: blocked });
    if (missingAssets(current.kitVisuals).length) return res.status(409).json({ error: 'Draw the missing pictures first (that is free).' });
    const cost = redrawCost(current);
    if (cost > 0 && req.body?.confirm !== true) return res.status(409).json({ error: `Drawing the pictures again costs ${cost} credit.`, code: 'confirm', cost });
    let charge: string | null;
    try {
      charge = await chargeAccount(res, cost, 'image', `image:${id}:${randomUUID()}`, id);
    } catch (error) {
      if (error instanceof NotEnoughCredits) return res.status(402).json({ error: error.message, code: 'credits' });
      throw error;
    }
    const before = JSON.stringify(current.kitVisuals.assets);
    busy.add(id);
    try { await redrawPictures(current); } catch (error) {
      current.kitVisuals.imageError = (error as Error).message;
      // Nothing new was drawn: the credit goes back. A picture left missing is drawn again in the background (free).
      if (JSON.stringify(current.kitVisuals.assets) === before) await refundAccount(res, charge, 'Pictures could not be drawn again');
      else current.usage = { ...current.usage, redraws: (current.usage?.redraws ?? 0) + 1 };
      if (missingAssets(current.kitVisuals).length) notePictureFailure(current);
      await persist(current);
      return res.status(502).json({ error: (error as Error).message, code: 'image' });
    }
    finally { busy.delete(id); }
    current.usage = { ...current.usage, redraws: (current.usage?.redraws ?? 0) + 1 };
    settlePictures(current);
    await persist(current);
    res.json({ ok: true, ...(await kitState(current)) });
  }));

  // The look of the reel. Stills and the render pick it up; story images already made keep their style until regenerated.
  router.put('/:sessionId/theme', json, work(async (req, res) => {
    const current = session(req.params.sessionId);
    if (!current) return res.status(404).json({ error: 'Session not found.' });
    const theme = String(req.body?.theme ?? '');
    if (!(themeIds as readonly string[]).includes(theme)) return res.status(400).json({ error: `Theme must be one of: ${themeIds.join(', ')}.` });
    current.theme = theme as ThemeId;
    await persist(current);
    res.json({ ok: true, ...(await kitState(current)) });
  }));

  // What the reel is about. The next visual plan (automatic or the copied director prompt) uses its scenes and vocabulary.
  router.put('/:sessionId/genre', json, work(async (req, res) => {
    const current = session(req.params.sessionId);
    if (!current) return res.status(404).json({ error: 'Session not found.' });
    const genre = String(req.body?.genre ?? '');
    if (!(genreIds as readonly string[]).includes(genre)) return res.status(400).json({ error: `Genre must be one of: ${genreIds.join(', ')}.` });
    current.genre = genre as GenreId;
    await persist(current);
    res.json({ ok: true, ...(await kitState(current)) });
  }));

  router.post('/:sessionId/assets/:assetId/focus', json, work(async (req, res) => {
    const current = session(req.params.sessionId);
    const asset = current?.kitVisuals?.assets[req.params.assetId];
    const x = Number(req.body?.x);
    const y = Number(req.body?.y);
    if (!asset?.url) return res.status(409).json({ error: 'Add the image first.' });
    if (!(x >= 0.05 && x <= 0.95 && y >= 0.1 && y <= 0.8)) return res.status(400).json({ error: 'Pick a point inside the image (away from the very edges).' });
    asset.focus = { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 };
    current!.kitVisuals!.updatedAt = Date.now();
    await persist(current!);
    res.json({ ok: true, ...(await kitState(current!)) });
  }));

  router.post('/:sessionId/stills', work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = needsNarration(current) ?? await guard(id);
    if (blocked) return res.status(409).json({ error: blocked });
    if (!current!.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    const missing = missingAssets(current!.kitVisuals);
    if (missing.length) return res.status(409).json({ error: `Add the story image(s) first: ${missing.join(', ')}.` });
    busy.add(id);
    try {
      await restoreRenderInputs(current!);
      const revision = kitRevision(current!.kitVisuals, current!);
      const stills = await renderKitStills(current!);
      current!.kitVisuals.stills = stills;
      current!.kitVisuals.stillsRevision = revision;
      await persist(current!);
      busy.delete(id);
      res.json({ ok: true, ...(await kitState(current!)) });
    } catch (error) {
      res.status(error instanceof KitCueError ? 422 : 500).json({ error: error instanceof KitCueError ? error.issues.join(' · ') : (error as Error).message });
    } finally { busy.delete(id); }
  }));

  router.post('/:sessionId/render', json, work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = needsNarration(current) ?? await guard(id);
    if (blocked) return res.status(409).json({ error: blocked });
    if (!current!.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    const missing = missingAssets(current!.kitVisuals);
    if (missing.length) return res.status(409).json({ error: `Add the story image(s) first: ${missing.join(', ')}.` });
    if (await activeRenderJob(id)) return res.status(409).json({ error: 'This reel is already waiting to render.' });
    // Nothing changed since the newest version: show that one again, free.
    const latest = current!.versions?.at(-1);
    if (latest?.revision && latest.revision === renderRevision(current!)) {
      if (current!.renderState?.mediaUrl !== latest.mediaUrl) {
        current!.renderState = { status: 'completed', progress: 100, mediaUrl: latest.mediaUrl };
        await persist(current!);
      }
      return res.json({ ok: true, unchanged: true, version: latest, renderState: current!.renderState });
    }
    // The first render is part of the reel's credit; each render after it costs extra (put back if the render fails).
    const cost = (current!.usage?.renders ?? 0) >= 1 ? creditCost.render : 0;
    if (cost > 0 && req.body?.confirm !== true) {
      return res.status(409).json({ error: `A new version costs ${cost} credit.`, code: 'confirm', cost });
    }
    let charge: string | null;
    try {
      charge = await chargeAccount(res, cost, 'render', `render:${id}:${randomUUID()}`, id);
    } catch (error) {
      if (error instanceof NotEnoughCredits) return res.status(402).json({ error: error.message, code: 'credits' });
      throw error;
    }
    try {
      const job = await enqueueRender(current!, charge, persist);
      res.status(202).json({ ok: true, renderState: current!.renderState, jobId: String(job._id) });
    } catch (error) {
      await refundAccount(res, charge, 'Render could not be queued');
      throw error;
    }
  }));

  return router;
}
