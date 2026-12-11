// Turns the hand-drawn storybook samples into a motion-comic SIP reel, saved in samples/motion-comic-storybook.
// Run after: STORY_STYLE=storybook npx tsx --env-file=.env scripts/samples/story-images.ts klein
// Usage: npx tsx scripts/samples/storybook-reel.ts [--check]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const images = process.env.IMAGES_DIR ?? 'samples/story-images/klein-storybook';
const out = 'samples/motion-comic-storybook';
const check = process.argv.includes('--check');
const file = (name: string) => path.join(images, `${name}.jpg`).replaceAll('\\', '/');
const needed = ['0-character', '1-wide', '1b-wide-laugh', '1c-wide-phone', '2-medium', '3-closeup', '4-payoff'];
const missing = needed.filter(name => !fs.existsSync(file(name)));
if (missing.length) throw new Error(`Missing images in ${images}: ${missing.join(', ')}. Generate them first.`);

const spec = JSON.parse(fs.readFileSync('output/theme-test/finance-genre.reel.json', 'utf8'));
spec.assets = [
  { id: 'rahul-sheet', role: 'character', prompt: 'Rahul: 26, slim, short neat black hair, light stubble, mustard-yellow hoodie.', file: file('0-character') },
  { id: 'chai-wide', reference: 'rahul-sheet', prompt: 'Wide shot: Rahul and three friends on a bench at a chai stall, evening.', file: file('1-wide') },
  { id: 'chai-laugh', reference: 'chai-wide', prompt: 'Same shot: the friends laugh, Rahul sips his chai calmly.', file: file('1b-wide-laugh') },
  { id: 'chai-phone', reference: 'chai-wide', prompt: 'Same shot: Rahul lifts his phone and shows his friends.', file: file('1c-wide-phone') },
  { id: 'chai-medium', reference: 'rahul-sheet', prompt: 'Medium shot: Rahul explains with his phone, friends react.', file: file('2-medium') },
  { id: 'phone-close', reference: 'rahul-sheet', prompt: 'Close-up over the shoulder of Rahul holding his phone.', file: file('3-closeup') },
  { id: 'payoff', reference: 'rahul-sheet', prompt: 'Rahul at 46 on a rooftop at sunset beside a jar of gold coins.', file: file('4-payoff') },
];
// Hook narration (scene 0): 0 Rahul · 5 sirf 5000 · 10 dost hanste hain · 17 lekin 20 saal baad · 22 karib 50 lakh · 26 sakte · 28 kaise?
const hook = spec.beats[0].shots[0].scene;
Object.assign(hook, {
  image: 'chai-wide', focus: { x: 0.5, y: 0.55 }, grade: 'day', move: 'push', fx: ['steam'],
  poses: [
    { image: 'chai-phone', at: '0@5', focus: { x: 0.5, y: 0.5 }, move: 'still', fx: ['steam'] },
    { image: 'chai-laugh', at: '0@10', focus: { x: 0.5, y: 0.5 }, move: 'push', fx: ['steam'] },
    { image: 'chai-medium', at: '0@17', focus: { x: 0.5, y: 0.5 }, move: 'pan-right' },
    { image: 'phone-close', at: '0@22', focus: { x: 0.5, y: 0.5 }, move: 'push', fx: ['dust'] },
  ],
  zoomAt: '0@26',
});
const payoff = spec.beats[4].shots[0].scene;
Object.assign(payoff, { image: 'payoff', focus: { x: 0.35, y: 0.7 }, grade: 'warm', move: 'pull', fx: ['sparkle', 'dust'] });

fs.mkdirSync(out, { recursive: true });
const plan = path.join(out, 'sip-storybook.reel.json');
fs.writeFileSync(plan, JSON.stringify(spec, null, 1));
const run = (args: string[]) => execFileSync(process.execPath, ['--import', 'tsx', ...args], { stdio: 'inherit' });
run(['scripts/kit/render-reel.ts', '--spec', plan, '--session', 'output/finance-demo/session.json', ...(check ? ['--check'] : ['--out', path.join(out, 'render'), '--theme=cartoon'])]);
if (check) process.exit(0);

const video = path.join(out, 'sip-storybook-motion-comic.mp4');
fs.renameSync(path.join(out, 'render', 'reel.mp4'), video);
fs.rmSync(path.join(out, 'render'), { recursive: true, force: true });
// A strip of frames across the hook (same idea as the reference screenshot).
const ffmpeg = 'node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe';
const times = [0.5, 2.5, 4.5, 6.5, 8.0, 38.0];
const frames = times.map((t, i) => { const f = path.join(out, `frame-${i}.jpg`); execFileSync(ffmpeg, ['-v', 'error', '-y', '-ss', String(t), '-i', video, '-frames:v', '1', '-vf', 'scale=360:-1', f]); return f; });
// Remotion's ffmpeg has no hstack filter, so Python (Pillow) joins the frames.
execFileSync('python', ['-c', 'import sys; from PIL import Image; ims=[Image.open(f) for f in sys.argv[2:]]; s=Image.new("RGB",(sum(i.width for i in ims),ims[0].height)); x=0\nfor i in ims: s.paste(i,(x,0)); x+=i.width\ns.save(sys.argv[1],quality=88)',
  path.join(out, 'frames-strip.jpg'), ...frames]);
frames.forEach(f => fs.rmSync(f));
console.log(`Saved ${video} and ${path.join(out, 'frames-strip.jpg')}`);
