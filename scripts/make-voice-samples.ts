// Makes the 6-second voice samples played on Preferences (dashboard/public/voices/<speaker>.mp3).
// Run: npx tsx scripts/make-voice-samples.ts (uses SARVAM_API_KEY; about 120 characters per voice).
import '../src/bootstrap/runtime-env.js';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { voiceOptions } from '../src/modules/tts/voices.js';

const lines = {
  hinglish: 'क्या आपने कभी सोचा है कि FASTag टोल पर पैसे कैसे काटता है? चलिए, सिर्फ़ साठ सेकंड में समझते हैं।',
  english: 'Ever wondered how FASTag pays your toll in under a second? Let\'s break it down in sixty seconds.',
};
const out = path.resolve('dashboard/public/voices');
fs.mkdirSync(out, { recursive: true });
const only = process.argv.slice(2);
for (const voice of voiceOptions.filter(item => !only.length || only.includes(item.id))) {
  const response = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: lines[voice.language], speaker: voice.id, pace: 1.15, model: process.env.SARVAM_MODEL || 'bulbul:v4-flash',
      language_code: voice.language === 'english' ? 'en-IN' : 'hi-IN', speech_sample_rate: 24000, output_audio_codec: 'wav', enable_preprocessing: true }),
  });
  if (!response.ok) { console.error(voice.id, response.status, (await response.text()).slice(0, 200)); continue; }
  const { audios } = await response.json() as { audios: string[] };
  const wav = path.join(out, `${voice.id}.wav`);
  fs.writeFileSync(wav, Buffer.from(audios[0], 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '64k', path.join(out, `${voice.id}.mp3`)]);
  fs.rmSync(wav);
  console.log('made', voice.id);
}
