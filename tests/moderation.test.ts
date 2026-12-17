// Tests for topic moderation: clear cases refused without a call, the model's verdict read safely, and outages allowed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { moderate, readVerdict, refusalMessage } from '../src/modules/safety/moderation.js';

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
