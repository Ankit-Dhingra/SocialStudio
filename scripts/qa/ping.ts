// Checks that each configured AI key answers with one tiny request (no keys printed).
// Run only when the owner approves the tiny spend (< ₹1): npx tsx scripts/qa/ping.ts
import dotenv from 'dotenv';
import { envFile } from '../../src/bootstrap/env-file.mjs';
import { OpenAIProvider } from '../../src/modules/ai-script/openai-provider.js';

dotenv.config({ path: envFile() });

async function pingOpenAI() {
  const key = (process.env.OPENAI_API_KEY || '').trim();
  if (!key) return 'MISSING (OPENAI_API_KEY)';
  const model = (process.env.BEAT_MODEL || 'gpt-6-luna').trim();
  const provider = new OpenAIProvider(key, model);
  const text = await provider.generateText('Reply with OK', 'Reply with exactly OK.', {
    maxOutputTokens: 20,
    reasoningEffort: 'minimal',
    timeoutMs: 20_000,
    retries: 0,
  });
  return `OK (${model}: ${text.trim().slice(0, 20)})`;
}

async function pingSarvam(): Promise<{ status: string; audio?: Buffer }> {
  const key = (process.env.SARVAM_API_KEY || '').trim();
  if (!key) return { status: 'MISSING (SARVAM_API_KEY)' };
  const model = (process.env.SARVAM_MODEL || 'bulbul:v4-flash').trim();
  const speaker = (process.env.SARVAM_SPEAKER || 'sunny_hi_reels').trim();
  const languageCode = speaker.split('_')[1] === 'en' ? 'en-IN' : 'hi-IN';
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'Namaste',
      speaker,
      model,
      language_code: languageCode,
      speech_sample_rate: 24000,
      output_audio_codec: 'wav',
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return { status: `FAIL (HTTP ${res.status})` };
  const data: any = await res.json();
  const b64 = data?.audios?.[0];
  if (!b64) return { status: 'FAIL (no audio returned)' };
  return { status: `OK (${model})`, audio: Buffer.from(b64, 'base64') };
}

async function pingGroqWhisper(audio?: Buffer) {
  const key = (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || '').split(',')[0]?.trim();
  if (!key) return 'MISSING (GROQ_API_KEY)';
  if (!audio) return 'SKIPPED (no Sarvam audio clip)';
  const form = new FormData();
  form.append('model', 'whisper-large-v3');
  form.append('file', new Blob([new Uint8Array(audio)], { type: 'audio/wav' }), 'namaste.wav');
  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return `FAIL (HTTP ${res.status})`;
  const data: any = await res.json();
  return `OK (whisper-large-v3: ${String(data?.text ?? '').trim().slice(0, 30)})`;
}

function checkCloudflare() {
  const id = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const token = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!id || !token) return 'MISSING (uncomment CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in env.dev for Flux pictures)';
  return `CONFIGURED (model: ${process.env.REEL_KIT_IMAGE_MODEL?.trim() || '@cf/black-forest-labs/flux-2-klein-9b'})`;
}

async function main() {
  try {
    console.log('OpenAI:     ', await pingOpenAI());
  } catch (err: any) {
    console.log('OpenAI:     ', `FAIL (${err?.message ?? err})`);
  }

  let audio: Buffer | undefined;
  try {
    const sarvam = await pingSarvam();
    console.log('Sarvam:     ', sarvam.status);
    audio = sarvam.audio;
  } catch (err: any) {
    console.log('Sarvam:     ', `FAIL (${err?.message ?? err})`);
  }

  try {
    console.log('GroqWhisper:', await pingGroqWhisper(audio));
  } catch (err: any) {
    console.log('GroqWhisper:', `FAIL (${err?.message ?? err})`);
  }

  console.log('Cloudflare: ', checkCloudflare());
}

main();
