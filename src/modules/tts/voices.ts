// The voices and speeds a user can pick (Preferences, and per reel in Create reel). Sarvam bulbul:v4-flash speakers.
// Each language has its own voices: a Hinglish voice reads the Hindi script, an English voice the English one.

export const reelLanguages = ['hinglish', 'english'] as const;
export type ReelLanguage = typeof reelLanguages[number];
export const defaultLanguage: ReelLanguage = 'hinglish';

export interface VoiceOption { id: string; label: string; style: string; language: ReelLanguage }

export const voiceOptions: VoiceOption[] = [
  { id: 'sunny_hi_reels', label: 'Sunny', style: 'Reels · lively', language: 'hinglish' },
  { id: 'ritu_hi_reels', label: 'Ritu', style: 'Reels · bright', language: 'hinglish' },
  { id: 'shubh_hi_stories_mixed', label: 'Shubh', style: 'Storyteller', language: 'hinglish' },
  { id: 'simran_hi_social_energetic', label: 'Simran', style: 'Energetic', language: 'hinglish' },
  { id: 'aditya_hi_conversational', label: 'Aditya', style: 'Calm · conversational', language: 'hinglish' },
  { id: 'ishita_hi_social', label: 'Ishita', style: 'Friendly', language: 'hinglish' },
  { id: 'ritu_en_reels', label: 'Ritu', style: 'Reels · bright', language: 'english' },
  { id: 'shubh_en_narration', label: 'Shubh', style: 'Narrator', language: 'english' },
  { id: 'simran_en_narration', label: 'Simran', style: 'Narrator', language: 'english' },
  { id: 'varun_en_ads', label: 'Varun', style: 'Punchy', language: 'english' },
  { id: 'sunny_en_social', label: 'Sunny', style: 'Lively', language: 'english' },
];

export const defaultVoice: Record<ReelLanguage, string> = { hinglish: 'sunny_hi_reels', english: 'ritu_en_reels' };

export const speedOptions = [
  { id: 'calm', label: 'Calm', pace: 1.0 },
  { id: 'normal', label: 'Normal', pace: 1.15 },
  { id: 'fast', label: 'Fast', pace: 1.3 },
] as const;
export type SpeedId = typeof speedOptions[number]['id'];
export const speedIds = speedOptions.map(item => item.id) as SpeedId[];
export const defaultSpeed: SpeedId = 'normal';

export const paceOf = (speed: string | undefined) => speedOptions.find(item => item.id === speed)?.pace ?? 1.15;
/** A voice id that belongs to the language, or that language's default. */
export function voiceFor(language: ReelLanguage, voice: string | undefined) {
  return voiceOptions.some(item => item.id === voice && item.language === language) ? voice! : defaultVoice[language];
}
