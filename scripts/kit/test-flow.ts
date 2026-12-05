// Exercise the dashboard's Stage 3 flow on a saved session without HTTP/auth.
// Usage:
//   npx tsx scripts/kit/test-flow.ts --session media/sessions/<id>.json --auto                     (automatic director)
//   npx tsx scripts/kit/test-flow.ts --session media/sessions/<id>.json --spec <reel.json>         (manual JSON)
//   add --image <file> to use a local story image for every asset (otherwise Cloudflare), --render for the full MP4,
//   --prompt to print the manual director prompt.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import type { ScriptSession } from '../../src/modules/ai-script/master-script-service.js';
import { assetPrompts, manualDirectorPrompt, runAutomaticDirector } from '../../src/modules/kit/director.js';
import { KitCueError } from '../../src/modules/kit/resolve.js';
import type { ReelSpec } from '../../src/modules/kit/reel-spec.js';
import { generateKitAsset, missingAssets, renderKitReel, renderKitStills, resolveForSession, saveKitAsset, strippedJson } from '../../src/modules/kit/session-kit.js';

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const sessionFile = arg('session');
if (!sessionFile) throw new Error('Pass --session <file>.');
const session = JSON.parse(fs.readFileSync(sessionFile, 'utf8')) as ScriptSession;
const out = path.resolve('output/kit-test', path.basename(sessionFile, '.json'));
fs.mkdirSync(out, { recursive: true });
console.log(`Reel: ${session.storyboard.title} · ${session.storyboard.scenes.length} scenes`);

if (process.argv.includes('--prompt')) {
  fs.writeFileSync(path.join(out, 'director-prompt-full.md'), manualDirectorPrompt(session, { withGuide: true }));
  fs.writeFileSync(path.join(out, 'director-prompt-short.md'), manualDirectorPrompt(session, { withGuide: false }));
  console.log('Prompts written to', out);
}

let spec: ReelSpec;
if (process.argv.includes('--auto')) {
  const started = Date.now();
  const result = await runAutomaticDirector(session, p => console.log(`  … ${p.message}`));
  spec = result.spec;
  console.log(`Director ${result.model} finished in ${((Date.now() - started) / 1000).toFixed(0)}s; issues: ${result.issues.length ? result.issues.join(' | ') : 'none'}`);
  fs.writeFileSync(path.join(out, 'spec.auto.json'), JSON.stringify(spec, null, 2));
} else {
  const file = arg('spec');
  if (!file) process.exit(0);
  spec = strippedJson(fs.readFileSync(file, 'utf8')) as ReelSpec;
}
try {
  const reel = resolveForSession(session, spec);
  console.log(`Spec valid: ${reel.shots.length} shots → ${reel.shots.map(s => s.scene.kind).join(', ')}`);
} catch (error) {
  if (error instanceof KitCueError) { console.error(error.message); process.exit(2); }
  throw error;
}

session.kitVisuals = { source: 'manual', spec, assets: {}, updatedAt: Date.now() };
for (const item of assetPrompts(spec)) console.log(`Image "${item.id}": ${item.scene}`);
const image = arg('image');
for (const id of missingAssets(session.kitVisuals)) {
  if (image) await saveKitAsset(session, id, fs.readFileSync(image), 'upload');
  else await generateKitAsset(session, id);
}
const stills = await renderKitStills(session);
console.log(`Stills (${stills.length}):`, stills.map(s => `remotion/public${s.url}`).join('\n  '));
fs.writeFileSync(path.join(out, 'stills.json'), JSON.stringify(stills, null, 1));
if (process.argv.includes('--render')) {
  const target = path.join(out, 'reel.mp4');
  const result = await renderKitReel(session, target, p => { if (p % 10 === 0) process.stdout.write(`${p}% `); });
  console.log(`\nRendered ${target} · ${result.durationSec.toFixed(1)}s`);
}
