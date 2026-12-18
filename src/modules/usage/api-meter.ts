// API usage meter: records every call to a paid AI service (script writing, voice, spelling, timing, pictures) with the reel
// and user it was for, so admin can show calls and cost. It wraps the global fetch once at start-up and only looks at the
// known AI hosts; everything else passes straight through. Recording never slows or breaks a call.
import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose, { Schema } from 'mongoose';

export type ApiUnits = { inputTokens?: number; cachedInputTokens?: number; outputTokens?: number; characters?: number; seconds?: number; images?: number };
export type ApiCallMatch = { provider: string; kind: 'text' | 'voice' | 'transliterate' | 'transcribe' | 'image'; model: string; units: ApiUnits; readUsage?: 'openai-responses' | 'openai' | 'whisper' | 'image' };

const callSchema = new Schema({
  at: { type: Date, default: Date.now, index: true },
  provider: { type: String, required: true },
  kind: { type: String, required: true },
  model: { type: String, required: true },
  ok: { type: Boolean, required: true },
  status: { type: Number, default: 0 },
  ms: { type: Number, default: 0 },
  units: { inputTokens: Number, cachedInputTokens: Number, outputTokens: Number, characters: Number, seconds: Number, images: Number },
  reelId: { type: String, default: null, index: true },
  userId: { type: String, default: null, index: true },
}, { versionKey: false, collection: 'api_calls' });

export const ApiCall = mongoose.models.ApiCall ?? mongoose.model('ApiCall', callSchema);

/** Which reel and user the current work is for (set by the pipeline routes and the job workers). */
const scope = new AsyncLocalStorage<{ userId: string | null; reelId: string | null }>();
export const withApiUsage = <T>(context: { userId?: string | null; reelId?: string | null }, run: () => T): T =>
  scope.run({ userId: context.userId ?? null, reelId: context.reelId ?? null }, run);
/** Ties later calls in this request to a reel created part-way through it (e.g. a new script). */
export function tagApiUsageReel(reelId: string) {
  const current = scope.getStore();
  if (current) current.reelId = reelId;
}

const textLength = (value: unknown): number => typeof value === 'string' ? [...value].length
  : Array.isArray(value) ? value.reduce((sum: number, item) => sum + textLength(item), 0) : 0;
const jsonBody = (init?: RequestInit): any => {
  if (typeof init?.body !== 'string') return {};
  try { return JSON.parse(init.body); } catch { return {}; }
};

/** Recognises a paid AI call from its address and request; null for anything else. */
export function identifyApiCall(url: string, init?: RequestInit): ApiCallMatch | null {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  const { hostname: host, pathname: path } = parsed;
  if (host === 'api.openai.com' && path.endsWith('/responses')) {
    return { provider: 'openai', kind: 'text', model: String(jsonBody(init).model ?? 'unknown'), units: {}, readUsage: 'openai-responses' };
  }
  if (host === 'api.openai.com' && (path.endsWith('/images/generations') || path.endsWith('/images/edits'))) {
    const model = init?.body instanceof FormData ? String(init.body.get('model') ?? 'gpt-image-2.6-flare') : String(jsonBody(init).model ?? 'gpt-image-2.6-flare');
    return { provider: 'openai', kind: 'image', model, units: {}, readUsage: 'image' };
  }
  if (host === 'api.groq.com' && path.endsWith('/chat/completions')) {
    return { provider: 'groq', kind: 'text', model: String(jsonBody(init).model ?? 'unknown'), units: {}, readUsage: 'openai' };
  }
  if (host === 'api.groq.com' && path.endsWith('/audio/transcriptions')) {
    const model = init?.body instanceof FormData ? String(init.body.get('model') ?? 'whisper') : 'whisper';
    return { provider: 'groq', kind: 'transcribe', model, units: {}, readUsage: 'whisper' };
  }
  if (host === 'api.sarvam.ai' && path === '/text-to-speech') {
    const body = jsonBody(init);
    return { provider: 'sarvam', kind: 'voice', model: String(body.model ?? 'bulbul'), units: { characters: textLength(body.text ?? body.inputs) } };
  }
  if (host === 'api.sarvam.ai' && path === '/transliterate') {
    return { provider: 'sarvam', kind: 'transliterate', model: 'transliterate', units: { characters: textLength(jsonBody(init).input) } };
  }
  if (host === 'api.cloudflare.com' && path.includes('/ai/run/')) {
    return { provider: 'cloudflare', kind: 'image', model: decodeURIComponent(path.split('/ai/run/')[1] ?? 'unknown'), units: {}, readUsage: 'image' };
  }
  return null;
}

/** The billable units from a successful response. */
export function usageFrom(kind: ApiCallMatch['readUsage'], data: any): ApiUnits {
  if (kind === 'openai-responses') {
    const usage = data?.usage ?? {};
    const cached = usage.input_tokens_details?.cached_tokens ?? 0;
    return { inputTokens: usage.input_tokens ?? 0, ...(cached ? { cachedInputTokens: cached } : {}), outputTokens: usage.output_tokens ?? 0 };
  }
  if (kind === 'openai') return { inputTokens: data?.usage?.prompt_tokens ?? 0, outputTokens: data?.usage?.completion_tokens ?? 0 };
  if (kind === 'whisper') return { seconds: Number(data?.duration) || 0 };
  return {};
}

function save(match: ApiCallMatch, ok: boolean, status: number, started: number, units: ApiUnits, context: { userId: string | null; reelId: string | null } | undefined) {
  if (mongoose.connection.readyState !== 1) return;
  ApiCall.collection.insertOne({
    at: new Date(), provider: match.provider, kind: match.kind, model: match.model, ok, status, ms: Date.now() - started,
    units: ok ? units : {}, reelId: context?.reelId ?? null, userId: context?.userId ?? null,
  }).catch(error => console.warn('[API usage] Could not record a call:', (error as Error).message));
}

let installed = false;
/** Starts recording AI calls. Safe to call more than once. */
export function installApiMeter() {
  if (installed) return;
  installed = true;
  const realFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const match = identifyApiCall(url, init);
    if (!match) return realFetch(input, init);
    const started = Date.now();
    const context = scope.getStore() ? { ...scope.getStore()! } : undefined;
    let response: Response;
    try { response = await realFetch(input, init); } catch (error) { save(match, false, 0, started, {}, context); throw error; }
    if (!response.ok) { save(match, false, response.status, started, {}, context); return response; }
    if (match.readUsage === 'image') save(match, true, response.status, started, { images: 1 }, context);
    else if (match.readUsage) {
      const copy = response.clone();
      void copy.json().then(data => save(match, true, response.status, started, usageFrom(match.readUsage, data), context))
        .catch(() => save(match, true, response.status, started, {}, context));
    } else save(match, true, response.status, started, match.units, context);
    return response;
  }) as typeof fetch;
}
