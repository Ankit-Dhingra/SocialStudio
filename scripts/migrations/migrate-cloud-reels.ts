import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { connectAccounts, StudioUser } from '../../src/modules/accounts/users.js';
import { initReelStorage, readStoredReel, reelMedia, saveStoredReel } from '../../src/modules/storage/reel-store.js';
import { sessionIdPattern } from '../../src/modules/pipeline/session-owner.js';
import type { ScriptSession } from '../../src/modules/ai-script/master-script-service.js';

const commit = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI;
if (!uri || !reelMedia) throw new Error('Configure MongoDB and private Cloudinary storage in the root environment.');

try {
  await connectAccounts(uri);
  const sessions: ScriptSession[] = [];
  const owners = new Set((await StudioUser.find({ isActive: true }).select('_id').lean()).map(user => String(user._id)));
  for (const entry of await readdir('media/sessions', { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const session: ScriptSession = JSON.parse(await readFile(`media/sessions/${entry.name}`, 'utf8'));
    if (entry.name !== `${session.id}.json` || !sessionIdPattern.test(session.id) || !session.userId || !owners.has(session.userId)) continue;
    if (session.job?.status === 'running' || session.renderState?.status === 'rendering') {
      throw new Error('Wait for active local work to finish before migrating.');
    }
    sessions.push(session);
  }
  if (commit) await initReelStorage();
  let migrated = 0;
  let verifiedExports = 0;
  for (const session of sessions) {
    const existing = await readStoredReel(session.userId!, session.id);
    if (!commit) continue;
    await saveStoredReel(existing?.session ?? session, reelMedia, true);
    if (!existing) migrated++;
    const saved = await readStoredReel(session.userId!, session.id);
    const final = saved?.media.find(asset => asset.source === saved.session.renderState?.mediaUrl?.split(/[?#]/, 1)[0]);
    if (final) {
      await reelMedia.verify(final.key);
      verifiedExports++;
    }
    console.log(`Reel ${session.id}: ${saved?.media.length ?? 0} saved media references.`);
  }
  console.log(JSON.stringify({ eligible: sessions.length, migrated, verifiedExports }));
} finally {
  await mongoose.disconnect();
}
