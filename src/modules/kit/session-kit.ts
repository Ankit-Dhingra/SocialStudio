// Scene-kit visuals for a pipeline session: saved spec, story images, stills and final render.
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import type { ScriptSession } from '../ai-script/master-script-service.js';
import { getRenderingConfig, inspectReelOutput, stageRunAudio, type RenderResult } from '../render/video-renderer.js';
import type { ReelSpec } from './reel-spec.js';
import { resolveReel, segmentsFromSession, type ResolvedReel } from './resolve.js';
import { storyImagePrompt } from './style.js';
import { stageLogos } from './logos.js';

export type KitAsset = { url?: string; focus?: { x: number; y: number }; source?: 'upload' | 'cloudflare' | 'openai'; updatedAt?: number };
export interface KitVisuals {
  source: 'manual' | 'automatic';
  spec: ReelSpec;
  assets: Record<string, KitAsset>;
  stills?: Array<{ shot: number; label: string; kind: string; url: string; frame: number }>;
  stillsRevision?: string;
  model?: string;
  issues?: string[];
  /** Why the last attempt to draw story images failed; cleared once every image exists. */
  imageError?: string;
  updatedAt: number;
}

/** Changes when anything in the video changes: script and captions, voice, plan, pictures, look or channel name. */
export function renderRevision(session: ScriptSession) {
  const kit = session.kitVisuals;
  const words = (session.storyboard?.scenes ?? []).map((scene: any) => [scene.narration, scene.caption ?? null]);
  return createHash('sha256').update(JSON.stringify([kit ? kitRevision(kit, session) : null, words, session.brand ?? null])).digest('hex').slice(0, 16);
}

/** Changes when the plan, the images or the voiceover change (so stills from older audio are marked stale). */
export function kitRevision(kit: KitVisuals, session?: ScriptSession) {
  const audio = session?.audioResult?.clips?.map((clip: any) => clip.url ?? clip.filePath) ?? [];
  return createHash('sha256').update(JSON.stringify([kit.spec, kit.assets, audio, session?.theme ?? 'dark'])).digest('hex').slice(0, 16);
}

export function strippedJson(raw: string): unknown {
  // Undo Markdown escaping from chat copy buttons (HTML entities, a backslash at each line end).
  const text = raw.replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec))).replace(/\\\r?\n/g, '\n');
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  return JSON.parse((fenced ? fenced[1] : text).trim());
}

/** Validate a spec against this session's narration. Throws KitCueError with every problem. */
export function resolveForSession(session: ScriptSession, spec: unknown, assets: Record<string, KitAsset> = {}): ResolvedReel {
  const reel = resolveReel(spec, segmentsFromSession(session as any));
  for (const shot of reel.shots) {
    const scene = shot.scene as any;
    if (scene.kind === 'story' && assets[scene.image]?.focus) scene.focus = assets[scene.image].focus;
  }
  return reel;
}

export function missingAssets(kit: KitVisuals) {
  return kit.spec.assets.filter(asset => !kit.assets[asset.id]?.url).map(asset => asset.id);
}

