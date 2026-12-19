// Zero-API-cost worst-case visual layout stress test across all 14 scene kinds.
// Usage: npx tsx scripts/qa/layout-stress-test.ts [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { convertCreatorScriptToStoryboard } from '../../src/modules/ai-script/custom-script-parser.js';
import { renderKitStills } from '../../src/modules/kit/session-kit.js';
import { reelSpec } from '../../src/modules/kit/reel-spec.js';
import { resolveReel, segmentsFromSession } from '../../src/modules/kit/resolve.js';

const outDir = path.resolve(process.argv[2] || 'output/qa/layout-stress');
fs.mkdirSync(outDir, { recursive: true });

// 14 minimal dummy scenes (one per stress-test beat).
const dummyNarration = Array.from({ length: 16 }, (_, i) => `One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen word${i}.`).join(' ');
const script = {
  title: 'Layout Stress Test',
  hook: 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.',
  problem: 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.',
  solution: 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.',
  tech_explained: Array.from({ length: 11 }, () => 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.').join('\n'),
  conclusion: 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.',
  cta: 'Follow Behind The Tech for more clear system design explainers.',
};
const storyboard = convertCreatorScriptToStoryboard(script, 'Layout Stress Test');
// Ensure at least 16 scenes cleanly.
while (storyboard.scenes.length < 16) {
  storyboard.scenes.push({ id: `s${storyboard.scenes.length}`, type: 'explanation', narration: dummyNarration.slice(0, 90), onScreenText: '' } as any);
}
let cursor = 0;
const timeline = {
  segments: storyboard.scenes.map((sc: any) => {
    const words = String(sc.narration ?? '').trim().split(/\s+/).filter(Boolean);
    const wordFrames = words.map((_: string, i: number) => i * 8);
    const durationInFrames = Math.max(90, words.length * 8 + 10);
    const seg = { startFrame: cursor, durationInFrames, wordFrames, audioSrc: '' };
    cursor += durationInFrames;
    return seg;
  }),
};

const stressSpecRaw = {
  version: 'kit/1',
  header: { series: 'STRESS TEST', topic: 'Worst-Case Layout', brand: 'DYC Studio' },
  assets: [
    { id: 'story', prompt: 'Wide scene of an Indian desk at night with a laptop and phone.' },
    { id: 'story-2', reference: 'story', prompt: 'Close view of the phone screen lighting up on the desk.' },
  ],
  chapters: { labels: ['Hook', 'Phone', 'Flow', 'Data'], marks: [{ index: 0, at: '1@0' }, { index: 1, at: '3@0' }, { index: 2, at: '6@0' }, { index: 3, at: '10@0' }] },
  beats: [
    { scenes: [0, 0], shots: [{ scene: { kind: 'story', image: 'story', focus: { x: 0.65, y: 0.48 }, grade: 'night', title: { text: 'Long Worst Case Title', accent: 'ALERT', at: '0@0' }, focusChip: [{ text: '✕ Failed state', tone: 'red', at: '0@2' }, { text: '✓ Recovered ok', tone: 'green', at: '0@8' }], card: { who: 'System Alert', text: 'Longest possible alert card text here', at: '0@6', highlightAt: '0@9' }, question: { text: 'Why did this happen?', accent: 'How?', at: '0@10' } } }] },
    { scenes: [1, 1], shots: [{ scene: { kind: 'phone', title: { kicker: 'PHONE SUMMARY', text: 'Two Line Wrapped Phone Summary Heading Here' }, app: { name: 'PayApp' }, screen: { type: 'summary', heroLabel: 'TRANSACTION STATUS', heroValue: 'Not shown', heroTone: 'amber', change: { to: 'Pending', tone: 'amber', at: '1@6' }, items: [{ label: 'First payment status', value: 'May still succeed', icon: 'map-pin', tone: 'amber', at: '1@2' }, { label: 'Rider availability status', value: 'May be offline', icon: 'wifi-off', tone: 'red', at: '1@4' }, { label: 'Settlement reconciliation', value: 'Batched', icon: 'layers', tone: 'cyan', at: '1@6' }], status: { text: 'Check before paying', tone: 'amber', at: '1@8' } }, notes: [{ text: 'First active bottom note stays clean', tone: 'amber', at: '1@2' }, { text: 'Second note replaces first cleanly', tone: 'cyan', at: '1@6' }] } }] },
    { scenes: [2, 2], shots: [{ scene: { kind: 'phone', title: { kicker: 'PHONE STEPS', text: 'Long Step Result Text Test' }, app: { name: 'VerifyApp' }, screen: { type: 'steps', items: [{ label: 'Check amount', icon: 'indian-rupee', tag: '₹40', tone: 'cyan', at: '2@1' }, { label: 'Enter PIN', icon: 'key-round', tag: 'Secure', tone: 'purple', at: '2@3' }, { label: 'Verify bank', icon: 'shield-check', tag: 'Verify', tone: 'green', at: '2@5' }], result: { text: 'Sent for bank verification', tone: 'green', at: '2@7' } }, notes: [{ text: 'No mid-phrase chopping on result', tone: 'green', at: '2@5' }] } }] },
    { scenes: [3, 3], shots: [{ scene: { kind: 'phone', title: { kicker: 'WITH SIDE PANEL', text: 'Device Load And Side Notes' }, app: { name: 'ChatApp' }, screen: { type: 'chat', items: [{ who: 'Alex', text: 'Message waiting offline', time: '10:00 AM' }, { who: 'Bank', text: 'OTP alert delayed', time: '10:05 AM' }] }, side: { heading: 'LOAD', at: '3@1', gauges: [{ label: 'CPU', from: 20, to: 92, at: '3@2' }, { label: 'RAM', from: 30, to: 88, at: '3@4' }], alert: { text: 'Overload', sub: 'Queue spiked rapidly', at: '3@6' } }, notes: [{ text: 'Right column note', tone: 'amber', at: '3@3' }] } }] },
    { scenes: [4, 4], shots: [{ scene: { kind: 'flow', titles: [{ kicker: 'FLOW 2-COL', text: 'Two Column Flow With Tall Store And Left Note' }], nodes: [{ id: 'a', kind: 'service', label: 'Long Service Name A', sub: 'Very detailed subtitle', icon: 'sun', col: 0, row: 0 }, { id: 'b', kind: 'service', label: 'Middle Routing Hub', sub: 'Handles routing fast', icon: 'cpu', col: 0, row: 1 }, { id: 'c', kind: 'store', label: 'Honey Jar Store', look: 'jar', col: 0, row: 2 }, { id: 'd', kind: 'service', label: 'Microbes Checking', sub: 'Needs available water', icon: 'bug', col: 1, row: 2 }], links: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }], events: [{ type: 'note', text: 'Left note routes cleanly down', tone: 'cyan', place: 'left', at: '4@1' }, { type: 'note', text: 'Second note replaces first one', tone: 'amber', place: 'bottom', at: '4@6' }, { type: 'state', node: 'b', state: 'processing', at: '4@2' }, { type: 'packet', from: 'a', to: 'b', at: '4@2', until: '4@7', label: 'Data' }] } }] },
    { scenes: [5, 5], shots: [{ scene: { kind: 'diagram', title: { kicker: 'DIAGRAM 6 PARTS', text: 'Six Wrapped Parts Around Center' }, center: { label: 'Atmosphere', sub: 'Filter for light', icon: 'globe', tone: 'cyan', at: '5@0' }, parts: [{ label: 'Longer wavelengths', sub: 'Includes red and orange', icon: 'sun', tone: 'amber', at: '5@1' }, { label: 'Air molecules', sub: 'Scatter short waves', icon: 'wind', tone: 'cyan', at: '5@2' }, { label: 'Water vapour', sub: 'Adds local haze', icon: 'droplets', tone: 'purple', at: '5@3' }, { label: 'Dust particles', sub: 'Shifts horizon tone', icon: 'sparkles', tone: 'amber', at: '5@4' }, { label: 'Direct sunlight', sub: 'Travels longer path', icon: 'sun-medium', tone: 'green', at: '5@5' }, { label: 'Scattered blue', sub: 'Leaves the beam', icon: 'cloud', tone: 'cyan', at: '5@6' }], note: { text: 'Clear of all wrapped part boxes', tone: 'green', at: '5@7' } } }] },
    { scenes: [6, 6], shots: [{ scene: { kind: 'list', title: { kicker: 'LIST 6 ITEMS', text: 'Max Six Ranked Items With Badges' }, numbered: true, items: [{ label: 'Interest counts from purchase date', sub: 'No grace period when rolled', value: '3%/mo', tone: 'red', at: '6@1' }, { label: 'Tax may apply on interest charges', sub: 'Check issuer fee schedule', value: '18%', tone: 'amber', at: '6@2' }, { label: 'New spends may lose free days', sub: 'Pay full balance to reset', value: '0d', tone: 'amber', at: '6@3' }, { label: 'Minimum payment extends debt time', sub: 'Principal drops very slowly', value: '5%', tone: 'red', at: '6@4' }, { label: 'Auto-debit prevents late fees', sub: 'Always pick full amount due', value: 'Safe', tone: 'green', at: '6@5' }, { label: 'Check monthly statement carefully', sub: 'Spot unknown charges early', value: 'Tip', tone: 'cyan', at: '6@6' }], note: { text: 'Verify your card terms', tone: 'cyan', at: '6@7' } } }] },
    { scenes: [7, 7], shots: [{ scene: { kind: 'calc', title: { kicker: 'CALC 5 STEPS', text: 'Full Five Step Math Breakdown' }, steps: [{ label: 'Principal balance', value: '₹30,000', tone: 'cyan', at: '7@1' }, { op: '×', label: 'Monthly interest', value: '3%', tone: 'purple', at: '7@2' }, { op: '→', label: 'Interest added', value: '₹900', tone: 'amber', at: '7@3' }, { op: '-', label: 'Payment made', value: '₹5,000', tone: 'green', at: '7@4' }, { op: '→', label: 'Net change', value: '-₹4,100', tone: 'red', at: '7@5' }], result: { label: 'NEW BALANCE', value: '₹25,900', sub: 'Higher than ₹25,000', tone: 'amber', at: '7@6' }, note: { text: 'Illustrative math only', tone: 'amber', at: '7@7' } } }] },
    { scenes: [8, 8], shots: [{ scene: { kind: 'cards', title: { kicker: 'CARDS 4 ITEMS', text: 'Four Principle Cards' }, items: [{ title: 'Fast routing', icon: 'route', tone: 'cyan', at: '8@1', note: 'Single shared network', doneAt: '8@2' }, { title: 'PIN verification', icon: 'shield-check', tone: 'purple', at: '8@3', note: 'Bank checks PIN safely', doneAt: '8@4' }, { title: 'Ledger updates', icon: 'book-open', tone: 'amber', at: '8@5', note: 'Instant balance change', doneAt: '8@6' }, { title: 'Batch settlement', icon: 'layers', tone: 'green', at: '8@7', note: 'Net transfer later', doneAt: '8@8' }] } }] },
    { scenes: [9, 9], shots: [{ scene: { kind: 'compare', title: { text: 'Old Way vs New Way' }, left: { label: 'Direct links', value: 'O(N²)', sub: 'Every bank to every bank', amount: 90, tone: 'red', at: '9@1' }, right: { label: 'Shared hub', value: 'O(N)', sub: 'One link per bank', amount: 25, tone: 'green', at: '9@3' }, verdict: { text: 'Much easier to scale', tone: 'green', at: '9@5' } } }] },
    { scenes: [10, 10], shots: [{ scene: { kind: 'stat', kicker: 'SCALE STAT', prefix: '₹', value: 35000, label: 'Example credit card bill', tone: 'amber', at: '10@1', context: [{ text: 'Minimum due paid: ₹5,000', tone: 'cyan', at: '10@3' }, { text: 'Remaining balance: ₹30,000', tone: 'red', at: '10@5' }, { text: 'Interest builds monthly', tone: 'amber', at: '10@7' }] } }] },
    { scenes: [11, 11], shots: [{ scene: { kind: 'record', title: { text: 'Full Record Card' }, header: { who: 'Event #42', text: 'Settlement record' }, fields: [{ key: 'eventId', value: '#42', tone: 'cyan', at: '11@1' }, { key: 'status', value: 'Pending', tone: 'amber', at: '11@2' }, { key: 'createdAt', value: 'Mon 10:00', tone: 'green', at: '11@3', lockAt: '11@5' }, { key: 'settledAt', value: 'Batch #4', tone: 'purple', at: '11@4' }, { key: 'retry', value: 'Check first', tone: 'red', at: '11@6', strikeAt: '11@7' }], timeline: { from: '10:00', to: '10:30', note: 'Batch window', at: '11@4', endAt: '11@8' }, note: { text: 'Created time stays locked', tone: 'green', at: '11@9' } } }] },
    { scenes: [12, 12], shots: [{ scene: { kind: 'timeline', title: { text: 'Five Point Timeline' }, items: [{ when: '1853', text: 'First train', sub: 'Bori Bunder to Thane', tone: 'cyan', at: '12@1' }, { when: '1854', text: 'East rail', sub: 'Howrah to Hooghly', tone: 'purple', at: '12@2' }, { when: '1856', text: 'South line', sub: 'Madras stretch opens', tone: 'green', at: '12@3' }, { when: '1925', text: 'Electric', sub: 'First electric train', tone: 'amber', at: '12@4' }, { when: '2026', text: 'High speed', sub: 'Modern corridors', tone: 'red', at: '12@5' }] } }] },
    { scenes: [13, 13], shots: [{ scene: { kind: 'chart', title: { text: 'Growth Chart' }, type: 'line', unit: '₹', suffix: 'L', labels: ['Y0', 'Y5', 'Y10', 'Y15', 'Y20'], series: [{ label: 'Invested', tone: 'amber', values: [0, 3, 6, 9, 12] }, { label: 'Value', tone: 'green', values: [0, 4, 11, 25, 50] }], at: '13@0', until: '13@8', marks: [{ index: 4, series: 1, text: '₹50L', tone: 'green', at: '13@6' }], note: { text: 'Illustrative curve', tone: 'cyan', at: '13@7' } } }] },
    { scenes: [14, 14], shots: [{ scene: { kind: 'window', title: { text: 'Viewport Window' }, store: 'Local DB', total: '1,000 rows', visible: 5, at: '14@1', label: 'Visible rows', gauge: { label: 'UI Load', from: 95, to: 18, at: '14@4' } } }] },
    { scenes: [15, 15], shots: [{ scene: { kind: 'cta', kicker: 'SYSTEM DESIGN · REELS', line: 'Follow for more clear explainers', followAt: '15@4' } }] },
  ],
};

