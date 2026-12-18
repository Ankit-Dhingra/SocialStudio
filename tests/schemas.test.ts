// Verifies every OpenAI Structured Output schema obeys strict-mode rules and matches saved real examples.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { captionSchema, moderationSchema, nineKeyScriptSchema, scriptSchemaFor, stripNulls, techScriptSchema, type JsonSchemaSpec } from '../src/modules/ai-script/schemas.js';
import { beatSchemaFor, outlineSchema, sceneKindNames } from '../src/modules/kit/schemas.js';
import { reelBeat } from '../src/modules/kit/reel-spec.js';

const forbidden = new Set([
  '$schema', 'oneOf', 'const', 'prefixItems',
  'minLength', 'maxLength', 'pattern', 'format',
  'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
  'minItems', 'maxItems', 'uniqueItems', 'default', 'additionalItems',
]);

function checkStrictNode(node: any, where: string, depth = 0): number {
  if (Array.isArray(node)) {
    return node.reduce((max, item, i) => Math.max(max, checkStrictNode(item, `${where}[${i}]`, depth)), depth);
  }
  if (!node || typeof node !== 'object') return depth;
  let maxDepth = depth;
  for (const key of Object.keys(node)) {
    assert.ok(!forbidden.has(key), `${where}: forbidden OpenAI strict keyword "${key}"`);
  }
  if (node.type === 'object' && node.properties) {
    assert.equal(node.additionalProperties, false, `${where}: object must have additionalProperties: false`);
    const propKeys = Object.keys(node.properties);
    assert.deepEqual([...(node.required ?? [])].sort(), [...propKeys].sort(), `${where}: every property must be required`);
    for (const [key, child] of Object.entries(node.properties)) {
      maxDepth = Math.max(maxDepth, checkStrictNode(child, `${where}.${key}`, depth + 1));
    }
  }
  if (node.items) maxDepth = Math.max(maxDepth, checkStrictNode(node.items, `${where}[]`, depth));
  if (Array.isArray(node.anyOf)) {
    for (let i = 0; i < node.anyOf.length; i++) {
      maxDepth = Math.max(maxDepth, checkStrictNode(node.anyOf[i], `${where}|${i}`, depth));
    }
  }
  return maxDepth;
}

function matchesSchema(value: any, schema: any): string | null {
  if (Array.isArray(schema.anyOf)) {
    const ok = schema.anyOf.some((branch: any) => matchesSchema(value, branch) === null);
    return ok ? null : `value did not match anyOf branch: ${JSON.stringify(value).slice(0, 80)}`;
  }
  if (Array.isArray(schema.type)) {
    const matched = schema.type.some((t: string) => matchesSchema(value, { ...schema, type: t }) === null);
    return matched ? null : `expected one of ${schema.type.join('|')}, got ${typeof value}`;
  }
  if (schema.enum) {
    return schema.enum.includes(value) ? null : `expected enum ${JSON.stringify(schema.enum)}, got ${JSON.stringify(value)}`;
  }
  if (schema.type === 'null') return value === null ? null : `expected null, got ${typeof value}`;
  if (schema.type === 'boolean') return typeof value === 'boolean' ? null : `expected boolean, got ${typeof value}`;
  if (schema.type === 'string') return typeof value === 'string' ? null : `expected string, got ${typeof value}`;
  if (schema.type === 'integer') return Number.isInteger(value) ? null : `expected integer, got ${value}`;
  if (schema.type === 'number') return typeof value === 'number' && Number.isFinite(value) ? null : `expected number, got ${value}`;
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return `expected array, got ${typeof value}`;
    for (let i = 0; i < value.length; i++) {
      const err = matchesSchema(value[i], schema.items);
      if (err) return `[${i}]: ${err}`;
    }
    return null;
  }
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `expected object, got ${typeof value}`;
    for (const key of Object.keys(value)) {
      if (!(key in schema.properties)) return `unexpected property "${key}"`;
    }
    for (const [key, propSchema] of Object.entries(schema.properties)) {
      const v = key in value ? value[key] : null;
      const err = matchesSchema(v, propSchema);
      if (err) return `.${key}: ${err}`;
    }
    return null;
  }
  return null;
}

