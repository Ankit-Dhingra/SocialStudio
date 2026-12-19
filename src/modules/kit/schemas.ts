import { z } from 'zod';
import { zodToOpenAIStrict, type JsonSchemaSpec } from '../ai-script/schemas.js';
import { sceneSpec } from './reel-spec.js';

export const sceneKindNames = [
  'story', 'phone', 'cards', 'flow', 'record', 'window',
  'cta', 'chart', 'compare', 'stat', 'timeline', 'diagram', 'list', 'calc',
] as const;

const outlineZod = z.strictObject({
  header: z.strictObject({
    series: z.string(),
    topic: z.string(),
    brand: z.string(),
  }),
  assets: z.array(z.strictObject({
    id: z.string(),
    prompt: z.string(),
    role: z.enum(['character', 'scene']).optional(),
    reference: z.string().optional(),
    place: z.literal('new').optional(),
  })),
  chapters: z.strictObject({
    labels: z.array(z.string()),
  }).optional(),
  beats: z.array(z.strictObject({
    scenes: z.tuple([z.number().int(), z.number().int()]),
    kind: z.enum(sceneKindNames),
    intent: z.string(),
  })),
});

export const outlineSchema: JsonSchemaSpec = zodToOpenAIStrict('reel_outline', outlineZod);

const sceneByKind = new Map<string, z.ZodType>();
for (const option of sceneSpec.options as readonly z.ZodObject<any>[]) {
  const kindShape = option.shape?.kind;
  const kindValue = kindShape?.value ?? kindShape?.def?.values?.[0];
  if (typeof kindValue === 'string') {
    sceneByKind.set(kindValue, option);
  }
}

const beatSchemaCache = new Map<string, JsonSchemaSpec>();

/** Strict OpenAI JSON schema for a single beat call, constrained to the requested scene kind. */
export function beatSchemaFor(kind: string): JsonSchemaSpec {
  const cached = beatSchemaCache.get(kind);
  if (cached) return cached;

  const targetScene = sceneByKind.get(kind) ?? sceneSpec;
  const safeName = kind.replace(/[^a-z0-9_]/gi, '_');
  const beatZod = z.strictObject({
    scenes: z.tuple([z.number().int(), z.number().int()]),
    shots: z.array(z.strictObject({
      at: z.string().optional(),
      scene: targetScene,
    })),
  });
  const spec = zodToOpenAIStrict(`reel_beat_${safeName}`, beatZod);
  beatSchemaCache.set(kind, spec);
  return spec;
}
