import mongoose, { Schema } from 'mongoose';
import { indianMobile } from '../payments/cashfree.js';
import { StudioUser } from './users.js';

// One unique Indian mobile number per user, stored in `user_phones` so Clerk profile syncs never overwrite it
// and two accounts cannot claim the same mobile number.
const userPhoneSchema = new Schema({
  userId: { type: String, required: true, unique: true, immutable: true },
  phone: { type: String, required: true, unique: true },
  verified: { type: Boolean, default: false },
}, { timestamps: true, versionKey: false, collection: 'user_phones' });

export const UserPhone = mongoose.models.UserPhone ?? mongoose.model('UserPhone', userPhoneSchema);

export async function prepareUserPhones() {
  await UserPhone.createIndexes();
}

export class InvalidPhoneError extends Error {}
export class PhoneInUseError extends Error {}

const DUMMY_RUNS = new Set(['9876543210', '6789012345', '7654321098', '8765432109', '9012345678']);

/** Cleans an Indian mobile number to 10 digits and rejects obviously fake patterns (all identical digits, sequential dummy runs). */
export function saneIndianMobile(value: unknown): string | null {
  const digits = indianMobile(value);
  if (!digits) return null;
  if (/^(\d)\1{9}$/.test(digits)) return null;
  if (DUMMY_RUNS.has(digits)) return null;
  return digits;
}

/** Returns the user's saved 10-digit mobile number from `user_phones`, or null. */
export async function savedPhoneOf(userId: string): Promise<string | null> {
  const row = await UserPhone.findOne({ userId }, { phone: 1 }).lean<{ phone?: string }>();
  return row?.phone ?? null;
}

const isDuplicate = (error: unknown) => !!error && typeof error === 'object' && 'code' in error && (error as any).code === 11000;

/** Validates and saves a unique 10-digit Indian mobile number for `userId` in `user_phones`. */
export async function saveUserPhone(userId: string, rawPhone: unknown): Promise<string> {
  const phone = saneIndianMobile(rawPhone);
  if (!phone) throw new InvalidPhoneError('Enter a valid 10-digit Indian mobile number.');

  const existingOwner = await UserPhone.findOne({ phone }, { userId: 1 }).lean<{ userId: string }>();
  if (existingOwner && existingOwner.userId !== userId) {
    throw new PhoneInUseError('This mobile number is already in use.');
  }

  // Also ensure another user hasn't already verified this number on their Clerk account.
  const clerkOwnerFilter: Record<string, unknown> = { mobile: { $in: [phone, `+91${phone}`, `91${phone}`, `0${phone}`] } };
  if (mongoose.isValidObjectId(userId)) clerkOwnerFilter._id = { $ne: new mongoose.Types.ObjectId(userId) };
  const clerkOwner = await StudioUser.findOne(clerkOwnerFilter, { _id: 1 }).lean();
  if (clerkOwner) throw new PhoneInUseError('This mobile number is already in use.');

  try {
    await UserPhone.findOneAndUpdate(
      { userId },
      { $set: { phone }, $setOnInsert: { userId, verified: false } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
  } catch (error) {
    if (isDuplicate(error)) throw new PhoneInUseError('This mobile number is already in use.');
    throw error;
  }
  return phone;
}
