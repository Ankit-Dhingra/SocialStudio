import mongoose, { Schema } from 'mongoose';

const schema = new Schema({
  clerkUserId: { type: String, required: true, immutable: true, unique: true },
  email: { type: String, required: true },
  mobile: { type: String, default: null },
  firstName: { type: String, default: null },
  lastName: { type: String, default: null },
  /** Credits left; changed only together with a credit_ledger line (see credits.ts). */
  credits: { type: Number, default: 0, min: 0 },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  isActive: { type: Boolean, required: true },
}, { timestamps: true, versionKey: false });

export const StudioUser = mongoose.model('User', schema);

export async function connectAccounts(uri: string) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await StudioUser.init();
}

export class VerifiedEmailRequired extends Error {}