const parsed = reelSpec.parse(stressSpecRaw);
const existingDir = path.resolve('media/runs/qa_zomato_preview/kit-assets');
const files = fs.readdirSync(existingDir);
const storyFile = files.find(f => f.startsWith('story-') && !f.startsWith('story-2-'));
const story2File = files.find(f => f.startsWith('story-2-'));
const assets = {
  story: { url: `/media/runs/qa_zomato_preview/kit-assets/${storyFile}`, source: 'cloudflare' as const, updatedAt: Date.now() },
  'story-2': { url: `/media/runs/qa_zomato_preview/kit-assets/${story2File}`, source: 'cloudflare' as const, updatedAt: Date.now() },
};

for (const theme of ['dark', 'whiteboard'] as const) {
  const session: any = {
    id: `qa_stress_${theme}`,
    topic: 'Worst-Case Layout',
    genre: 'tech',
    language: 'english',
    brand: 'DYC Studio',
    theme,
    storyboard,
    timeline,
    kitVisuals: { source: 'automatic', spec: parsed, assets, updatedAt: Date.now() },
  };
  const segs = segmentsFromSession(session);
  resolveReel(parsed, segs, { assets: new Map([['story', '/x'], ['story-2', '/y']]) });
  const stills = await renderKitStills(session);
  const sub = path.join(outDir, theme);
  fs.mkdirSync(sub, { recursive: true });
  for (let i = 0; i < stills.length; i++) {
    const st = stills[i];
    const src = path.resolve('remotion/public', st.url.replace(/^\//, ''));
    const dst = path.join(sub, `${String(i + 1).padStart(2, '0')}-${st.kind}-f${st.frame}.jpg`);
    fs.copyFileSync(src, dst);
  }
  console.log(`Rendered ${stills.length} stress stills for theme=${theme}`);
}
console.log('DONE:', outDir);
