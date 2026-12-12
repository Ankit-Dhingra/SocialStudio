import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactInput, sendLimiter } from '../src/modules/contact/contact.routes.js';

test('contact form input is checked and tidied', () => {
  const good = contactInput.safeParse({ name: '  Asha ', email: ' Asha@Example.COM ', topic: 'Billing and credits', message: 'My credits did not show up after paying.' });
  assert.ok(good.success);
  assert.equal(good.data.name, 'Asha');
  assert.equal(good.data.email, 'asha@example.com');
  const cases: Array<[Record<string, unknown>, RegExp]> = [
    [{ name: 'A', email: 'a@b.co', topic: 'General question', message: 'Hello there, a question.' }, /name/i],
    [{ name: 'Asha', email: 'not-an-email', topic: 'General question', message: 'Hello there, a question.' }, /email/i],
    [{ name: 'Asha', email: 'a@b.co', topic: 'Something else', message: 'Hello there, a question.' }, /topic/i],
    [{ name: 'Asha', email: 'a@b.co', topic: 'General question', message: 'Hi' }, /10 characters/],
  ];
  for (const [input, problem] of cases) {
    const result = contactInput.safeParse(input);
    assert.equal(result.success, false);
    assert.match(result.error!.issues[0].message, problem);
  }
});

test('one address can send only a few messages an hour', () => {
  const allow = sendLimiter(2, 1000);
  assert.equal(allow('1.2.3.4', 0), true);
  assert.equal(allow('1.2.3.4', 10), true);
  assert.equal(allow('1.2.3.4', 20), false);
  assert.equal(allow('5.6.7.8', 20), true, 'other visitors are not affected');
  assert.equal(allow('1.2.3.4', 1500), true, 'allowed again after the window');
});
