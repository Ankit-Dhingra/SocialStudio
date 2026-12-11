// Renders the inspection stills of one reel plan in every theme and joins them into one sheet per theme.
// Usage: npx tsx scripts/samples/genre-theme-stills.ts --spec <plan.reel.json> --session <session.json> --out <dir> [--themes dark,light]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveReel, segmentsFromSession } from '../../src/modules/kit/resolve.js';
import { stillFrames } from '../../src/modules/kit/session-kit.js';

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const spec = arg('spec')!; const session = arg('session')!; const out = arg('out')!;
const themes = (arg('themes') ?? 'dark,light,cartoon,whiteboard').split(',');
const reel = resolveReel(JSON.parse(fs.readFileSync(spec, 'utf8')), segmentsFromSession(JSON.parse(fs.readFileSync(session, 'utf8'))));
const frames = stillFrames(reel).map(target => target.frame);
console.log(`${frames.length} stills: ${frames.join(',')}`);
for (const theme of themes) {
  const dir = path.join(out, theme);
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/kit/render-reel.ts', '--spec', spec, '--session', session, '--out', dir, `--theme=${theme}`, '--stills', frames.join(',')], { stdio: 'inherit' });
  const files = fs.readdirSync(path.join(dir, 'frames')).sort().map(file => path.join(dir, 'frames', file));
  execFileSync('python', ['-c', `import sys
from PIL import Image
ims=[Image.open(f).resize((360,640)) for f in sys.argv[2:]]
cols=min(6,len(ims)); rows=(len(ims)+cols-1)//cols
s=Image.new("RGB",(cols*360,rows*640),"white")
for k,i in enumerate(ims): s.paste(i,((k%cols)*360,(k//cols)*640))
s.save(sys.argv[1],quality=85)`, path.join(out, `${theme}-sheet.jpg`), ...files]);
}
console.log('sheets in', out);
