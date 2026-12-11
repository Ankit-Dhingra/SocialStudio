import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { lstat, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { studioAuthConfig } from '../../src/modules/accounts/auth.js';
import { connectAccounts, StudioUser } from '../../src/modules/accounts/users.js';
import { sessionIdPattern } from '../../src/modules/pipeline/session-owner.js';
import type { ScriptSession } from '../../src/modules/ai-script/master-script-service.js';

const apply = process.argv.includes('--apply');
const config = studioAuthConfig(process.env);
if (!config.ownerEmail || !config.ownerClerkUserId) throw new Error('Set OWNER_EMAIL and the verified OWNER_CLERK_USER_ID.');

try {
  await connectAccounts(config.mongodbUri);
  const owner = await StudioUser.findOne({ clerkUserId: config.ownerClerkUserId, email: config.ownerEmail, isActive: true })
    .orFail(new Error('The pinned owner must sign in and open Studio first.'));
  const userId = String(owner._id);
  const sessionsDir = path.resolve('media/sessions');
  let assigned = 0;
  let alreadyAssigned = 0;
  for (const entry of await readdir(sessionsDir, { withFileTypes: true })) {
    const id = path.basename(entry.name, '.json');
    if (!entry.isFile() || path.extname(entry.name) !== '.json' || !sessionIdPattern.test(id)) continue;
    const file = path.join(sessionsDir, entry.name);
    const source = await readFile(file, 'utf8');
    const session: ScriptSession = JSON.parse(source);
    const prefix = `/media/runs/${id}/`;
    const mediaUrl = session.renderState?.mediaUrl;
    if (session.id !== id || !mediaUrl?.startsWith(prefix)) continue;
    const filename = mediaUrl.slice(prefix.length);
    if (!/^final-[a-z0-9_-]+\.mp4$/i.test(filename)) continue;
    const media = await lstat(path.resolve('media/runs', id, filename)).catch(error => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (!media?.isFile()) continue;
    if (session.userId) {
      if (session.userId === userId) alreadyAssigned++;
      continue;
    }
    console.log(`${apply ? 'Assigning' : 'Would assign'} ${id} — ${session.topic}`);
    if (apply) {
      const temporary = `${file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify({ ...session, userId }, null, 2) + '\n', { flag: 'wx' });
        if (await readFile(file, 'utf8') !== source) throw new Error(`Session ${id} changed during the assignment. Retry with the API stopped.`);
        await rename(temporary, file);
      } finally {
        await rm(temporary, { force: true });
      }
    }
    assigned++;
  }
  console.log(`${assigned} reel(s) ${apply ? 'assigned' : 'ready to assign'}, ${alreadyAssigned} already assigned.`);
} finally {
  await mongoose.disconnect();
}