// ------------------------------------------------------------------ story images
const assetDir = (sessionId: string) => path.resolve('media/runs', sessionId, 'kit-assets');
const assetUrl = (sessionId: string, file: string) => `/media/runs/${sessionId}/kit-assets/${file}`;
const localAssetPath = (url: string) => path.resolve(url.replace(/^\/media\/runs\//, 'media/runs/'));

export function sniffImage(bytes: Buffer): 'png' | 'jpg' | 'webp' | undefined {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpg';
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return undefined;
}

/** Story pictures drawn from this one (e.g. picture 2 is drawn from picture 1). */
export function dependentsOf(kit: KitVisuals, assetId: string) {
  return kit.spec.assets.filter(asset => asset.reference === assetId).map(asset => asset.id);
}

export async function saveKitAsset(session: ScriptSession, assetId: string, bytes: Buffer, source: KitAsset['source']) {
  const kit = session.kitVisuals;
  if (!kit?.spec.assets.some(asset => asset.id === assetId)) throw new Error('This image is not part of the current reel plan.');
  const extension = sniffImage(bytes);
  if (!extension || bytes.length < 1024 || bytes.length > 12 * 1024 * 1024) throw new Error('Upload a PNG, JPEG or WebP image up to 12 MB.');
  fs.mkdirSync(assetDir(session.id), { recursive: true });
  const file = `${assetId}-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.${extension}`;
  fs.writeFileSync(path.join(assetDir(session.id), file), bytes);
  // Replacing a reference picture makes every picture drawn from it stale: clear them so they are redrawn cleanly.
  if (kit.assets[assetId]?.url) {
    for (const dependent of dependentsOf(kit, assetId)) {
      if (kit.assets[dependent]) delete kit.assets[dependent].url;
    }
  }
  kit.assets[assetId] = { ...kit.assets[assetId], url: assetUrl(session.id, file), source, updatedAt: Date.now() };
  delete kit.stills;
  kit.updatedAt = Date.now();
}

export type ImageProviderName = 'cloudflare' | 'openai';
export const imageProviderName = (): ImageProviderName =>
  process.env.IMAGE_PROVIDER?.trim().toLowerCase() === 'openai' ? 'openai' : 'cloudflare';

async function generateOpenAIImage(prompt: string, referenceBytes?: Buffer, referenceMime = 'image/png'): Promise<Buffer> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error('Set OPENAI_API_KEY for OpenAI image generation.');
  const model = process.env.OPENAI_IMAGE_MODEL?.trim() || 'gpt-image-2.6-flare';
  const quality = process.env.OPENAI_IMAGE_QUALITY?.trim() || 'medium';
  const size = '1088x1920';

  let response: Response;
  if (referenceBytes) {
    const form = new FormData();
    form.set('model', model);
    form.set('prompt', prompt);
    form.set('size', size);
    form.set('quality', quality);
    const ext = referenceMime === 'image/jpeg' ? 'jpg' : referenceMime === 'image/webp' ? 'webp' : 'png';
    form.set('image', new Blob([new Uint8Array(referenceBytes)], { type: referenceMime }), `reference.${ext}`);
    response = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(180_000),
    });
  } else {
    response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, size, quality }),
      signal: AbortSignal.timeout(180_000),
    });
  }

  const json = await response.json().catch(() => undefined) as any;
  if (!response.ok) {
    const code = json?.error?.type || json?.error?.code || '';
    const msg = typeof json?.error?.message === 'string' && json.error.message.trim()
      ? json.error.message.trim().slice(0, 220)
      : `OpenAI image generation failed (HTTP ${response.status}).`;
    if (code === 'image_generation_user_error') {
      throw Object.assign(new Error(`OpenAI rejected the image prompt (do not retry unchanged): ${msg}`), { permanent: true });
    }
    throw new Error(msg);
  }
  const b64 = json?.data?.[0]?.b64_json;
  if (typeof b64 !== 'string' || !b64) throw new Error('OpenAI image API returned no image data.');
  return Buffer.from(b64, 'base64');
}

