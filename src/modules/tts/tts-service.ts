import {prepareSpeech} from './speech-text.js';
import {masterVoice} from './master-voice.js';
import { applyPronunciations, loadPronunciations } from './pronunciations.js';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Storyboard } from '../contracts/storyboard.js';
import { TTSProvider, SynthesizedAudioClip } from './tts-provider.js';
import { EdgeTTSProvider } from './edge-tts-provider.js';
import { ElevenLabsProvider } from './elevenlabs-provider.js';
import { SarvamTTSProvider } from './sarvam-provider.js';

dotenv.config();

export interface StoryboardAudioResult {
  totalDurationMs: number;
  totalDurationSec: number;
  clips: SynthesizedAudioClip[];
}

export function getTTSProvider(): TTSProvider {
  const provider = process.env.TTS_PROVIDER || 'sarvam';

  if (provider === 'sarvam') {
    const key = process.env.SARVAM_API_KEY;
    if (key) {
      return new SarvamTTSProvider(
        key,
        process.env.SARVAM_SPEAKER || 'sunny_hi_reels',
        process.env.SARVAM_MODEL || 'bulbul:v4-flash',
        Number(process.env.SARVAM_PACE || '1.15'),
        process.env.SARVAM_LANGUAGE_CODE || undefined,
        Number(process.env.SARVAM_TEMPERATURE || '0.35'),
        process.env.SARVAM_PREPROCESSING !== 'false',
      );
    }
    console.warn('Sarvam API key missing in environment; falling back to edge-tts.');
  }

  if (provider === 'elevenlabs') {
    const key = process.env.ELEVENLABS_API_KEY;
    const voiceId = process.env.ELEVENLABS_VOICE_ID;
    if (key && voiceId) {
      return new ElevenLabsProvider(key, voiceId, process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2');
    }
    console.warn('ElevenLabs credentials missing; falling back to free Edge-TTS neural voice.');
  }

  const defaultVoice = process.env.EDGE_TTS_VOICE || 'hi-IN-MadhurNeural';
  return new EdgeTTSProvider(defaultVoice);
}

type HeardWord = { word: string; start: number; end: number };

/** How far a transcript is from the text that was voiced: 0 is an exact word count. */
export function alignmentDrift(words: HeardWord[], spokenText: string, durationSec?: number): number {
  const expected = spokenText.split(/\s+/u).filter(word => /[\p{L}\p{N}]/u.test(word)).length;
  // Whisper given a prompt sometimes "hears" words past the end of the audio, or repeats the prompt.
  const pastEnd = durationSec ? words.filter(word => word.start > durationSec + 0.25).length : 0;
  return Math.abs(words.length - expected) / Math.max(1, expected) + pastEnd;
}

/**
 * Word timings for one voiced clip. The script prompt helps Whisper spell names, but it can also make it invent
 * words; when the prompted transcript doesn't match the voiced text, it is transcribed again without the prompt
 * and the closer of the two is kept.
 */
export async function alignClip(audioFilePath: string, spokenText: string, durationSec?: number): Promise<HeardWord[]> {
  // Without voiced text there is nothing to compare against, so one plain transcript is all that can be done.
  if (!/[\p{L}\p{N}]/u.test(spokenText)) return alignAudioWithGroq(audioFilePath);
  const prompted = await alignAudioWithGroq(audioFilePath, spokenText);
  const promptedDrift = alignmentDrift(prompted, spokenText, durationSec);
  if (prompted.length && promptedDrift <= 0.15) return prompted;
  const language = /\p{Script=Devanagari}/u.test(spokenText) ? 'hi' : undefined;
  const plain = await alignAudioWithGroq(audioFilePath, undefined, language);
  const plainDrift = alignmentDrift(plain, spokenText, durationSec);
  const best = plain.length && (!prompted.length || plainDrift < promptedDrift) ? plain : prompted;
  console.warn(`[Groq Whisper Alignment] ${path.basename(audioFilePath)}: prompted transcript off by ${Math.round(promptedDrift * 100)}%, unprompted by ${Math.round(plainDrift * 100)}%; kept ${best === plain ? 'unprompted' : 'prompted'}.`);
  return best;
}

export async function alignAudioWithGroq(
  audioFilePath: string,
  promptText?: string,
  language?: string,
): Promise<HeardWord[]> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || !fs.existsSync(audioFilePath)) return [];

  try {
    const buffer = fs.readFileSync(audioFilePath);
    const blob = new Blob([buffer], { type: 'audio/mp3' });
    const fd = new FormData();
    fd.append('file', blob, path.basename(audioFilePath));
    fd.append('model', 'whisper-large-v3');
    fd.append('response_format', 'verbose_json');
    fd.append('timestamp_granularities[]', 'word');
    if (promptText) {
      fd.append('prompt', promptText);
    }
    if (language) fd.append('language', language);

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: { Authorization: `Bearer ${apiKey}` },
      body: fd,
    });
    if (!res.ok) {
      console.warn(`[Groq Whisper Alignment] HTTP ${res.status}`);
      return [];
    }
    const data = (await res.json()) as any;
    return data.words || [];
  } catch (err: any) {
    console.warn(`[Groq Whisper Alignment Error]:`, err.message);
    return [];
  }
}

