import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminDecision, ownerOnly } from '../server/admin-auth.js';
import { istBoundaries, paymentsMode } from '../server/overview.js';

test('only the owner, signed in with two-factor, gets into admin', () => {
  assert.equal(adminDecision(false, 3), 'hidden', 'other users never see admin, even with 2FA');
  assert.equal(adminDecision(true, -1), 'needs-2fa', 'the owner without 2FA is turned away');
  assert.equal(adminDecision(true, Number.NaN), 'needs-2fa');
  assert.equal(adminDecision(true, 0), 'ok');
  assert.equal(adminDecision(true, 600), 'ok');
});

test('the admin gate answers 404 for others and 403 without 2FA', () => {
  const run = (owner: boolean, age: number) => {
    let status = 0; let body: any = null; let passed = false;
    const res: any = { locals: { studioOwner: owner }, status(code: number) { status = code; return this; }, json(value: unknown) { body = value; return this; } };
    ownerOnly(() => age)({} as any, res, () => { passed = true; });
    return { status, body, passed };
  };
  assert.deepEqual(run(false, 5), { status: 404, body: { error: 'Not found.' }, passed: false });
  const no2fa = run(true, -1);
  assert.equal(no2fa.status, 403);
  assert.equal(no2fa.body.code, 'needs-2fa');
  assert.equal(no2fa.passed, false);
  assert.equal(run(true, 2).passed, true);
});

test('days and months start at midnight in India', () => {
  // 12 Dec 2026, 01:00 IST is still 11 Dec in UTC.
  const { day, week, month } = istBoundaries(new Date('2026-12-11T19:30:00Z'));
  assert.equal(day.toISOString(), '2026-12-11T18:30:00.000Z');
  assert.equal(week.toISOString(), '2026-12-05T18:30:00.000Z');
  assert.equal(month.toISOString(), '2026-11-30T18:30:00.000Z');
});

test('payments mode comes from the Razorpay key', () => {
  assert.equal(paymentsMode(''), 'off');
  assert.equal(paymentsMode('rzp_test_abc'), 'test');
  assert.equal(paymentsMode('rzp_live_abc'), 'live');
});
