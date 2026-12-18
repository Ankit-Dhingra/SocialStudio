import { z } from 'zod';
import { genreOf } from '../kit/genres.js';

export type JsonSchemaSpec = { name: string; schema: Record<string, any>; strict?: boolean };

const unsupportedKeywords = new Set([
  '$schema', 'minLength', 'maxLength', 'pattern', 'format',
  'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
  'minItems', 'maxItems', 'uniqueItems', 'default', 'additionalItems',
]);

function makeNullable(schema: Record<string, any>): Record<string, any> {
  if (Array.isArray(schema.anyOf)) {
    const alreadyNullable = schema.anyOf.some((branch: any) => branch?.type === 'null');
    return alreadyNullable ? schema : { anyOf: [...schema.anyOf, { type: 'null' }] };
  }
  if (schema.type === 'null') return schema;
  if (typeof schema.type === 'string' && !schema.enum && schema.type !== 'object' && schema.type !== 'array') {
    return { ...schema, type: [schema.type, 'null'] };
  }
  return { anyOf: [schema, { type: 'null' }] };
}

/** Converts a JSON Schema object (e.g. from Zod v4 `z.toJSONSchema`) to OpenAI Structured Outputs strict format. */
export function normalizeForOpenAIStrict(node: any): any {
  if (Array.isArray(node)) return node.map(normalizeForOpenAIStrict);
  if (!node || typeof node !== 'object') return node;

  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(node)) {
    if (unsupportedKeywords.has(key)) continue;
    if (key === 'const') {
      out.enum = [value];
      continue;
    }
    if (key === 'oneOf') {
      out.anyOf = normalizeForOpenAIStrict(value);
      continue;
    }
    if (key === 'prefixItems' && Array.isArray(value)) {
      const first = normalizeForOpenAIStrict(value[0]);
      out.items = first && typeof first === 'object' ? first : { type: 'integer' };
      continue;
    }
    if (key === 'items' && value === false) {
      continue;
    }
    out[key] = normalizeForOpenAIStrict(value);
  }

  // OpenAI strict mode requires every object property to be listed in `required` with `additionalProperties: false`.
  // Optional fields become nullable; `stripNulls()` removes those nulls before existing Zod validators run.
  if (out.type === 'object' && out.properties && typeof out.properties === 'object') {
    const originallyRequired = new Set<string>(Array.isArray(node.required) ? node.required : []);
    const props: Record<string, any> = {};
    for (const [propKey, propSchema] of Object.entries(out.properties)) {
      props[propKey] = originallyRequired.has(propKey)
        ? propSchema
        : makeNullable(propSchema as Record<string, any>);
    }
    out.properties = props;
    out.required = Object.keys(props);
    out.additionalProperties = false;
  }

  return out;
}

/** Converts any Zod v4 schema into an OpenAI strict Structured Output spec. */
export function zodToOpenAIStrict(name: string, schema: z.ZodType): JsonSchemaSpec {
  const raw = z.toJSONSchema(schema, { unrepresentable: 'any' });
  return {
    name,
    strict: true,
    schema: normalizeForOpenAIStrict(raw),
  };
}

/** Removes object keys whose value is `null` so optional fields from OpenAI strict mode match Zod `.optional()`. */
export function stripNulls<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripNulls) as T;
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === null) continue;
    out[key] = stripNulls(item);
  }
  return out as T;
}

// ------------------------------------------------------------------ script & caption schemas

const techScriptZod = z.strictObject({
  title: z.string(),
  hook: z.string(),
  problem: z.string(),
  solution: z.string(),
  tech_explained: z.string(),
  conclusion: z.string(),
  cta: z.string(),
  caption: z.string(),
});

const romanFieldsZod = z.strictObject({
  hook: z.string(),
  problem: z.string(),
  solution: z.string(),
  tech_explained: z.string(),
  conclusion: z.string(),
  cta: z.string(),
});

const nineKeyScriptZod = z.strictObject({
  title: z.string(),
  hook: z.string(),
  problem: z.string(),
  solution: z.string(),
  tech_explained: z.string(),
  conclusion: z.string(),
  cta: z.string(),
  roman: romanFieldsZod,
  caption: z.string(),
});

export const techScriptSchema: JsonSchemaSpec = zodToOpenAIStrict('reel_script_v4_tech', techScriptZod);
export const nineKeyScriptSchema: JsonSchemaSpec = zodToOpenAIStrict('reel_script_v4', nineKeyScriptZod);

/** Matches the exact prompt contract: tech + Hinglish uses 8 keys; all other genres and English use 9 keys (with `roman`). */
export function scriptSchemaFor(genre?: string | null, language?: string | null): JsonSchemaSpec {
  const isTech = genreOf(genre ?? undefined).id === 'tech';
  return isTech && language !== 'english' ? techScriptSchema : nineKeyScriptSchema;
}

export const captionSchema: JsonSchemaSpec = zodToOpenAIStrict(
  'instagram_caption',
  z.strictObject({ caption: z.string() }),
);

// ------------------------------------------------------------------ moderation schema

export const moderationCategories = [
  'adult', 'hate', 'violence', 'self-harm', 'illegal', 'harassment', 'harmful-advice', 'election', 'other',
] as const;

export const moderationSchema: JsonSchemaSpec = zodToOpenAIStrict(
  'moderation_verdict',
  z.strictObject({
    allowed: z.boolean(),
    category: z.enum(moderationCategories).optional(),
    reason: z.string().optional(),
  }),
);
