// Runs the automatic director on a session and saves the plan, with stand-in images so it can be rendered without image generation.
// Usage: npx tsx scripts/samples/auto-plan.ts <session.json> <genre> <out.reel.json>
import 'dotenv/config';
import fs from 'node:fs';
import { runAutomaticDirector } from '../../src/modules/kit/director.js';

const [sessionFile, genre, out] = process.argv.slice(2);
const session = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
session.genre = genre;
const started = Date.now();
const { spec, model, issues } = await runAutomaticDirector(session, () => {});
const standIns = ['samples/story-images/klein/1-hook.jpg', 'samples/story-images/klein/2-friends.jpg', 'samples/story-images/klein/3-payoff.jpg'];
spec.assets.forEach((asset, i) => { (asset as any).file = asset.role === 'character' ? 'samples/story-images/klein/0-character.jpg' : standIns[i % standIns.length]; });
fs.writeFileSync(out, JSON.stringify(spec, null, 1));
const kinds = spec.beats.map(beat => beat.shots.map(shot => shot.scene.kind).join('+'));
const story = spec.beats.flatMap(beat => beat.shots.map(shot => shot.scene)).filter((scene: any) => scene.kind === 'story') as any[];
console.log(`${genre}: ${model} in ${Math.round((Date.now() - started) / 1000)}s · beats ${kinds.join(' → ')}`);
console.log(`  assets: ${spec.assets.map(a => `${a.id}${a.role ? `(${a.role})` : ''}${a.reference ? `<-${a.reference}` : ''}`).join(', ')}`);
console.log(`  story poses: ${story.map(s => (s.poses?.length ?? 0) + (s.fx ? ` fx=${s.fx}` : '')).join(' | ')} · issues: ${issues.length ? issues.join(' / ') : 'none'}`);
