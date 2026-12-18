import assert from 'node:assert/strict';
import test from 'node:test';
import { OpenAIProvider, OpenAIRateLimitError, OpenAIRequestError, extractResponseText } from '../src/modules/ai-script/openai-provider.js';

const withMockFetch = async (fn: (calls: Array<{ url: string; body: any }>) => Promise<void>, responder: (callIndex: number, url: string, body: any) => Response) => {
  const realFetch = globalThis.fetch;
  const calls: Array<{ url: string; body: any }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const index = calls.length;
    calls.push({ url, body });
    return responder(index, url, body);
  }) as typeof fetch;
  try {
    await fn(calls);
  } finally {
    globalThis.fetch = realFetch;
  }
};

test('OpenAIProvider sends Responses API JSON request with strict schema and reasoning effort', async () => {
  await withMockFetch(
    async calls => {
      const provider = new OpenAIProvider('sk-test-key', 'gpt-6-luna');
      let seenUsage: unknown;
      const out = await provider.generateJSON('hello', 'system rule', {
        maxOutputTokens: 250,
        reasoningEffort: 'low',
        responseJsonSchema: { name: 'verdict', schema: { type: 'object', properties: { allowed: { type: 'boolean' } }, required: ['allowed'], additionalProperties: false } },
        onUsage: usage => { seenUsage = usage; },
      });
      assert.equal(out, '{"allowed":true}');
      assert.deepEqual(seenUsage, { input_tokens: 10, output_tokens: 5 });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, 'https://api.openai.com/v1/responses');
      assert.equal(calls[0].body.model, 'gpt-6-luna');
      assert.equal(calls[0].body.instructions, 'system rule');
      assert.equal(calls[0].body.max_output_tokens, 250);
      assert.deepEqual(calls[0].body.reasoning, { effort: 'low' });
      assert.equal(calls[0].body.text.format.type, 'json_schema');
      assert.equal(calls[0].body.text.format.strict, true);
    },
    () => new Response(JSON.stringify({
      output_text: '{"allowed":true}',
      usage: { input_tokens: 10, output_tokens: 5 },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
  );
});

test('OpenAIProvider retries on 429 and returns success on next attempt', async () => {
  await withMockFetch(
    async calls => {
      const waits: number[] = [];
      const provider = new OpenAIProvider('sk-test-key', 'gpt-6.1-terra');
      const out = await provider.generateText('write script', 'system', { retries: 2, onWait: ms => waits.push(ms) });
      assert.equal(out, 'Script ready');
      assert.equal(calls.length, 2);
      assert.equal(waits.length, 1);
    },
    index => index === 0
      ? new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429, headers: { 'retry-after': '0' } })
      : new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'Script ready' }] }] }), { status: 200 }),
  );
});

test('OpenAIProvider surfaces refusal and exhausts rate limit cleanly', async () => {
  assert.throws(
    () => extractResponseText({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'Not allowed' }] }] }),
    (err: unknown) => err instanceof OpenAIRequestError && err.status === 422 && /refused/i.test(err.message),
  );

  await withMockFetch(
    async calls => {
      const provider = new OpenAIProvider('sk-test-key', 'gpt-6.1-terra');
      await assert.rejects(
        () => provider.generateText('prompt', undefined, { retries: 0 }),
        (err: unknown) => err instanceof OpenAIRateLimitError,
      );
      assert.equal(calls.length, 1);
    },
    () => new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), { status: 429 }),
  );
});

test('a cut-off answer is an error even when part of the text came back', () => {
  assert.throws(
    () => extractResponseText({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output_text: '{"allowed": fal' }),
    (err: unknown) => err instanceof OpenAIRequestError && err.status === 422 && !err.retryable && /max_output_tokens/.test(err.message),
  );
});

test('no credit left (insufficient_quota) fails at once without waiting or retrying', async () => {
  await withMockFetch(
    async calls => {
      const waits: number[] = [];
      const provider = new OpenAIProvider('sk-test-key', 'gpt-6.1-terra');
      await assert.rejects(
        () => provider.generateText('prompt', undefined, { retries: 3, onWait: ms => waits.push(ms) }),
        (err: unknown) => err instanceof OpenAIRequestError && err.status === 429 && !err.retryable,
      );
      assert.equal(calls.length, 1);
      assert.equal(waits.length, 0);
    },
    () => new Response(JSON.stringify({ error: { message: 'You exceeded your current quota', type: 'insufficient_quota', code: 'insufficient_quota' } }), { status: 429 }),
  );
});

