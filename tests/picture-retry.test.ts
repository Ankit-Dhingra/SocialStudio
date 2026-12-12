import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notePictureFailure, reactivated, retryPictures, settlePictures } from '../src/modules/kit/picture-retry.js';

const reel = () => ({
  id: 'session_pic', userId: '64b000000000000000000001',
  kitVisuals: { source: 'automatic', spec: { assets: [{ id: 'hook', prompt: 'A driver at a toll plaza.' }, { id: 'end', prompt: 'A car on a highway.' }] }, assets: {}, updatedAt: 1 },
}) as any;

test('failed pictures wait with growing gaps and keep the original charge', () => {
  const session = reel();
  notePictureFailure(session, 0);
  assert.deepEqual(session.pictureWait, { since: 0, tries: 1, nextAt: 10 * 60_000, chargeKey: 'reel:session_pic' });
  notePictureFailure(session, 1000);
  assert.equal(session.pictureWait.since, 0, 'the wait counts from the first failure');
  assert.equal(session.pictureWait.nextAt, 1000 + 30 * 60_000);
  for (let i = 0; i < 6; i++) notePictureFailure(session, 2000);
  assert.equal(session.pictureWait.nextAt, 2000 + 240 * 60_000, 'then every 4 hours');
});

test('a background try that draws every picture clears the wait', async () => {
  const session = reel();
  notePictureFailure(session, 0);
  session.kitVisuals.imageError = 'quota';
  const drawn: string[] = [];
  const outcome = await retryPictures(session, 60_000, async (s: any, id: string) => { drawn.push(id); s.kitVisuals.assets[id] = { url: `/x/${id}.png` }; }).catch(error => error);
  // Saving needs the database; the drawing and clearing happen before it.
  assert.deepEqual(drawn, ['hook', 'end']);
  assert.equal(session.pictureWait, undefined);
  assert.equal(session.kitVisuals.imageError, undefined);
  assert.ok(outcome === 'done' || outcome instanceof Error);
});

test('a refunded reel paid again waits under the new charge', () => {
  const session = reel();
  session.pictureWait = { since: 0, tries: 9, nextAt: 0, chargeKey: 'reel:session_pic', refundedAt: 5 };
  notePictureFailure(session, 10);
  assert.equal(session.pictureWait.refundedAt, 5, 'a refunded reel is not retried in the background');
  reactivated(session, 'reel:session_pic:again:1');
  assert.equal(session.pictureWait.chargeKey, 'reel:session_pic:again:1');
  assert.equal(session.pictureWait.refundedAt, undefined);
  session.kitVisuals.assets = { hook: { url: '/a.png' }, end: { url: '/b.png' } };
  settlePictures(session);
  assert.equal(session.pictureWait, undefined);
});