test('every OpenAI strict schema obeys strict-mode rules and stays within nesting depth 10', () => {
  const specs: JsonSchemaSpec[] = [
    techScriptSchema,
    nineKeyScriptSchema,
    captionSchema,
    moderationSchema,
    outlineSchema,
    ...sceneKindNames.map(kind => beatSchemaFor(kind)),
  ];
  for (const spec of specs) {
    assert.equal(spec.strict, true, spec.name);
    const depth = checkStrictNode(spec.schema, spec.name);
    assert.ok(depth <= 10, `${spec.name}: nesting depth ${depth} exceeds OpenAI strict limit of 10`);
  }
});

test('scriptSchemaFor matches the exact 8-key tech Hinglish vs 9-key contracts', () => {
  assert.equal(scriptSchemaFor('tech', 'hinglish').name, 'reel_script_v4_tech');
  assert.deepEqual(Object.keys(scriptSchemaFor('tech', 'hinglish').schema.properties), [
    'title', 'hook', 'problem', 'solution', 'tech_explained', 'conclusion', 'cta', 'caption',
  ]);
  for (const [genre, lang] of [['tech', 'english'], ['finance', 'hinglish'], ['science', 'hinglish'], ['facts', 'english'], ['history', 'hinglish']] as const) {
    const spec = scriptSchemaFor(genre, lang);
    assert.equal(spec.name, 'reel_script_v4', `${genre}/${lang}`);
    assert.ok('roman' in spec.schema.properties, `${genre}/${lang} must include roman`);
    assert.deepEqual(Object.keys(spec.schema.properties.roman.properties), [
      'hook', 'problem', 'solution', 'tech_explained', 'conclusion', 'cta',
    ]);
  }
});

test('stripNulls removes null optional keys while keeping false, 0, empty strings and array items', () => {
  const cleaned = stripNulls({
    allowed: false,
    count: 0,
    empty: '',
    category: null,
    nested: { a: 1, b: null },
    items: [{ label: 'x', note: null }, { label: 'y', solid: false }],
  });
  assert.deepEqual(cleaned, {
    allowed: false,
    count: 0,
    empty: '',
    nested: { a: 1 },
    items: [{ label: 'x' }, { label: 'y', solid: false }],
  });
});

test('saved whatsapp-offline example reel matches outline and per-kind beat strict schemas', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../src/modules/kit/examples/whatsapp-offline.reel.json', import.meta.url), 'utf8'));
  const outlineSample = {
    header: raw.header,
    assets: raw.assets.map(({ file: _file, ...asset }: any) => asset),
    ...(raw.chapters ? { chapters: { labels: raw.chapters.labels } } : {}),
    beats: raw.beats.map((beat: any) => ({
      scenes: beat.scenes,
      kind: beat.shots[0].scene.kind,
      intent: 'Example beat intent.',
    })),
  };
  assert.equal(matchesSchema(outlineSample, outlineSchema.schema), null, 'outline example must match outlineSchema');

  for (let i = 0; i < raw.beats.length; i++) {
    const beat = raw.beats[i];
    const kind = beat.shots[0].scene.kind;
    // Skip beats that intentionally mix multiple scene kinds in one beat only if needed; assert single-kind match.
    const sameKind = beat.shots.every((shot: any) => shot.scene.kind === kind);
    if (sameKind) {
      assert.equal(matchesSchema(beat, beatSchemaFor(kind).schema), null, `beat ${i} (${kind}) must match beatSchemaFor`);
    }
    assert.equal(reelBeat.safeParse(stripNulls(beat)).success, true, `beat ${i} must still pass Zod reelBeat`);
  }
});

test('beatSystem puts shared rules before the per-kind guide for OpenAI prefix caching', async () => {
  const { beatSystem } = await import('../src/modules/kit/director.js');
  const story = beatSystem('story', 'tech');
  const flow = beatSystem('flow', 'tech');
  let common = 0;
  while (common < story.length && common < flow.length && story[common] === flow[common]) common++;
  const sharedPrefix = story.slice(0, common);
  assert.ok(sharedPrefix.includes('LENGTH LIMITS'), 'length-limit note must stay in the shared cached prefix');
  assert.ok(story.indexOf('### kind "story"') > story.indexOf('LENGTH LIMITS'), 'kind guide must come after the shared rules');
  assert.ok(flow.indexOf('### kind "flow"') > flow.indexOf('LENGTH LIMITS'), 'kind guide must come after the shared rules');
});
