// Audit log: every change made from admin (credits, sales, prices, banner…) is saved with its before/after values.
import type { Request, Response } from 'express';
import mongoose, { Schema } from 'mongoose';

const schema = new Schema({
  /** For example "credits.give", "plan.update". */
  action: { type: String, required: true, index: true, immutable: true },
  targetType: { type: String, default: null, immutable: true },
  targetId: { type: String, default: null, index: true, immutable: true },
  details: { type: Schema.Types.Mixed, default: null, immutable: true },
  /** The admin's account id and address. */
  by: { type: String, required: true, immutable: true },
  ip: { type: String, default: null, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false, collection: 'admin_audit' });
schema.index({ createdAt: -1 });

export const AdminAudit = mongoose.models.AdminAudit ?? mongoose.model('AdminAudit', schema);

export async function logAdmin(req: Request, res: Response, action: string,
  target?: { type: string; id: string }, details?: Record<string, unknown>) {
  await AdminAudit.create({
    action, targetType: target?.type ?? null, targetId: target?.id ?? null, details: details ?? null,
    by: String(res.locals.studioUserId), ip: req.ip ?? null,
  });
}
