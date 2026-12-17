// Makes the look-preview pictures on Preferences and Create reel (dashboard/public/looks/<theme>-<n>.jpg).
// Renders one finished local reel in every look and keeps the same scenes for each, so the looks compare like for like.
// Run: npx tsx scripts/make-look-previews.ts <sessionId> (local MongoDB running; the reel's files are fetched from storage).
import '../src/bootstrap/runtime-env.js';
import fs from 'node:fs';
import path from 'node:path';
import { connectAccounts } from '../src/modules/accounts/users.js';
import { initReelStorage, readStoredReel, restoreRenderInputs } from '../src/modules/storage/reel-store.js';
import { masterScriptService } from '../src/modules/ai-script/master-script-service.js';
import { renderKitStills } from '../src/modules/kit/session-kit.js';
import { themeIds } from '../src/modules/kit/themes.js';
import mongoose from 'mongoose';

const id = process.argv[2];
const wanted = (process.argv[3] ?? 'story,compare,stat').split(',');
if (!id) throw new Error('Give the session id of a finished reel.');
await connectAccounts(process.env.MONGODB_URI!);
await initReelStorage();
const record: any = await mongoose.connection.db!.collection('videos').findOne({ _id: id as any });
if (!record?.session) throw new Error(`No reel ${id}.`);
const stored = await readStoredReel(record.userId, id);
masterScriptService.setRestoredSession(stored!.session);
const session: any = masterScriptService.getSession(id);
await restoreRenderInputs(session);
const out = path.resolve('dashboard/public/looks');
fs.mkdirSync(out, { recursive: true });
for (const theme of themeIds) {
  const stills = await renderKitStills({ ...session, theme });
  const picked = wanted.map(kind => stills.find(still => still.kind === kind)).filter(Boolean) as typeof stills;
  picked.forEach((still, index) => {
    const from = path.resolve('remotion/public', still.url.replace(/^\//, ''));
    fs.copyFileSync(from, path.join(out, `${theme}-${index + 1}.jpg`));
  });
  console.log(theme, picked.map(still => still.label).join(', '), '| all:', stills.map(still => still.kind).join(' '));
}
await mongoose.disconnect();
