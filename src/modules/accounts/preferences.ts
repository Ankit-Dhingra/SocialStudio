import mongoose, { Schema } from 'mongoose';
import { genreIds, defaultGenre, type GenreId } from '../kit/genres.js';
import { themeIds, defaultTheme, type ThemeId } from '../kit/themes.js';
import { brandName } from '../ai-script/script-prompts.js';

// Each user's defaults for a new reel: genre, theme and channel name. Create reel starts with these selected.

const schema = new Schema({
  userId: { type: String, required: true, unique: true, immutable: true },
  genre: { type: String, enum: genreIds, default: defaultGenre },
  theme: { type: String, enum: themeIds, default: defaultTheme },
  /** Spoken in each reel's follow line and shown in its header. */
  channelName: { type: String, default: null, maxlength: 24 },
}, { timestamps: true, versionKey: false, collection: 'user_preferences' });

export const UserPreferences = mongoose.model('UserPreferences', schema);

export interface Preferences { genre: GenreId; theme: ThemeId; channelName: string | null }

/** The user's saved preferences, or the defaults (admin's channel defaults to Behind The Tech). */
export async function preferencesOf(userId: string, admin = false): Promise<Preferences> {
  const saved = await UserPreferences.findOne({ userId }).lean();
  return {
    genre: (saved?.genre as GenreId) ?? defaultGenre,
    theme: (saved?.theme as ThemeId) ?? defaultTheme,
    channelName: saved?.channelName || (admin ? 'Behind The Tech' : null),
  };
}

/** Saves the given fields (unknown values are ignored). Returns the saved preferences. */
export async function savePreferences(userId: string, input: Record<string, unknown>, admin = false) {
  const set: Record<string, string> = {};
  if (typeof input.genre === 'string' && (genreIds as readonly string[]).includes(input.genre)) set.genre = input.genre;
  if (typeof input.theme === 'string' && (themeIds as readonly string[]).includes(input.theme)) set.theme = input.theme;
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