export async function generateKitAsset(session: ScriptSession, assetId: string, options: { provider?: ImageProviderName } = {}) {
  const asset = session.kitVisuals?.spec.assets.find(item => item.id === assetId);
  if (!asset?.prompt) throw new Error('This image has no prompt in the reel plan.');
  const providerChoice = options.provider ?? imageProviderName();
  const kit = session.kitVisuals!;
  const sheet = asset.reference ? kit.assets[asset.reference] : undefined;
  if (asset.reference && !sheet?.url) throw new Error(`Make "${asset.reference}" first; this image is drawn from it.`);
  const variant = Boolean(asset.reference && kit.spec.assets.find(item => item.id === asset.reference)?.role !== 'character');
  // Without a named sheet, fall back to any image already made (older plans).
  const reference = sheet ?? Object.values(kit.assets).find(item => item.url && item !== kit.assets[assetId]);
  const twoPictureMode = process.env.STORY_PICTURES?.trim().toLowerCase() === 'two';

  if (providerChoice === 'openai') {
    const fullPrompt = storyImagePrompt(asset.prompt, session.theme, {
      role: asset.role,
      reference: Boolean(reference?.url),
      variant,
      newPlace: asset.place === 'new',
      twoPictureMode,
    });
    let refBytes: Buffer | undefined;
    let refMime = 'image/png';
    if (reference?.url) {
      refBytes = fs.readFileSync(localAssetPath(reference.url));
      const kind = sniffImage(refBytes);
      refMime = kind === 'jpg' ? 'image/jpeg' : kind === 'webp' ? 'image/webp' : 'image/png';
    }
    const bytes = await generateOpenAIImage(fullPrompt, refBytes, refMime);
    await saveKitAsset(session, assetId, bytes, 'openai');
    return;
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !token) throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, or upload the image manually.');
  // Klein takes a reference image, so every pose matches its character sheet (checked when the motion comic was built).
  const model = process.env.REEL_KIT_IMAGE_MODEL?.trim() || '@cf/black-forest-labs/flux-2-klein-9b';
  const form = new FormData();
  form.set('prompt', storyImagePrompt(asset.prompt, session.theme, {
    role: asset.role,
    reference: Boolean(reference?.url && /klein/.test(model)),
    variant,
    newPlace: asset.place === 'new',
    twoPictureMode,
  }));
  form.set('width', '1088');
  form.set('height', '1920');
  if (reference?.url && /klein/.test(model)) {
    form.set('input_image_0', new Blob([new Uint8Array(fs.readFileSync(localAssetPath(reference.url)))]), 'reference.jpg');
  }
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(180_000),
  });
  let bytes: Buffer;
  if (response.headers.get('content-type')?.startsWith('image/')) bytes = Buffer.from(await response.arrayBuffer());
  else {
    const json = await response.json().catch(() => undefined) as any;
    if (!response.ok || typeof json?.result?.image !== 'string') {
      const quota = JSON.stringify(json?.errors ?? '').includes('4006');
      throw new Error(quota ? 'Cloudflare daily free image quota is used up. Upload the image manually or enable Workers Paid.'
        : `Cloudflare image generation failed (HTTP ${response.status}).`);
    }
    bytes = Buffer.from(json.result.image, 'base64');
  }
  await saveKitAsset(session, assetId, bytes, 'cloudflare');
}

// ------------------------------------------------------------------ rendering
/**
 * Only the static files the kit needs. Copying all of remotion/public (every old preview and audio run) made each
 * bundle ~300 MB; per-reel audio and images are staged into the bundle separately.
 */
export function kitPublicDir() {
  const target = path.resolve('media/kit-public');
  for (const folder of ['fonts', 'sfx', 'music']) {
    const from = path.resolve('remotion/public', folder);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(target, folder), { recursive: true, force: false, errorOnExist: false });
  }
  return target;
}

let bundlePromise: Promise<string> | undefined;
export function kitBundle() {
  // One fixed output folder, overwritten on each bundle, so server restarts do not pile up copies in the temp directory.
  bundlePromise ??= bundle({
    entryPoint: path.resolve('remotion/kit-entry.tsx'),
    publicDir: kitPublicDir(),
    outDir: path.resolve('media/kit-bundle'),
    webpackOverride: config => ({ ...config, resolve: { ...config.resolve, extensionAlias: { '.js': ['.ts', '.tsx', '.js'] } } }),
  }).catch(error => { bundlePromise = undefined; throw error; });
  return bundlePromise;
}

async function prepareRender(session: ScriptSession) {
  const kit = session.kitVisuals;
  if (!kit) throw new Error('Create the visual plan first.');
  const missing = missingAssets(kit);
  if (missing.length) throw new Error(`Add the story image(s) first: ${missing.join(', ')}.`);
  const reel = resolveForSession(session, kit.spec, kit.assets);
  const serveUrl = await kitBundle();
  stageRunAudio(serveUrl, session.timeline);
  const images: Record<string, string> = {};
  const target = path.join(serveUrl, 'public', 'kit', session.id);
  fs.mkdirSync(target, { recursive: true });
  for (const asset of kit.spec.assets) {
    const url = kit.assets[asset.id].url!;
    const file = path.basename(url);
    fs.copyFileSync(localAssetPath(url), path.join(target, file));
    images[asset.id] = `kit/${session.id}/${file}`;
  }
  const segments = segmentsFromSession(session as any);
  const narration = session.timeline.segments.map((segment: any, index: number) => ({
    src: segment.audioSrc, text: segments[index].words.join(' '), wordFrames: segments[index].wordFrames,
    start: segment.startFrame, duration: segment.durationInFrames,
  }));
  const logos = stageLogos(kit.spec, path.join(serveUrl, 'public'));
  return { serveUrl, inputProps: { reel, images, narration, logos, theme: session.theme }, reel };
}

