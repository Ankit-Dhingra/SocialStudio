// Tests for §5.5 (STORY_PICTURES=classic|two) and §5.6 (IMAGE_PROVIDER=cloudflare|openai).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { beatSystem, runAutomaticDirector } from '../src/modules/kit/director.js';
import { dependentsOf, generateKitAsset, saveKitAsset } from '../src/modules/kit/session-kit.js';
import { storyImagePrompt } from '../src/modules/kit/style.js';

const tinyPng = Buffer.concat([
  Buffer.from('89504e470d0a1a0a', 'hex'),
  Buffer.alloc(1200, 1),
]);

test('STORY_PICTURES=two drops character sheets, keeps 2 pictures with story-2 referencing story, and adds framing guidance', async () => {
  const session: any = {
    id: 'session_two_pics_test',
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
  let seenOutlineSystem = '';
  const result = await runAutomaticDirector(session, () => {}, {
    storyPictures: 'two',
    clients: {
      ai: {
        name: 'openai:gpt-6.1-terra',
        json: async (prompt, system) => {
          if (prompt.includes('THIS BEAT (#0)')) {
            return JSON.stringify({ shots: [{ scene: { kind: 'story', image: 'story', frame: 'wide', focus: { x: 0.5, y: 0.45 }, grade: 'night', poses: [{ image: 'story-2', frame: 'close', at: '0@2' }] } }] });
          }
          if (prompt.includes('THIS BEAT (#1)')) {
            return JSON.stringify({ shots: [{ scene: { kind: 'cta', kicker: 'TECH', line: 'Roz ek reel', followAt: '1@0' } }] });
          }
          seenOutlineSystem = system;
          return JSON.stringify({
            header: { series: 'Tech', topic: 'FASTag' },
            assets: [
              { id: 'rahul-sheet', role: 'character', prompt: 'Rahul character sheet standing on plain white background.' },
              { id: 'story', prompt: 'Wide establishing shot of an Indian toll plaza at night with a car.' },
              { id: 'story-2', place: 'new', prompt: 'Rahul looking at his phone inside the car as the barrier opens.' },
              { id: 'extra-3', prompt: 'A third picture that should be ignored in two-picture mode.' },
            ],
            beats: [
              { scenes: [0, 0], kind: 'story', intent: 'Hook at the toll plaza.' },
              { scenes: [1, 1], kind: 'cta', intent: 'Closing follow line.' },
            ],
          });
        },
      },
    },
  });
  assert.ok(seenOutlineSystem.includes('exactly 2'), 'two-picture outline prompt asks for exactly 2 images');
  assert.equal(result.spec.assets.length, 2);
  assert.equal(result.spec.assets[0].role, undefined, 'character sheet removed in two-picture mode');
  assert.equal(result.spec.assets[0].id, 'story');
  assert.equal(result.spec.assets[1].id, 'story-2');
  assert.equal(result.spec.assets[1].reference, 'story');
  assert.equal(result.spec.assets[1].place, 'new');
  assert.ok(beatSystem('story', 'tech', 'two').includes('Camera framing (two-picture mode)'));
  assert.ok(!beatSystem('story', 'tech', 'classic').includes('Camera framing (two-picture mode)'));
});

test('storyImagePrompt distinguishes classic, two-picture same-place, and new-place prompts', () => {
  const classic = storyImagePrompt('Scene', 'dark', { reference: true, variant: true });
  const twoSame = storyImagePrompt('Scene', 'dark', { reference: true, variant: true, twoPictureMode: true });
  const twoNew = storyImagePrompt('Scene', 'dark', { reference: true, variant: true, twoPictureMode: true, newPlace: true });
  assert.ok(classic.includes('next moment of the same shot'));
  assert.ok(twoSame.includes('Change ONLY the camera framing'));
  assert.ok(twoNew.includes('do not copy the reference background'));
});

test('replacing picture 1 clears dependent picture 2 URL, and OpenAI image provider uses generate then edit', async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dyc-img-test-'));
  const origCwd = process.cwd();
  const origKey = process.env.OPENAI_API_KEY;
  const realFetch = globalThis.fetch;
  process.chdir(tempRoot);
  process.env.OPENAI_API_KEY = 'sk-test-img';

  const calls: Array<{ url: string; body: any; isForm: boolean }> = [];
  let failUserError = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const isForm = init?.body instanceof FormData;
    const body = isForm ? init!.body : typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url, body, isForm });
    if (failUserError) {
      return new Response(JSON.stringify({ error: { type: 'image_generation_user_error', message: 'Blocked prompt' } }), { status: 400 });
    }
    return new Response(JSON.stringify({ data: [{ b64_json: tinyPng.toString('base64') }] }), { status: 200 });
  }) as typeof fetch;

  try {
    const session: any = {
      id: 'sess_img_1',
      theme: 'dark',
      kitVisuals: {
        source: 'automatic',
        spec: {
          version: 'kit/1',
          header: { series: 'Tech', topic: 'Test', brand: 'DYC Studio' },
          assets: [
            { id: 'story', prompt: 'Wide shot of an Indian toll plaza at night.' },
            { id: 'story-2', reference: 'story', prompt: 'Same car and driver as the barrier lifts up.' },
          ],
          beats: [{ scenes: [0, 0], shots: [{ scene: { kind: 'story', image: 'story', focus: { x: 0.5, y: 0.5 } } }] }],
        },
        assets: {},
        updatedAt: Date.now(),
      },
    };

    assert.deepEqual(dependentsOf(session.kitVisuals, 'story'), ['story-2']);

    await generateKitAsset(session, 'story', { provider: 'openai' });
    assert.equal(calls[0].url, 'https://api.openai.com/v1/images/generations');
    assert.equal(calls[0].isForm, false);
    assert.equal(calls[0].body.model, 'gpt-image-2.6-flare');
    assert.equal(calls[0].body.size, '1088x1920');
    assert.equal(calls[0].body.quality, 'medium');
    assert.equal(session.kitVisuals.assets.story.source, 'openai');

    await generateKitAsset(session, 'story-2', { provider: 'openai' });
    assert.equal(calls[1].url, 'https://api.openai.com/v1/images/edits');
    assert.equal(calls[1].isForm, true);
    assert.equal(calls[1].body.get('model'), 'gpt-image-2.6-flare');
    assert.equal(calls[1].body.get('size'), '1088x1920');
    assert.ok(calls[1].body.get('image'), 'edit call sends reference image');
    assert.ok(session.kitVisuals.assets['story-2'].url);

    // Replacing picture 1 clears stale picture 2 URL.
    const anotherPng = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(1250, 2)]);
    await saveKitAsset(session, 'story', anotherPng, 'openai');
    assert.equal(session.kitVisuals.assets['story-2'].url, undefined, 'dependent picture 2 cleared on pic 1 replace');

    // image_generation_user_error throws permanent error without retrying.
    failUserError = true;
    const before = calls.length;
    await assert.rejects(
      () => generateKitAsset(session, 'story', { provider: 'openai' }),
      (err: any) => err.permanent === true && /do not retry/i.test(err.message),
    );
    assert.equal(calls.length, before + 1);
  } finally {
    globalThis.fetch = realFetch;
    if (origKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = origKey;
    process.chdir(origCwd);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