test('moderation asks OpenAI with no thinking effort and room for a full answer', async () => {
  const saved = { openai: process.env.OPENAI_API_KEY, groqs: process.env.GROQ_API_KEYS, groq: process.env.GROQ_API_KEY, mod: process.env.MODERATION };
  process.env.OPENAI_API_KEY = 'sk-test-key';
  delete process.env.GROQ_API_KEYS; delete process.env.GROQ_API_KEY; delete process.env.MODERATION;
  try {
    const { moderate } = await import('../src/modules/safety/moderation.js');
    await withMockFetch(
      async calls => {
        const result = await moderate('a unique test topic about toll plaza queues 7c1f');
        assert.equal(result.allowed, false);
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].body.reasoning, { effort: 'none' });
        assert.ok(calls[0].body.max_output_tokens >= 200);
        assert.equal(calls[0].body.text.format.type, 'json_schema');
        assert.equal(calls[0].body.text.format.strict, true);
      },
      () => new Response(JSON.stringify({ status: 'completed', output_text: '{"allowed": false, "category": "other", "reason": "Test refusal."}' }), { status: 200 }),
    );
  } finally {
    for (const [name, value] of [['OPENAI_API_KEY', saved.openai], ['GROQ_API_KEYS', saved.groqs], ['GROQ_API_KEY', saved.groq], ['MODERATION', saved.mod]] as const) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('runAutomaticDirector falls back immediately on outline provider error without leaking it into the backup prompt', async () => {
  const { runAutomaticDirector } = await import('../src/modules/kit/director.js');
  const session: any = {
    id: 'session_outline_fallback',
    topic: 'FASTag',
    genre: 'tech',
    language: 'hinglish',
    storyboard: {
      title: 'FASTag',
      scenes: [
        { narration: 'Toll plaza par ruko mat', caption: 'Toll plaza par ruko mat' },
        { narration: 'Follow DYC Studio now', caption: 'Follow DYC Studio now' },
      ],
    },
    timeline: {
      segments: [
        { startFrame: 0, durationInFrames: 120, wordFrames: [0, 20, 40, 60, 80] },
        { startFrame: 120, durationInFrames: 120, wordFrames: [0, 30, 60, 90] },
      ],
    },
  };
  let primaryCalls = 0;
  const backupPrompts: string[] = [];
  const result = await runAutomaticDirector(session, () => {}, {
    clients: {
      ai: {
        name: 'openai:gpt-6.1-terra',
        json: async () => {
          primaryCalls++;
          throw new OpenAIRequestError(429, 'OpenAI has no credit left [insufficient_quota]', false);
        },
      },
      backup: {
        name: 'groq:openai/gpt-oss-120b',
        json: async prompt => {
          backupPrompts.push(prompt);
          if (backupPrompts.length === 1) {
            return JSON.stringify({
              header: { series: 'Tech', topic: 'FASTag' },
              assets: [{ id: 'hook', prompt: 'An Indian car driving through a bright toll plaza gate at dusk.' }],
              beats: [
                { scenes: [0, 0], kind: 'story', intent: 'Hook at the toll plaza.' },
                { scenes: [1, 1], kind: 'cta', intent: 'Closing follow line.' },
              ],
            });
          }
          if (prompt.includes('THIS BEAT (#0)')) {
            return JSON.stringify({ shots: [{ scene: { kind: 'story', image: 'hook', focus: { x: 0.5, y: 0.45 }, grade: 'night' } }] });
          }
          return JSON.stringify({ shots: [{ scene: { kind: 'cta', kicker: 'TECH', line: 'Roz ek reel', followAt: '1@0' } }] });
        },
      },
    },
  });
  assert.equal(primaryCalls, 1, 'provider error switches to backup right away without retrying primary');
  assert.equal(result.model, 'groq:openai/gpt-oss-120b', 'reports backup model when outline fell back');
  assert.equal(result.spec.beats.length, 2);
  assert.ok(!backupPrompts[0].includes('insufficient_quota'), 'backup prompt must not contain primary provider error text');
});

test('a 422 cut-off answer on one beat retries OpenAI and does NOT switch later beats to Groq', async () => {
  const { runAutomaticDirector } = await import('../src/modules/kit/director.js');
  const session: any = {
    id: 'session_422_retry',
    topic: 'FASTag',
    genre: 'tech',
    language: 'hinglish',
    storyboard: {
      title: 'FASTag',
      scenes: [
        { narration: 'Toll plaza par ruko mat', caption: 'Toll plaza par ruko mat' },
        { narration: 'Follow DYC Studio now', caption: 'Follow DYC Studio now' },
      ],
    },
    timeline: {
      segments: [
        { startFrame: 0, durationInFrames: 120, wordFrames: [0, 20, 40, 60, 80] },
        { startFrame: 120, durationInFrames: 120, wordFrames: [0, 30, 60, 90] },
      ],
    },
  };
  let beat0Attempts = 0;
  let beat1PrimaryCalls = 0;
  let backupCalls = 0;
  let beat0RetrySawNote = false;
  const result = await runAutomaticDirector(session, () => {}, {
    clients: {
      ai: {
        name: 'openai:gpt-6.1-terra',
        json: async prompt => {
          if (prompt.includes('THIS BEAT (#0)')) {
            beat0Attempts++;
            if (beat0Attempts === 1) {
              throw new OpenAIRequestError(422, 'OpenAI stopped before finishing (max_output_tokens).', false);
            }
            beat0RetrySawNote = /cut off/i.test(prompt);
            return JSON.stringify({ shots: [{ scene: { kind: 'story', image: 'hook', focus: { x: 0.5, y: 0.45 }, grade: 'night' } }] });
          }
          if (prompt.includes('THIS BEAT (#1)')) {
            beat1PrimaryCalls++;
            return JSON.stringify({ shots: [{ scene: { kind: 'cta', kicker: 'TECH', line: 'Roz ek reel', followAt: '1@0' } }] });
          }
          return JSON.stringify({
            header: { series: 'Tech', topic: 'FASTag' },
            assets: [{ id: 'hook', prompt: 'An Indian car driving through a bright toll plaza gate at dusk.' }],
            beats: [
              { scenes: [0, 0], kind: 'story', intent: 'Hook at the toll plaza.' },
              { scenes: [1, 1], kind: 'cta', intent: 'Closing follow line.' },
            ],
          });
        },
      },
      backup: {
        name: 'groq:openai/gpt-oss-120b',
        json: async () => { backupCalls++; throw new Error('backup must not be called on a recoverable 422'); },
      },
    },
  });
  assert.equal(beat0Attempts, 2, 'beat 0 retries on OpenAI after 422');
  assert.equal(beat0RetrySawNote, true, 'retry tells the model the previous answer was cut off');
  assert.equal(beat1PrimaryCalls, 1, 'beat 1 stays on OpenAI');
  assert.equal(backupCalls, 0, 'Groq backup is not used when OpenAI retry succeeds');
  assert.equal(result.model, 'openai:gpt-6.1-terra');
});