export interface SynthesizeNarrationOptions {
  align?: boolean;
  /** Re-voice only these scenes; every other scene reuses its clip from `reuse` (copied into the new run folder). */
  only?: number[];
  reuse?: SynthesizedAudioClip[];
}

export async function synthesizeStoryboardNarration(
  storyboard: Storyboard,
  runDir: string,
  provider = getTTSProvider(),
  options: SynthesizeNarrationOptions = {},
): Promise<StoryboardAudioResult> {
  const clips: SynthesizedAudioClip[] = [];
  const fresh = new Set<number>();
  const isHindiProvider = provider.name === 'sarvam' || provider.name === 'edge';
  // The user's pronunciation list changes only what the voice hears; captions keep the script's own words.
  const pronunciations = loadPronunciations();
  for (const [sceneIndex, scene] of storyboard.scenes.entries()) {
    const outputPath = path.join(runDir, `scene-${sceneIndex}.mp3`);
    const previous = options.only && !options.only.includes(sceneIndex) ? options.reuse?.[sceneIndex] : undefined;
    if (previous && fs.existsSync(previous.filePath)) {
      fs.copyFileSync(previous.filePath, outputPath);
      clips.push({ ...previous, filePath: outputPath });
      continue;
    }
    fresh.add(sceneIndex);
    const spokenText = prepareSpeech(applyPronunciations(scene.spokenNarration || scene.narration, pronunciations), isHindiProvider);
    console.log(`[TTS] Synthesizing Scene ${sceneIndex + 1}/${storyboard.scenes.length} (${scene.type})...`);
    let clip: SynthesizedAudioClip;
    try {
      clip = await provider.synthesizeClip(spokenText, outputPath, { sceneId: scene.id, sceneIndex });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(`Scene ${sceneIndex + 1} TTS failed with '${provider.name}': ${detail}`);
    }
    clips.push({ ...clip, sceneId: scene.id, sceneIndex, spokenText });
  }

  for (const clip of clips) {
    if (!fresh.has(clip.sceneIndex)) continue;
    masterVoice(clip);
    if (options.align !== false && !clip.alignment && process.env.GROQ_API_KEY) {
      const words = await alignClip(clip.filePath, clip.spokenText ?? '', clip.durationMs / 1000);
      if (words.length) clip.wordTimestamps = words;
    }
  }

  const totalDurationMs = clips.reduce((total, clip) => total + clip.durationMs, 0);
  return { clips, totalDurationMs, totalDurationSec: Number((totalDurationMs / 1000).toFixed(2)) };
}
