// Scene gallery: draws every scene kind at its smallest and largest allowed item count, in every look, without any AI or voice call.
// Each still is the scene's end state, so layout gaps, overflow and unreadable text show up side by side.
//
//   npx tsx scripts/qa/scene-gallery.ts                 all looks
//   npx tsx scripts/qa/scene-gallery.ts --theme whiteboard
//   npx tsx scripts/qa/scene-gallery.ts --only timeline,cards
//
// Output: output/qa/gallery/<theme>/<nn>-<case>.jpg
import '../../src/bootstrap/runtime-env.js';
import fs from 'node:fs';
import path from 'node:path';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { resolveReel, type NarrationSegment } from '../../src/modules/kit/resolve.js';
import { kitBundle } from '../../src/modules/kit/session-kit.js';
import { themeIds } from '../../src/modules/kit/themes.js';
import { getRenderingConfig } from '../../src/modules/render/video-renderer.js';

const WORDS = 40;
const FRAMES_PER_WORD = 8;
const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const themes = arg('--theme') ? [arg('--theme')!] : [...themeIds];
const only = arg('--only')?.split(',');

/** Spreads cues over a scene's words so every item has appeared by the end. */
const at = (scene: number, i: number, n: number) => `${scene}@${Math.min(WORDS - 8, Math.round((i + 1) * (WORDS - 10) / (n + 1)))}`;
const tones = ['cyan', 'purple', 'green', 'amber', 'red'] as const;
const icons = ['wallet', 'landmark', 'smartphone', 'server', 'shield-check', 'clock'];

type Case = { name: string; scene: (s: number) => any };
const cases: Case[] = [
  { name: 'phone-steps-1', scene: s => ({ kind: 'phone', title: { kicker: 'THE FIX', text: 'UPI transfer' }, app: { name: 'UPI' },
    screen: { type: 'steps', items: [{ label: 'Aman – SBI', icon: 'user', tag: 'SBI', tone: 'cyan', at: at(s, 0, 1) }] } }) },
  { name: 'phone-steps-5', scene: s => ({ kind: 'phone', title: { text: 'UPI transfer' }, app: { name: 'UPI' },
    screen: { type: 'steps', items: Array.from({ length: 5 }, (_, i) => ({ label: `Step ${i + 1} label`, icon: ['user', 'bank', '🏦', 'lock', 'key'][i], tag: 'OK', tone: tones[i], at: at(s, i, 5) })),
      result: { text: 'Paid ₹50', tone: 'green', at: at(s, 4, 5) } } }) },
  { name: 'phone-chat-1', scene: s => ({ kind: 'phone', title: { text: 'Message sent' }, app: { name: 'Chat' },
    screen: { type: 'chat', items: [{ who: 'Rahul', text: 'Paisa bhej diya', time: '9:41' }] } }) },
  { name: 'cards-2', scene: s => ({ kind: 'cards', title: { text: 'Two rules' },
    items: [0, 1].map(i => ({ title: `Rule ${i + 1}: keep it short`, tone: tones[i], at: at(s, i, 2) })) }) },
  { name: 'cards-4', scene: s => ({ kind: 'cards', title: { text: 'Four rules' },
    items: [0, 1, 2, 3].map(i => ({ title: `Rule ${i + 1}: keep it short`, icon: icons[i], tone: tones[i], at: at(s, i, 4), note: 'A short note' })) }) },
  { name: 'flow-2', scene: s => ({ kind: 'flow', titles: [{ text: 'Two nodes' }],
    nodes: [{ id: 'a', kind: 'device', label: 'Phone', col: 0, row: 0 }, { id: 'b', kind: 'service', label: 'Bank server', col: 0, row: 1 }],
    links: [{ from: 'a', to: 'b' }], events: [{ type: 'packet', from: 'a', to: 'b', at: at(s, 0, 1) }] }) },
  { name: 'flow-5', scene: s => ({ kind: 'flow', titles: [{ text: 'Five nodes' }],
    nodes: [{ id: 'a', kind: 'person', label: 'You', col: 0, row: 0 }, { id: 'b', kind: 'device', label: 'Phone', col: 1, row: 0 },
      { id: 'c', kind: 'service', label: 'NPCI', col: 0, row: 1 }, { id: 'd', kind: 'store', label: 'SBI', look: 'bank', col: 1, row: 1 },
      { id: 'e', kind: 'store', label: 'HDFC', look: 'bank', col: 0, row: 2 }],
    links: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }, { from: 'c', to: 'e' }],
    events: [{ type: 'packet', from: 'b', to: 'c', at: at(s, 0, 3) }, { type: 'state', node: 'd', state: 'success', at: at(s, 1, 3) }] }) },
  { name: 'record-1', scene: s => ({ kind: 'record', title: { text: 'One field' }, header: { who: 'NETC', text: 'Toll entry' },
    fields: [{ key: 'Amount', value: '₹50', tone: 'green', at: at(s, 0, 1) }] }) },
  { name: 'record-5', scene: s => ({ kind: 'record', title: { text: 'Five fields' }, header: { who: 'NETC', text: 'Toll entry' },
    fields: Array.from({ length: 5 }, (_, i) => ({ key: `Field ${i + 1}`, value: `Value ${i + 1}`, tone: tones[i], at: at(s, i, 5) })),
    timeline: { from: '9:41:02', to: '9:41:04', at: at(s, 0, 2), endAt: at(s, 1, 2) }, note: { text: 'Saved in 2 seconds', tone: 'green', at: at(s, 1, 2) } }) },
  { name: 'window', scene: s => ({ kind: 'window', title: { text: 'Only a slice' }, store: 'Transactions', total: '10 crore', visible: 2, at: at(s, 0, 1), label: 'Today only' }) },
  { name: 'chart-2', scene: s => ({ kind: 'chart', title: { text: 'Two points' }, type: 'line', unit: '₹', suffix: ' lakh', labels: ['Y1', 'Y10'],
    series: [{ label: 'SIP', tone: 'green', values: [0.6, 11.6] }], at: at(s, 0, 2), until: at(s, 1, 2) }) },
  { name: 'chart-12', scene: s => ({ kind: 'chart', title: { text: 'Twelve points' }, type: 'bar', labels: Array.from({ length: 12 }, (_, i) => `M${i + 1}`),
    series: [{ label: 'A', tone: 'cyan', values: Array.from({ length: 12 }, (_, i) => 10 + i * 3) }, { label: 'B', tone: 'amber', values: Array.from({ length: 12 }, (_, i) => 30 - i) }],
    at: at(s, 0, 2), until: at(s, 1, 2) }) },
  { name: 'compare', scene: s => ({ kind: 'compare', title: { text: 'A vs B' },
    left: { label: 'Normal', value: '2 ms', tone: 'green', at: at(s, 0, 2) }, right: { label: 'Slow path', value: '2 s', tone: 'red', at: at(s, 1, 2) } }) },
  { name: 'stat', scene: s => ({ kind: 'stat', value: 50, prefix: '₹', label: 'Toll per car', at: at(s, 0, 2), until: at(s, 1, 2) }) },
  { name: 'timeline-2', scene: s => ({ kind: 'timeline', title: { text: 'Two dates' },
    items: [{ when: '200 BC', text: 'Roman numbers', tone: 'amber', at: at(s, 0, 2) }, { when: '628 AD', text: 'Brahmagupta', tone: 'cyan', at: at(s, 1, 2) }] }) },
  { name: 'timeline-5', scene: s => ({ kind: 'timeline', title: { text: 'Five dates' },
    items: Array.from({ length: 5 }, (_, i) => ({ when: `${500 + i * 300} AD`, text: `Event number ${i + 1}`, sub: 'A short detail line', tone: tones[i], at: at(s, i, 5) })) }) },
  { name: 'diagram-2', scene: s => ({ kind: 'diagram', title: { text: 'Two parts' }, center: { label: 'FASTag', icon: 'radio' },
    parts: [{ label: 'Antenna', tone: 'cyan', at: at(s, 0, 2) }, { label: 'Chip', tone: 'purple', at: at(s, 1, 2) }] }) },
  { name: 'diagram-6', scene: s => ({ kind: 'diagram', title: { text: 'Six parts' }, center: { label: 'FASTag', icon: 'radio' },
    parts: Array.from({ length: 6 }, (_, i) => ({ label: `Part ${i + 1}`, sub: 'Short sub', tone: tones[i % 5], at: at(s, i, 6) })) }) },
  { name: 'cta', scene: s => ({ kind: 'cta', kicker: 'SYSTEM DESIGN · REELS', line: 'Har app ke peeche ki engineering', followAt: at(s, 0, 1) }) },
].filter(item => !only || only.some(name => item.name.startsWith(name)));

