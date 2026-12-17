// Tests for voice text: money amounts as spoken, and spotting Whisper transcripts that don't match the voiced text.
import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareSpeech } from '../src/modules/tts/speech-text.js';
import { alignmentDrift } from '../src/modules/tts/tts-service.js';

test('rupee amounts are spoken whole, with the unit before the currency', () => {
  assert.equal(prepareSpeech('₹5,000 lagaye', true), '5000 रुपये lagaye');
  assert.equal(prepareSpeech('₹ 1,00,000 SIP', true), '100000 रुपये SIP');
  assert.equal(prepareSpeech('₹2.5 lakh ka loan', true), '2.5 लाख रुपये ka loan');
  assert.equal(prepareSpeech('₹10 करोड़ ka fund', true), '10 करोड़ रुपये ka fund');
  assert.equal(prepareSpeech('Rs. 499 per month', true), '499 रुपये per month');
  assert.equal(prepareSpeech('$5k raise', true), '5 हज़ार डॉलर्स raise');
  assert.equal(prepareSpeech('5,000 users', true), '5000 users');
  assert.equal(prepareSpeech('₹5 log', true), '5 रुपये log');
});

test('a full stop or comma after an amount stays, so the voice still pauses', () => {
  assert.equal(prepareSpeech('Salary ₹5 lakh. Phir bhi', true), 'Salary 5 लाख रुपये. Phir bhi');
  assert.equal(prepareSpeech('Salary ₹5 lakh. phir bhi', true), 'Salary 5 लाख रुपये. phir bhi');
  assert.equal(prepareSpeech('Kharch $5k. Next', true), 'Kharch 5 हज़ार डॉलर्स. Next');
  assert.equal(prepareSpeech('₹5,000, phir', true), '5000 रुपये, phir');
  assert.equal(prepareSpeech('Bill ₹250.', true), 'Bill 250 रुपये.');
  // A short form's own dot mid-sentence is not a stop.
  assert.equal(prepareSpeech('₹5 cr. ka fund', true), '5 करोड़ रुपये ka fund');
});

test('number lists are not joined, and a grouped number reads the same before a comma', () => {
  assert.equal(prepareSpeech('Pick 10,20,30 options', true), 'Pick 10,20,30 options');
  assert.equal(prepareSpeech('5,000, users', true), '5000, users');
  assert.equal(prepareSpeech('1,000,000 log', true), '1000000 log');
});

const words = (count: number, step = 0.4) => Array.from({ length: count }, (_, i) => ({ word: `w${i}`, start: i * step, end: i * step + 0.3 }));

test('a transcript with the voiced word count has no drift', () => {
  assert.equal(alignmentDrift(words(6), 'ek do teen char paanch chhe', 3), 0);
});

test('invented words or words past the end of the audio count as drift', () => {
  assert.ok(alignmentDrift(words(14), 'ek do teen char paanch chhe', 6) > 0.15);
  assert.ok(alignmentDrift(words(6, 1), 'ek do teen char paanch chhe', 3) > 0.15);
});

test('voice choices: each language keeps its own voices, unknown speed falls back to normal', async () => {
  const { voiceFor, paceOf, voiceOptions, defaultVoice } = await import('../src/modules/tts/voices.js');
  assert.equal(voiceFor('hinglish', 'ritu_hi_reels'), 'ritu_hi_reels');
  assert.equal(voiceFor('english', 'ritu_hi_reels'), defaultVoice.english, 'a Hindi voice is not used for an English reel');
  assert.equal(voiceFor('hinglish', undefined), 'sunny_hi_reels');
  assert.equal(voiceFor('english', 'not-a-voice'), 'ritu_en_reels');
  assert.equal(paceOf('calm'), 1);
  assert.equal(paceOf('fast'), 1.3);
  assert.equal(paceOf(undefined), 1.15);
  for (const voice of voiceOptions) assert.equal(voice.id.split('_')[1] === 'en', voice.language === 'english', `${voice.id} speaks its language`);
});

test('English reels speak amounts and percentages in English', () => {
  assert.equal(prepareSpeech('₹5,000 every month', false), '5000 rupees every month');
  assert.equal(prepareSpeech('a ₹2.5 lakh loan at 8.5%', false), 'a 2.5 lakh rupees loan at 8.5 percent');
  assert.equal(prepareSpeech('$3 million', false), '3 million dollars');
});

test('an English script is kept as written: no Devanagari twin, no Roman copy', async () => {
  const { completeScriptVersions } = await import('../src/modules/ai-script/script-versions.js');
  const script: Record<string, any> = { title: 'EMI explained', hook: 'You pay  ₹50,000 every month.', roman: { hook: 'You pay ₹50,000 every month.' } };
  let asked = false;
  await completeScriptVersions(script, async () => { asked = true; return '{}'; }, { english: true });
  assert.equal(script.hook, 'You pay ₹50,000 every month.');
  assert.equal(script.roman, undefined);
  assert.equal(asked, false);
});

test('the English script prompt overrides the Hinglish rules', async () => {
  const { scriptPrompt } = await import('../src/modules/ai-script/script-prompts.js');
  assert.match(scriptPrompt('finance', 'Paisa Wise', 'english'), /LANGUAGE: ENGLISH/);
  assert.doesNotMatch(scriptPrompt('finance', 'Paisa Wise'), /LANGUAGE: ENGLISH/);
  assert.match(scriptPrompt('tech', 'Paisa Wise', 'english'), /LANGUAGE: ENGLISH/);
});
