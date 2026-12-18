import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { saneIndianMobile } from '../src/modules/accounts/phones.js';
import { envMode, hasKeys, indianMobile, paymentProblems, webhookMode, type CashfreePayment } from '../src/modules/payments/cashfree.js';
import { outcomeOf } from '../src/modules/payments/payments.routes.js';

const attempt = (status: CashfreePayment['payment_status'], extra: Partial<CashfreePayment> = {}): CashfreePayment =>
  ({ cf_payment_id: 5001, order_id: 'ss_1', payment_amount: 199, payment_currency: 'INR', payment_status: status, ...extra });

test('a successful attempt for the right amount pays the order', () => {
  assert.deepEqual(outcomeOf([attempt('FAILED'), attempt('SUCCESS')], 199, 'ss_1'), { status: 'paid', paymentId: '5001' });
  assert.deepEqual(outcomeOf([attempt('SUCCESS', { payment_amount: 199.0 })], 199, 'ss_1').status, 'paid');
});

test('a successful attempt for another amount is refused', () => {
  assert.throws(() => outcomeOf([attempt('SUCCESS', { payment_amount: 1 })], 199, 'ss_1'), /does not match/);
  assert.throws(() => outcomeOf([attempt('SUCCESS', { payment_currency: 'USD' })], 199, 'ss_1'), /does not match/);
});

test('no attempt or a dropped one is a cancel; the latest failure gives the reason; pending waits', () => {
  assert.equal(outcomeOf([], 199, 'ss_1').status, 'cancelled');
  assert.equal(outcomeOf([attempt('USER_DROPPED')], 199, 'ss_1').status, 'cancelled');
  assert.equal(outcomeOf([attempt('PENDING')], 199, 'ss_1').status, 'pending');
  const failed = outcomeOf([
    attempt('FAILED', { payment_time: '2026-12-13T10:00:00+05:30', payment_message: 'old' }),
    attempt('FAILED', { payment_time: '2026-12-13T10:05:00+05:30', error_details: { error_description: 'Card declined by bank' } }),
  ], 199, 'ss_1');
  assert.deepEqual(failed, { status: 'failed', reason: 'Card declined by bank' });
});

test('mobile numbers are cleaned to the 10 digits Cashfree wants', () => {
  assert.equal(indianMobile('+91 98765 43210'), '9876543210');
  assert.equal(indianMobile('09876543210'), '9876543210');
  assert.equal(indianMobile('919876543210'), '9876543210');
  assert.equal(indianMobile('12345'), null);
  assert.equal(indianMobile('5876543210'), null);
  assert.equal(indianMobile(null), null);
});

test('saneIndianMobile rejects identical-digit and sequential dummy numbers', () => {
  assert.equal(saneIndianMobile('+91 98112 34567'), '9811234567');
  assert.equal(saneIndianMobile('09811234567'), '9811234567');
  assert.equal(saneIndianMobile('9999999999'), null);
  assert.equal(saneIndianMobile('8888888888'), null);
  assert.equal(saneIndianMobile('9876543210'), null);
  assert.equal(saneIndianMobile('6789012345'), null);
  assert.equal(saneIndianMobile('12345'), null);
});

test('webhook signature: base64 HMAC of timestamp + raw body, and it tells the mode', () => {
  const saved = { ...process.env };
  process.env.CASHFREE_TEST_APP_ID = 'TEST_APP'; process.env.CASHFREE_TEST_SECRET_KEY = 'test-secret';
  process.env.CASHFREE_LIVE_APP_ID = 'LIVE_APP'; process.env.CASHFREE_LIVE_SECRET_KEY = 'live-secret';
  try {
    const body = Buffer.from('{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"payment":{"payment_amount":199.00}}}');
    const sign = (secret: string, ts: string) => crypto.createHmac('sha256', secret).update(ts + body.toString('utf8')).digest('base64');
    assert.equal(webhookMode(body, '1765600000', sign('test-secret', '1765600000')), 'test');
    assert.equal(webhookMode(body, '1765600000', sign('live-secret', '1765600000')), 'live');
    assert.equal(webhookMode(body, '1765600001', sign('live-secret', '1765600000')), null);
    assert.equal(webhookMode(Buffer.from(body.toString().replace('199.00', '199')), '1765600000', sign('test-secret', '1765600000')), null);
    assert.equal(webhookMode(body, '', ''), null);
  } finally { process.env = saved; }
});

test('the default mode and keys come from .env', () => {
  const saved = { ...process.env };
  try {
    delete process.env.CASHFREE_MODE; assert.equal(envMode(), 'test');
    process.env.CASHFREE_MODE = 'LIVE'; assert.equal(envMode(), 'live');
    process.env.CASHFREE_LIVE_APP_ID = 'x'; delete process.env.CASHFREE_LIVE_SECRET_KEY; assert.equal(hasKeys('live'), false);
    process.env.CASHFREE_LIVE_SECRET_KEY = 'y'; assert.equal(hasKeys('live'), true);
  } finally { process.env = saved; }
});

test('start-up warns when the hosted site cannot take real payments', () => {
  const live = { NODE_ENV: 'production', CASHFREE_LIVE_APP_ID: 'a', CASHFREE_LIVE_SECRET_KEY: 'b', PUBLIC_APP_URL: 'https://dycstudio.in' };
  assert.deepEqual(paymentProblems('live', live), []);
  assert.deepEqual(paymentProblems('test', { NODE_ENV: 'development' }), []);
  assert.match(paymentProblems('live', { ...live, CASHFREE_LIVE_SECRET_KEY: '' }).join(' '), /Payments are off/);
  assert.match(paymentProblems('test', { ...live, CASHFREE_TEST_APP_ID: 'a', CASHFREE_TEST_SECRET_KEY: 'b' }).join(' '), /TEST mode/);
  assert.match(paymentProblems('live', { ...live, PUBLIC_APP_URL: 'http://localhost:5179' }).join(' '), /webhook/);
});
