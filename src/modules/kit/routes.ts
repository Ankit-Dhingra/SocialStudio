// Scene-kit API: /api/pipeline/kit/* (mounted after auth and session-ownership checks).
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express, { type RequestHandler } from 'express';
import { masterScriptService, type ScriptSession } from '../ai-script/master-script-service.js';
import { performMediaQA } from '../qa/media-qa.js';
import { restoreRenderInputs, saveStoredReel } from '../storage/reel-store.js';
import { assetPrompts, manualDirectorPrompt, repairPrompt, runAutomaticDirector, sourcePack, type DirectorProgress } from './director.js';
import { KitCueError, normalizeSpec } from './resolve.js';
import {
  generateKitAsset, kitRevision, missingAssets, renderKitReel, renderKitStills, resolveForSession, saveKitAsset, strippedJson, type KitVisuals,
} from './session-kit.js';
import type { ReelSpec } from './reel-spec.js';
import { logoNames, resolveLogo, saveCustomLogo, saveLogoAlias } from './logos.js';
import { defaultTheme, themeIds, themes, type ThemeId } from './themes.js';
import { defaultGenre, genreIds, genres, type GenreId } from './genres.js';

type Deps = { persist: (session: ScriptSession) => Promise<void>; work: (handler: RequestHandler) => RequestHandler };
type AutoJob = { status: 'running' | 'done' | 'failed'; progress: DirectorProgress; error?: string };
const autoJobs = new Map<string, AutoJob>();
const busy = new Set<string>();

const scriptPromptText = () => fs.readFileSync(new URL('../ai-script/master-script-prompt.txt', import.meta.url), 'utf8');

function needsNarration(session: ScriptSession | undefined): string | undefined {
  if (!session) return 'Session not found.';
  if (!session.audioResult?.clips?.length || !session.timeline?.segments?.length) return 'Generate the voiceover (Stage 2) first: visuals are timed to the spoken words.';
  if (session.timeline.segments.some((segment: any) => !segment.wordFrames?.length)) return 'The voiceover has no word timings. Regenerate it in Stage 2.';
  return undefined;
}

function kitState(session: ScriptSession) {
  const kit = session.kitVisuals;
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
    auto: autoJobs.get(session.id) ?? null,
    busy: busy.has(session.id),
  };
}

function acceptSpec(session: ScriptSession, spec: ReelSpec, source: KitVisuals['source'], extra: Partial<KitVisuals> = {}) {
  const previous = session.kitVisuals?.assets ?? {};
  const assets = Object.fromEntries(spec.assets.filter(asset => previous[asset.id]).map(asset => [asset.id, previous[asset.id]]));
  session.kitVisuals = { source, spec, assets, updatedAt: Date.now(), ...extra };
}