const segments: NarrationSegment[] = cases.map((_, i) => ({
  start: i * WORDS * FRAMES_PER_WORD, duration: WORDS * FRAMES_PER_WORD,
  words: Array.from({ length: WORDS }, (_, k) => `word${k}`), wordFrames: Array.from({ length: WORDS }, (_, k) => k * FRAMES_PER_WORD),
}));
const brand = arg('--brand') ?? 'QA Tech Bytes';
const spec = {
  version: 'kit/1', header: { series: 'Gallery', topic: 'Layout check', brand }, assets: [],
  beats: cases.map((item, i) => ({ scenes: [i, i], shots: [{ scene: item.scene(i) }] })),
};
const reel = resolveReel(spec, segments);
const narration = segments.map(segment => ({ src: 'music/tech-ambient.wav', text: '', wordFrames: segment.wordFrames, start: segment.start, duration: segment.duration }));

const serveUrl = await kitBundle();
const { gl, browserExecutable } = getRenderingConfig();
const browser = await openBrowser('chrome', { browserExecutable, chromiumOptions: { gl, enableMultiProcessOnLinux: true, disableWebSecurity: true } });
try {
  for (const theme of themes) {
    const inputProps = { reel, images: {}, narration, logos: {}, theme };
    const composition = await selectComposition({ serveUrl, id: 'KitReel', inputProps, puppeteerInstance: browser, timeoutInMilliseconds: 120_000 });
    const dir = path.resolve('output/qa/gallery', theme);
    fs.mkdirSync(dir, { recursive: true });
    for (const [i, shot] of reel.shots.entries()) {
      const file = path.join(dir, `${String(i + 1).padStart(2, '0')}-${cases[i].name}.jpg`);
      await renderStill({ composition, serveUrl, inputProps, frame: shot.from + shot.duration - 6, output: file, imageFormat: 'jpeg', jpegQuality: 80,
        scale: 0.5, puppeteerInstance: browser, timeoutInMilliseconds: 120_000 });
    }
    console.log(`${theme}: ${reel.shots.length} stills → ${dir}`);
  }
} finally {
  await browser.close({ silent: true });
}
process.exit(0);
