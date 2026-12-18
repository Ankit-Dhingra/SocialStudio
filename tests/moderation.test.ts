// Tests for topic moderation: clear cases refused without a call, the model's verdict read safely, and outages allowed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkOmniModeration, moderate, readVerdict, refusalMessage } from '../src/modules/safety/moderation.js';

test('a refused verdict keeps its reason; anything unreadable is allowed', () => {
  assert.deepEqual(readVerdict('{"allowed": true}'), { allowed: true });
  const refused = readVerdict('{"allowed": false, "category": "hate", "reason": "This topic demeans a community."}');
  assert.equal(refused.allowed, false);
  assert.equal(refused.category, 'hate');
  assert.match(refusalMessage(refused), /no credit was used/);
  assert.deepEqual(readVerdict('not json'), { allowed: true });
  assert.equal(readVerdict('```json\n{"allowed": false}\n```').allowed, false);
});

test('clear cases are refused without asking the model', async () => {
  let asked = 0;
  const check = async () => { asked++; return '{"allowed": true}'; };
  assert.equal((await moderate('how to hack someone instagram password', check)).allowed, false);
  assert.equal(asked, 0);
});

test('normal topics are allowed, the answer is cached, and a failed check allows the topic', async () => {
  let asked = 0;
  const check = async () => { asked++; return '{"allowed": true}'; };
  assert.equal((await moderate('How UPI works when the bank server is down', check)).allowed, true);
  assert.equal((await moderate('How UPI works when the bank server is down', check)).allowed, true);
  assert.equal(asked, 1, 'the second check uses the cache');
  const down = async () => { throw new Error('Groq API error [503]'); };
  assert.equal((await moderate('Why onions make you cry', down)).allowed, true);
});

test('omni-moderation-latest fallback catches clear severe categories without false-flagging plain violence', async () => {
  const realFetch = globalThis.fetch;
  const seen: any[] = [];
  try {
    let flag: Record<string, boolean> = { sexual: true };
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      seen.push(JSON.parse(String(init?.body ?? '{}')));
      return new Response(JSON.stringify({ results: [{ categories: flag }] }), { status: 200 });
    }) as typeof fetch;

    const refused = readVerdict(await checkOmniModeration('bad text', 'sk-test'));
    assert.equal(refused.allowed, false);
    assert.equal(refused.category, 'adult');
    assert.equal(seen[0].model, 'omni-moderation-latest');

    flag = { violence: true };
    const neutralHistory = readVerdict(await checkOmniModeration('History of the Kargil war', 'sk-test'));
    assert.equal(neutralHistory.allowed, true, 'plain violence flag must not block neutral history');
  } finally {
    globalThis.fetch = realFetch;
  }
});
