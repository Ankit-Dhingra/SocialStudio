import mongoose, { Schema } from 'mongoose';

const schema = new Schema({
  clerkUserId: { type: String, required: true, immutable: true, unique: true },
  email: { type: String, required: true },
  mobile: { type: String, default: null },
  firstName: { type: String, default: null },
  lastName: { type: String, default: null },
  isActive: { type: Boolean, required: true },
}, { timestamps: true, versionKey: false });

export const StudioUser = mongoose.model('User', schema);

export async function connectAccounts(uri: string) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await StudioUser.init();
}

export class VerifiedEmailRequired extends Error {}
