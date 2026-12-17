import mongoose, { Schema } from 'mongoose';
import { genreIds, defaultGenre, type GenreId } from '../kit/genres.js';
import { themeIds, defaultTheme, type ThemeId } from '../kit/themes.js';
import { brandName } from '../ai-script/script-prompts.js';
import { defaultLanguage, defaultSpeed, reelLanguages, speedIds, voiceFor, type ReelLanguage, type SpeedId } from '../tts/voices.js';

// Each user's defaults for a new reel: genre, theme, channel name, language, voice and speed. Create reel starts with these selected.

const schema = new Schema({
  userId: { type: String, required: true, unique: true, immutable: true },
  genre: { type: String, enum: genreIds, default: defaultGenre },
  theme: { type: String, enum: themeIds, default: defaultTheme },
  /** Spoken in each reel's follow line and shown in its header. */
  channelName: { type: String, default: null, maxlength: 24 },
  language: { type: String, enum: reelLanguages, default: defaultLanguage },
  /** Sarvam speaker; must belong to the language (otherwise that language's default voice is used). */
  voice: { type: String, default: null },
  speed: { type: String, enum: speedIds, default: defaultSpeed },
}, { timestamps: true, versionKey: false, collection: 'user_preferences' });

export const UserPreferences = mongoose.model('UserPreferences', schema);

export interface Preferences { genre: GenreId; theme: ThemeId; channelName: string | null; language: ReelLanguage; voice: string; speed: SpeedId }

/** The user's saved preferences, or the defaults (admin's channel defaults to Behind The Tech). */
export async function preferencesOf(userId: string, admin = false): Promise<Preferences> {
  const saved = await UserPreferences.findOne({ userId }).lean();
  return {
    genre: (saved?.genre as GenreId) ?? defaultGenre,
    theme: (saved?.theme as ThemeId) ?? defaultTheme,
    channelName: saved?.channelName || (admin ? 'Behind The Tech' : null),
    language: (saved?.language as ReelLanguage) ?? defaultLanguage,
    voice: voiceFor((saved?.language as ReelLanguage) ?? defaultLanguage, saved?.voice ?? undefined),
    speed: (saved?.speed as SpeedId) ?? defaultSpeed,
  };
}

/** Saves the given fields (unknown values are ignored). Returns the saved preferences. */
export async function savePreferences(userId: string, input: Record<string, unknown>, admin = false) {
  const set: Record<string, string> = {};
  if (typeof input.genre === 'string' && (genreIds as readonly string[]).includes(input.genre)) set.genre = input.genre;
  if (typeof input.theme === 'string' && (themeIds as readonly string[]).includes(input.theme)) set.theme = input.theme;
  if (typeof input.language === 'string' && (reelLanguages as readonly string[]).includes(input.language)) set.language = input.language;
  if (typeof input.voice === 'string' && input.voice) set.voice = voiceFor((set.language ?? (await preferencesOf(userId, admin)).language) as ReelLanguage, input.voice);
  if (typeof input.speed === 'string' && (speedIds as readonly string[]).includes(input.speed)) set.speed = input.speed;
  if (typeof input.channelName === 'string') {
    const raw = input.channelName.trim();
    if (raw.length < 2) throw new Error('Enter your channel name (2–24 characters).');
    set.channelName = brandName(raw);
  }
  await UserPreferences.updateOne({ userId }, { $set: set, $setOnInsert: { userId } }, { upsert: true });
  return preferencesOf(userId, admin);
}

/** The signed-in account's channel name (from its preferences). */
export async function channelFor(res: { locals: Record<string, any> }) {
  return (await preferencesOf(String(res.locals.studioUserId), !!res.locals.studioOwner)).channelName;
}
