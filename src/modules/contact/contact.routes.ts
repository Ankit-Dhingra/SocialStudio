// "Contact us" messages from the public contact page, stored in MongoDB (`contact_messages`). Public: no sign-in.
// Spam guards: a hidden field real visitors leave empty, and a per-address limit.
import express from 'express';
import mongoose, { Schema } from 'mongoose';
import { z } from 'zod';

export const contactTopics = ['General question', 'Billing and credits', 'Instagram publishing', 'Technical problem', 'Delete my data', 'Business enquiry'] as const;

const messageSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, index: true },
  topic: { type: String, enum: contactTopics, required: true },
  message: { type: String, required: true },
  /** 'new' until someone has answered it. */
  status: { type: String, enum: ['new', 'answered'], default: 'new', index: true },
  /** When it was marked answered in admin. */
  answeredAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false, collection: 'contact_messages' });

export const ContactMessage = mongoose.models.ContactMessage ?? mongoose.model('ContactMessage', messageSchema);

export const contactInput = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(80, 'Name is too long.'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(120),
  topic: z.enum(contactTopics, { error: 'Please choose a topic.' }),
  message: z.string().trim().min(10, 'Please write at least 10 characters.').max(3000, 'Please keep it under 3,000 characters.'),
  /** Hidden field: people never fill it, bots usually do. */
  website: z.string().optional(),
});

/** At most `max` messages per address in `windowMs`. */
export function sendLimiter(max = 5, windowMs = 60 * 60_000) {
  const seen = new Map<string, number[]>();
  return (key: string, now = Date.now()) => {
    const recent = (seen.get(key) ?? []).filter(at => now - at < windowMs);
    if (recent.length >= max) { seen.set(key, recent); return false; }
    recent.push(now);
    seen.set(key, recent);
    if (seen.size > 5000) seen.delete(seen.keys().next().value!);
    return true;
  };
}

export function contactRouter({ limiter = sendLimiter() } = {}) {
  const router = express.Router();
  router.get('/topics', (_req, res) => res.json({ topics: contactTopics }));
  router.post('/', async (req, res) => {
    const parsed = contactInput.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Please check the form.' });
    const { website, ...fields } = parsed.data;
    // Bots: say thanks and store nothing.
    if (website) return res.status(201).json({ ok: true });
    if (!limiter(req.ip ?? 'unknown')) return res.status(429).json({ error: 'You have sent several messages already. Please try again in an hour.' });
    try {
      await ContactMessage.create(fields);
      return res.status(201).json({ ok: true });
    } catch (error) {
      console.error('[Contact] Could not save a message:', error);
      return res.status(500).json({ error: 'Could not send your message. Please try again in a minute.' });
    }
  });
  return router;
}