export function kitRouter({ persist, work }: Deps) {
  const router = express.Router();
  const json = express.json({ limit: '64kb' });
  const text = express.text({ type: () => true, limit: '512kb' });
  const image = express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'], limit: '12mb' });
  const session = (id: string) => masterScriptService.getSession(id);
  const guard = (id: string) => {
    if (busy.has(id)) return 'Another visual step is running for this reel. Wait for it to finish.';
    if (autoJobs.get(id)?.status === 'running') return 'The automatic visual director is still running.';
    if (session(id)?.renderState?.status === 'rendering') return 'Wait for the current video export to finish.';
    return undefined;
  };

  router.get('/script-prompt', (req, res) => {
    const topic = String(req.query.topic ?? '').trim().slice(0, 200);
    const angle = String(req.query.angle ?? '').trim().slice(0, 300);
    res.json({ prompt: `${scriptPromptText()}\n\n---\n\nTOPIC: ${topic || '<topic>'}${angle ? `\nANGLE: ${angle}` : ''}` });
  });

  router.get('/source-pack', (_req, res) => res.json({ files: sourcePack(scriptPromptText()) }));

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

  router.get('/:sessionId', (req, res) => {
    const current = session(req.params.sessionId);
    if (!current) return res.status(404).json({ error: 'Session not found.' });
    const blocked = needsNarration(current);
    res.json({ ...kitState(current), blocked: blocked ?? null,
      prompts: blocked ? null : { short: manualDirectorPrompt(current, { withGuide: false }), full: manualDirectorPrompt(current, { withGuide: true }) } });
  });

  router.post('/:sessionId/spec', text, work(async (req, res) => {
    const current = session(req.params.sessionId);
    const blocked = needsNarration(current) ?? guard(req.params.sessionId);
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
    res.json({ ok: true, ...kitState(current!) });
  }));

  router.post('/:sessionId/auto', work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = needsNarration(current) ?? guard(id);
    if (blocked) return res.status(409).json({ error: blocked });
    const job: AutoJob = { status: 'running', progress: { message: 'Starting…', completed: 0, total: 1 } };
    autoJobs.set(id, job);
    res.status(202).json({ ok: true, auto: job });
    try {
      const result = await runAutomaticDirector(current!, progress => { job.progress = progress; });
      acceptSpec(current!, result.spec, 'automatic', { model: result.model, issues: result.issues });
      await persist(current!);
      for (const missing of missingAssets(current!.kitVisuals!)) {
        job.progress = { message: `Generating story image "${missing}" (Cloudflare)…`, completed: 0, total: 1 };
        try { await generateKitAsset(current!, missing); } catch (error) { current!.kitVisuals!.issues = [...current!.kitVisuals!.issues ?? [], (error as Error).message]; }
      }
      await persist(current!);
      if (!missingAssets(current!.kitVisuals!).length) {
        job.progress = { message: 'Rendering preview stills…', completed: 0, total: 1 };
        await restoreRenderInputs(current!);
        current!.kitVisuals!.stills = await renderKitStills(current!);
        current!.kitVisuals!.stillsRevision = kitRevision(current!.kitVisuals!, current!);
        await persist(current!);
      }
      job.status = 'done';
      job.progress = { message: 'Visual plan ready.', completed: 1, total: 1 };
    } catch (error) {
      job.status = 'failed';
      job.error = error instanceof KitCueError ? error.issues.slice(0, 6).join(' · ') : (error as Error).message;
    }
  }));

  router.put('/:sessionId/assets/:assetId', image, work(async (req, res) => {
    const current = session(req.params.sessionId);
    const blocked = guard(req.params.sessionId);
    if (!current?.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    if (blocked) return res.status(409).json({ error: blocked });
    if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Upload a PNG, JPEG or WebP image.' });
    try { await saveKitAsset(current, req.params.assetId, req.body, 'upload'); } catch (error) { return res.status(400).json({ error: (error as Error).message }); }
    await persist(current);
    res.json({ ok: true, ...kitState(current) });
  }));

  router.post('/:sessionId/assets/:assetId/generate', work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = guard(id);
    if (!current?.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    if (blocked) return res.status(409).json({ error: blocked });
    busy.add(id);
    try { await generateKitAsset(current, req.params.assetId); } catch (error) { return res.status(502).json({ error: (error as Error).message }); }
    finally { busy.delete(id); }
    await persist(current);
    res.json({ ok: true, ...kitState(current) });
  }));

  // The look of the reel. Stills and the render pick it up; story images already made keep their style until regenerated.
  router.put('/:sessionId/theme', json, work(async (req, res) => {
    const current = session(req.params.sessionId);
    if (!current) return res.status(404).json({ error: 'Session not found.' });
    const theme = String(req.body?.theme ?? '');
    if (!(themeIds as readonly string[]).includes(theme)) return res.status(400).json({ error: `Theme must be one of: ${themeIds.join(', ')}.` });
    current.theme = theme as ThemeId;
    await persist(current);
    res.json({ ok: true, ...kitState(current) });
  }));

  // What the reel is about. The next visual plan (automatic or the copied director prompt) uses its scenes and vocabulary.
  router.put('/:sessionId/genre', json, work(async (req, res) => {
    const current = session(req.params.sessionId);
    if (!current) return res.status(404).json({ error: 'Session not found.' });
    const genre = String(req.body?.genre ?? '');
    if (!(genreIds as readonly string[]).includes(genre)) return res.status(400).json({ error: `Genre must be one of: ${genreIds.join(', ')}.` });
    current.genre = genre as GenreId;
    await persist(current);
    res.json({ ok: true, ...kitState(current) });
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
    res.json({ ok: true, ...kitState(current!) });
  }));

  router.post('/:sessionId/stills', work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = needsNarration(current) ?? guard(id);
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
      res.json({ ok: true, ...kitState(current!) });
    } catch (error) {
      res.status(error instanceof KitCueError ? 422 : 500).json({ error: error instanceof KitCueError ? error.issues.join(' · ') : (error as Error).message });
    } finally { busy.delete(id); }
  }));

  router.post('/:sessionId/render', work(async (req, res) => {
    const id = req.params.sessionId;
    const current = session(id);
    const blocked = needsNarration(current) ?? guard(id);
    if (blocked) return res.status(409).json({ error: blocked });
    if (!current!.kitVisuals) return res.status(409).json({ error: 'Create the visual plan first.' });
    const missing = missingAssets(current!.kitVisuals);
    if (missing.length) return res.status(409).json({ error: `Add the story image(s) first: ${missing.join(', ')}.` });
    const filename = `final-${randomUUID()}.mp4`;
    const output = path.resolve('media/runs', id, filename);
    current!.renderState = { status: 'rendering', progress: 2 };
    await persist(current!);
    res.json({ ok: true, renderState: current!.renderState });
    try {
      await restoreRenderInputs(current!);
      const result = await renderKitReel(current!, output, percent => {
        const progress = Math.min(99, Math.max(2, percent));
        if (current!.renderState?.status === 'rendering' && progress > current!.renderState.progress) {
          current!.renderState = { status: 'rendering', progress };
          masterScriptService.updateSession(current!);
        }
      });
      const qa = performMediaQA(result, current!.timeline);
      if (!qa.passed) throw new Error(qa.errors.join('. '));
      const completed = { status: 'completed' as const, progress: 100, mediaUrl: `/media/runs/${id}/${filename}`, qa };
      await saveStoredReel({ ...current!, renderState: completed, updatedAt: Date.now() });
      current!.renderState = completed;
      masterScriptService.updateSession(current!);
    } catch (error) {
      console.error(`[Kit] Render failed for ${id}:`, error);
      current!.renderState = { status: 'failed', progress: 0, error: error instanceof KitCueError ? error.issues.join(' · ') : (error as Error).message };
      await persist(current!);
    }
  }));

  return router;
}
