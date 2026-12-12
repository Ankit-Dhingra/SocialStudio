// The script's Devanagari (voice) and Roman (captions) versions must line up word for word.
import assert from 'node:assert/strict';
import test from 'node:test';
import { completeScriptVersions, romanCuts } from '../src/modules/ai-script/script-versions.js';
import { convertCreatorScriptToStoryboard } from '../src/modules/ai-script/custom-script-parser.js';
import { segmentsFromSession } from '../src/modules/kit/resolve.js';

test('matching Roman blocks are kept with no extra call', async () => {
  const script: any = { hook: 'UPI से ₹50 भेजे ।', problem: 'पैसा कहाँ गया?', roman: { hook: 'UPI se ₹50 bheje.', problem: 'Paisa kahan gaya?' } };
  let calls = 0;
  await completeScriptVersions(script, async () => { calls++; return '{}'; });
  assert.equal(calls, 0);
  assert.equal(script.hook, 'UPI से ₹50 भेजे।', 'a space before the danda is removed so both split the same way');
  assert.deepEqual(script.roman, { hook: 'UPI se ₹50 bheje.', problem: 'Paisa kahan gaya?' });
});

test('mismatched or missing blocks get one batched call; answers that still miss are dropped', async () => {
  const script: any = { hook: 'UPI से ₹50 भेजे।', problem: 'पैसा कहाँ गया?', cta: 'फॉलो करो।', roman: { hook: 'UPI se bheje.' } };
  const prompts: string[] = [];
  await completeScriptVersions(script, async prompt => { prompts.push(prompt); return JSON.stringify({ hook: 'UPI se ₹50 bheje.', problem: 'Paisa kahan', cta: 'Follow karo.' }); });
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /hook → Roman Hinglish, exactly 4 words/);
  assert.deepEqual(script.roman, { hook: 'UPI se ₹50 bheje.', cta: 'Follow karo.' });
});

test('a script pasted in Roman keeps its text for reading and gets a Devanagari twin for the voice', async () => {
  const script: any = { hook: 'UPI se paisa kaise jaata hai?' };
  await completeScriptVersions(script, async () => JSON.stringify({ hook: 'UPI से पैसा कैसे जाता है?' }));
  assert.equal(script.hook, 'UPI से पैसा कैसे जाता है?');
  assert.equal(script.roman.hook, 'UPI se paisa kaise jaata hai?');
  // If the call fails, the pasted text stays as it was (as before) and no Roman version is kept.
  const offline: any = { hook: 'UPI se paisa kaise jaata hai?' };
  await completeScriptVersions(offline, async () => { throw new Error('down'); });
  assert.equal(offline.hook, 'UPI se paisa kaise jaata hai?');
  assert.equal(offline.roman, undefined);
});

test('each scene gets the same words of the Roman block as its caption', () => {
  assert.deepEqual(romanCuts(['एक दो तीन।', 'चार पाँच।'], 'ek do teen. char paanch.'), ['ek do teen.', 'char paanch.']);
  assert.deepEqual(romanCuts(['एक दो तीन।', 'चार पाँच।'], 'ek do teen char.'), [undefined, undefined]);
  const storyboard = convertCreatorScriptToStoryboard({ title: 'UPI', hook: 'UPI से पैसा कैसे जाता है? चलो समझते हैं।', roman: { hook: 'UPI se paisa kaise jaata hai? Chalo samajhte hain.' } });
  assert.equal(storyboard.scenes.map(scene => (scene as any).caption).join(' '), 'UPI se paisa kaise jaata hai? Chalo samajhte hain.');
});

test('captions and the director read the Roman words when they line up with the timings', () => {
  const session = { storyboard: { scenes: [{ narration: 'पैसा कहाँ गया?', caption: 'Paisa kahan gaya?' }, { narration: 'फॉलो करो।', caption: 'Follow' }] },
    timeline: { segments: [{ startFrame: 0, durationInFrames: 60, wordFrames: [0, 20, 40] }, { startFrame: 60, durationInFrames: 30, wordFrames: [0, 10] }] } };
  const [first, second] = segmentsFromSession(session);
  assert.deepEqual(first.words, ['Paisa', 'kahan', 'gaya?']);
  assert.deepEqual(first.altWords, ['पैसा', 'कहाँ', 'गया?']);
  assert.deepEqual(second.words, ['फॉलो', 'करो।'], 'a caption that does not line up is ignored');
});
