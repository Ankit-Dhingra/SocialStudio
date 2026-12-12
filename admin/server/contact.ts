// Contact us: messages from the public contact page. Filter by status and topic, search, and mark answered or new.
import { Types } from 'mongoose';
import { z } from 'zod';
import { StudioUser } from '../../src/modules/accounts/users.js';
import { ContactMessage, contactTopics } from '../../src/modules/contact/contact.routes.js';
import { AdminInputError } from './users.js';

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const contactQuery = z.object({
  status: z.enum(['all', 'new', 'answered']).optional().default('new'),
  topic: z.enum(['all', ...contactTopics]).optional().default('all'),
  q: z.string().trim().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});

export async function listMessages(query: z.infer<typeof contactQuery>, pageSize = 30) {
  const filter: Record<string, unknown> = {};
  if (query.status !== 'all') filter.status = query.status;
  if (query.topic !== 'all') filter.topic = query.topic;
  if (query.q) {
    const words = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: words }, { email: words }, { message: words }];
  }
  const [total, messages, counts] = await Promise.all([
    ContactMessage.countDocuments(filter),
    ContactMessage.find(filter).sort({ createdAt: -1 }).skip((query.page - 1) * pageSize).limit(pageSize).lean(),
    ContactMessage.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  // Senders who have a SocialStudio account (same email), so a message can open their user page.
  const emails = [...new Set(messages.map((m: any) => String(m.email).toLowerCase()))];
  const users = new Map((await StudioUser.find({ email: { $in: emails } }, { email: 1 }).lean()).map(user => [user.email, String(user._id)]));
  const byStatus = Object.fromEntries(counts.map((row: any) => [row._id, row.count]));
  return {
    total, page: query.page, pages: Math.max(1, Math.ceil(total / pageSize)), topics: contactTopics,
    counts: { new: byStatus.new ?? 0, answered: byStatus.answered ?? 0 },
    messages: messages.map((m: any) => ({
      id: String(m._id), name: m.name, email: m.email, topic: m.topic, message: m.message, status: m.status,
      createdAt: m.createdAt, answeredAt: m.answeredAt ?? null, userId: users.get(String(m.email).toLowerCase()) ?? null,
    })),
  };
}

export async function setMessageStatus(id: string, status: 'new' | 'answered') {
  if (!Types.ObjectId.isValid(id)) throw new AdminInputError('Message not found.');
  const message = await ContactMessage.findByIdAndUpdate(id, { $set: { status, answeredAt: status === 'answered' ? new Date() : null } }, { returnDocument: 'after' }).lean();
  if (!message) throw new AdminInputError('Message not found.');
  return { email: (message as any).email as string, topic: (message as any).topic as string };
}
