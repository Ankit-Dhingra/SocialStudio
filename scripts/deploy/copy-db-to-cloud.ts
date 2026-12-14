// Copy the local database to the hosted one (MongoDB Atlas) before going live.
//
//   1. Put two temporary lines in .env:
//        TARGET_MONGODB_URI=mongodb+srv://…/dycstudio_production?retryWrites=true&w=majority
//        TARGET_INSTAGRAM_TOKEN_KEY=<the same INSTAGRAM_TOKEN_KEY you gave Render>
//   2. Start the local MongoDB, then: npx tsx scripts/deploy/copy-db-to-cloud.ts          (dry run: counts only)
//                                     npx tsx scripts/deploy/copy-db-to-cloud.ts --apply
//   3. Delete the two TARGET_ lines from .env.
//
// Copies every collection with its indexes. Saved Instagram logins are re-encrypted from the local key to the
// production key, so they stay connected. Stops if the target database already has collections.
// Prints names and counts only, never values.
import 'dotenv/config';
import { MongoClient } from 'mongodb';
import { openToken, sealToken, tokenKey } from '../../src/modules/instagram/token-box.js';

const apply = process.argv.includes('--apply');
// --local-target: only for testing this script against a second local database.
const localTarget = process.argv.includes('--local-target');
const sourceUri = process.env.MONGODB_URI?.trim();
const targetUri = process.env.TARGET_MONGODB_URI?.trim();
const targetKeyText = process.env.TARGET_INSTAGRAM_TOKEN_KEY?.trim();

if (!sourceUri || !targetUri) throw new Error('Set MONGODB_URI (local) and TARGET_MONGODB_URI (Atlas) in .env.');
if (!localTarget && !targetUri.startsWith('mongodb+srv://') && !/[?&](tls|ssl)=true/i.test(targetUri)) throw new Error('TARGET_MONGODB_URI must use TLS (Atlas gives a mongodb+srv:// address).');
const dbName = (uri: string) => new URL(uri.replace(/^mongodb(\+srv)?:/, 'http:')).pathname.replace(/^\//, '');
const sourceDb = dbName(sourceUri), targetDb = dbName(targetUri);
if (!sourceDb || !targetDb) throw new Error('Both addresses need a database name after the host, e.g. …mongodb.net/dycstudio_production');
if (!targetKeyText) throw new Error('Set TARGET_INSTAGRAM_TOKEN_KEY to the production INSTAGRAM_TOKEN_KEY.');

const localKey = tokenKey({ ...process.env, NODE_ENV: 'development' });
const targetKey = tokenKey({ INSTAGRAM_TOKEN_KEY: targetKeyText, NODE_ENV: 'production' } as NodeJS.ProcessEnv);

const source = new MongoClient(sourceUri.includes('directConnection') ? sourceUri : `${sourceUri}${sourceUri.includes('?') ? '&' : '?'}directConnection=true`);
const target = new MongoClient(localTarget && !targetUri.includes('directConnection') ? `${targetUri}${targetUri.includes('?') ? '&' : '?'}directConnection=true` : targetUri);
await source.connect();
await target.connect();
try {
  const from = source.db(sourceDb), to = target.db(targetDb);
  console.log(`${apply ? 'Copying' : 'Dry run:'} ${sourceDb} (local) → ${targetDb} (hosted)`);
  if ((await to.listCollections().toArray()).length) throw new Error(`${targetDb} already has collections. Use an empty database.`);

  const collections = (await from.listCollections({ type: 'collection' }).toArray()).filter(c => !c.name.startsWith('system.'));
  let total = 0;
  for (const { name, options } of collections as Array<{ name: string; options?: Record<string, unknown> }>) {
    let docs = await from.collection(name).find().toArray();
    const indexes = (await from.collection(name).indexes()).filter(i => i.name !== '_id_');
    if (name === 'instagram_accounts') {
      docs = docs.map(doc => {
        const token = openToken(String(doc.tokenBox), localKey);
        const box = sealToken(token, targetKey);
        if (openToken(box, targetKey) !== token) throw new Error('Instagram token re-encryption check failed.');
        return { ...doc, tokenBox: box };
      });
    }
    if (apply) {
      await to.createCollection(name, options);
      if (docs.length) await to.collection(name).insertMany(docs, { ordered: true });
      for (const { v: _v, ns: _ns, key, ...rest } of indexes as Array<Record<string, any>>) await to.collection(name).createIndex(key, rest);
      const copied = await to.collection(name).countDocuments();
      if (copied !== docs.length) throw new Error(`${name}: copied ${copied} of ${docs.length}`);
    }
    total += docs.length;
    console.log(`  ${name}: ${docs.length} documents, ${indexes.length} indexes${name === 'instagram_accounts' && docs.length ? ' (logins re-encrypted for production)' : ''}`);
  }
  const settings = await from.collection('payment_settings').findOne({}, { projection: { mode: 1 } });
  console.log(`${collections.length} collections, ${total} documents${apply ? ' copied' : ' would be copied (add --apply)'}.`);
  console.log(`Payment mode saved in Admin → Payments: ${settings?.mode ?? 'follows CASHFREE_MODE'} (switch it to Live in admin after the live test).`);
} finally {
  await source.close();
  await target.close();
}