/** Frames worth inspecting: the end state of each shot (and the middle of long shots). */
export function stillFrames(reel: ResolvedReel) {
  return reel.shots.flatMap((shot, index) => {
    // A story shot that opens into a tech shot ends with the iris transition: inspect it just before that.
    const next = reel.shots[index + 1];
    const end = shot.scene.kind === 'story' && next && next.scene.kind !== 'story' && next.scene.kind !== 'cta' ? shot.duration - 30 : shot.duration;
    shot = { ...shot, duration: Math.max(2, end) };
    const times: number[] = [];
    JSON.stringify(shot.scene, (key, value) => { if (typeof value === 'number' && ['at', 'until', 'doneAt', 'endAt', 'lockAt', 'strikeAt'].includes(key)) times.push(value); return value; });
    const inside = times.filter(t => t >= 0 && t < shot.duration);
    const last = Math.min(shot.duration - 2, Math.max(Math.floor(shot.duration * 0.55), (inside.length ? Math.max(...inside) : 0) + 24));
    const frames = shot.duration > 330 ? [Math.floor(shot.duration * 0.45), last] : [last];
    return frames.map((frame, k) => ({ shot: index, frame: shot.from + frame, label: `${index + 1}${frames.length > 1 ? String.fromCharCode(97 + k) : ''} · ${shot.scene.kind}`, kind: shot.scene.kind }));
  });
}

export async function renderKitStills(session: ScriptSession) {
  const { serveUrl, inputProps, reel } = await prepareRender(session);
  const run = randomUUID();
  const dir = path.resolve('remotion/public/previews', session.id, run);
  fs.mkdirSync(dir, { recursive: true });
  const { gl, browserExecutable } = getRenderingConfig();
  const browser = await openBrowser('chrome', { browserExecutable, chromiumOptions: { gl, enableMultiProcessOnLinux: true, disableWebSecurity: true } });
  try {
    const composition = await selectComposition({ serveUrl, id: 'KitReel', inputProps, puppeteerInstance: browser, timeoutInMilliseconds: 120_000 });
    const stills = [];
    for (const target of stillFrames(reel)) {
      const file = `kit-${String(target.frame).padStart(5, '0')}.jpg`;
      await renderStill({ composition, serveUrl, inputProps, frame: target.frame, output: path.join(dir, file), imageFormat: 'jpeg', jpegQuality: 88,
        puppeteerInstance: browser, isProduction: false, timeoutInMilliseconds: 120_000,
        licenseKey: process.env.REMOTION_PRIVATE_LICENSE_KEY?.trim() || undefined });
      stills.push({ ...target, url: `/previews/${session.id}/${run}/${file}` });
    }
    return stills;
  } finally {
    await browser.close({ silent: true });
  }
}

export async function renderKitReel(session: ScriptSession, outputFilePath: string, watermark: boolean, onProgress: (percent: number) => void): Promise<RenderResult> {
  const started = Date.now();
  const { serveUrl, inputProps: baseProps, reel } = await prepareRender(session);
  const inputProps = { ...baseProps, watermark };
  const { concurrency, gl, browserExecutable } = getRenderingConfig();
  fs.mkdirSync(path.dirname(outputFilePath), { recursive: true });
  const chromiumOptions = { gl, enableMultiProcessOnLinux: true, disableWebSecurity: true };
  const composition = await selectComposition({ serveUrl, id: 'KitReel', inputProps, browserExecutable, chromiumOptions, timeoutInMilliseconds: 300_000 });
  await renderMedia({
    composition, serveUrl, inputProps, codec: 'h264', x264Preset: 'veryfast', crf: 20, pixelFormat: 'yuv420p', outputLocation: outputFilePath,
    concurrency, disallowParallelEncoding: true, enforceAudioTrack: true, timeoutInMilliseconds: 1_200_000, browserExecutable, chromiumOptions,
    licenseKey: process.env.REMOTION_PRIVATE_LICENSE_KEY?.trim() || undefined,
    isProduction: process.env.REMOTION_PRODUCTION_RENDER === 'false' ? false : undefined,
    onProgress: ({ progress }) => onProgress(Math.floor(progress * 100)),
  });
  const output = inspectReelOutput(outputFilePath);
  if (Math.abs(output.durationSec - reel.total / 30) > 2 / 30) throw new Error('Rendered video duration does not match the narration timeline.');
  return { ...output, totalFrames: reel.total, renderTimeMs: Date.now() - started };
}
