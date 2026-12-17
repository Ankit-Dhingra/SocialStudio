// The daily API-cost alert, against a throwaway database (skipped when no local MongoDB runs).
import assert from 'node:assert/strict';
import { after, before, test, type TestContext } from 'node:test';
import mongoose from 'mongoose';
import { ApiCall } from '../../src/modules/usage/api-meter.js';
import { ApiPrices } from '../server/usage.js';
import { checkCost, costLimit, todaysAlert } from '../server/cost-alert.js';

const uri = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27029/?directConnection=true';
let dbReady = false;
before(async () => {
  try { await mongoose.connect(uri, { serverSelectionTimeoutMS: 1500, dbName: 'dycstudio_cost_alert_test' }); dbReady = true; }
  catch { /* no local MongoDB: skipped */ }
  if (dbReady) await mongoose.connection.db!.dropDatabase();
});
after(async () => {
  if (dbReady) await mongoose.connection.db!.dropDatabase();
  await mongoose.disconnect();
});
const needDb = (t: TestContext) => { if (!dbReady) t.skip('local MongoDB not running'); return dbReady; };

test('the limit comes from COST_ALERT_INR, ₹500 when missing or wrong', () => {
  assert.equal(costLimit({}), 500);
  assert.equal(costLimit({ COST_ALERT_INR: '250' }), 250);
  assert.equal(costLimit({ COST_ALERT_INR: 'lots' }), 500);
});

test('the alert is raised once a day, when today\'s priced cost passes the limit', async t => {
  if (!needDb(t)) return;
  process.env.COST_ALERT_INR = '100';
  const now = new Date();
  await ApiPrices.create({ _id: 'prices', usdToInr: null, rows: [{ provider: 'sarvam', kind: 'voice', model: 'bulbul:v4-flash', currency: 'INR',
    input: null, output: null, characters: 20, hours: null, image: null }] });
  // 40,000 characters at ₹20 per 10,000 = ₹80: under the limit.
  await ApiCall.create({ at: now, provider: 'sarvam', kind: 'voice', model: 'bulbul:v4-flash', ok: true, status: 200, ms: 1, units: { characters: 40_000 } });
  const sent: string[] = [];
  assert.equal((await checkCost(now, message => sent.push(message))).alerted, false);
  assert.equal(await todaysAlert(now), null);
  // Another 20,000 characters: ₹120, over ₹100.
  await ApiCall.create({ at: now, provider: 'sarvam', kind: 'voice', model: 'bulbul:v4-flash', ok: true, status: 200, ms: 1, units: { characters: 20_000 } });
  const first = await checkCost(now, message => sent.push(message));
  assert.equal(first.alerted, true);
  assert.equal(first.cost, 120);
  await checkCost(now, message => sent.push(message));
  assert.equal(sent.length, 1, 'one message a day');
  assert.match(sent[0], /₹120, over the ₹100 daily limit/);
  assert.equal((await todaysAlert(now))?.cost, 120);
  delete process.env.COST_ALERT_INR;
});
