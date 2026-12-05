// Render a few stills that show real company logos in kit scenes (no audio, no full reel).
// Usage: npx tsx scripts/kit/logo-demo.ts
import path from 'node:path';
import fs from 'node:fs';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { resolveReel, type NarrationSegment } from '../../src/modules/kit/resolve.js';
import { kitBundle } from '../../src/modules/kit/session-kit.js';
import { logoNames, resolveLogo, stageLogos } from '../../src/modules/kit/logos.js';

const words = Array.from({ length: 10 }, (_, i) => `w${i}`);
const segments: NarrationSegment[] = [0, 1, 2].map(i => ({ start: i * 150, duration: 150, words, wordFrames: words.map((_, k) => k * 12) }));

const spec = {
  version: 'kit/1', header: { series: 'System design', topic: 'Logo demo', brand: 'Behind The Tech' }, assets: [],
  beats: [
    { scenes: [0, 0], shots: [{ scene: { kind: 'flow', titles: [{ kicker: '02 · BANKING NETWORK', text: '₹85 ka safar' }],
      nodes: [
        { id: 'app', kind: 'device', label: 'PhonePe', sub: 'UPI app', logo: 'PhonePe', col: 0, row: 0 },
        { id: 'npci', kind: 'service', label: 'NPCI · UPI', sub: 'switch', logo: 'NPCI', col: 0, row: 1 },
        { id: 'hdfc', kind: 'service', label: 'HDFC Bank', sub: 'payer bank', logo: 'HDFC Bank', col: 1, row: 1 },
        { id: 'sbi', kind: 'service', label: 'SBI', sub: 'payee bank', logo: 'State Bank of India', col: 0, row: 2 },
        { id: 'icici', kind: 'service', label: 'ICICI Bank', sub: 'other bank', logo: 'ICICI Bank', col: 1, row: 0 },
      ],
      links: [{ from: 'app', to: 'npci' }, { from: 'npci', to: 'hdfc' }, { from: 'npci', to: 'sbi' }],
      events: [{ type: 'state', node: 'npci', state: 'processing', at: '0@0' }, { type: 'state', node: 'hdfc', state: 'success', at: '0@2' }] } }] },
    { scenes: [1, 1], shots: [{ scene: { kind: 'flow', titles: [{ kicker: 'FLOW', text: 'Ride ka data pipeline' }],
      nodes: [
        { id: 'uber', kind: 'device', label: 'Uber app', sub: 'GPS ping', logo: 'Uber', col: 0, row: 0 },
        { id: 'kafka', kind: 'service', label: 'Kafka', sub: 'event stream', logo: 'Kafka', col: 0, row: 1 },
        { id: 'maps', kind: 'service', label: 'Google Maps', sub: 'ETA', logo: 'Google Maps', col: 1, row: 1 },
        { id: 'redis', kind: 'store', label: 'Redis cache', logo: 'Redis', col: 1, row: 2 },
        { id: 'pg', kind: 'store', label: 'Trips DB', logo: 'PostgreSQL', col: 0, row: 2 },
      ],
      links: [{ from: 'uber', to: 'kafka' }, { from: 'kafka', to: 'maps' }, { from: 'kafka', to: 'pg' }, { from: 'maps', to: 'redis' }],
      events: [{ type: 'state', node: 'kafka', state: 'active', at: '1@0' }, { type: 'count', node: 'redis', to: 1200, at: '1@0' }, { type: 'count', node: 'pg', to: 98, at: '1@0' }] } }] },
    { scenes: [2, 2], shots: [{ scene: { kind: 'phone', title: { kicker: 'APP', text: 'Order ho gaya!' },
      app: { name: 'Zomato', logo: 'Zomato' },
      screen: { type: 'chat', title: 'Notifications', items: [
        { who: 'Zomato', text: 'Order picked up', time: '8:41 PM', logo: 'Zomato' }, { who: 'Paytm', text: '₹349 paid', time: '8:30 PM', logo: 'Paytm' },
        { who: 'Swiggy', text: 'Instamart offer', time: '7:02 PM', logo: 'Swiggy' }, { who: 'Rahul', text: 'Party kab hai?', time: '6:15 PM' } ] },
      notes: [{ text: 'Paytm · Google Pay · Visa', tone: 'green', at: '2@0' }] } }] },
  ],
};

const reel = resolveReel(spec, segments);
console.log('Brands:', logoNames(spec).map(name => `${name} → ${resolveLogo(name).source}`).join(' | '));
const serveUrl = await kitBundle();
const logos = stageLogos(spec, path.join(serveUrl, 'public'));
const inputProps = { reel, images: {}, narration: [], logos };
const out = path.resolve('output/logo-demo');
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser('chrome');
try {
  const composition = await selectComposition({ serveUrl, id: 'KitReel', inputProps, puppeteerInstance: browser });
  for (const [index, frame] of [130, 280, 430].entries()) {
    await renderStill({ composition, serveUrl, inputProps, frame, output: path.join(out, `logos-${index + 1}.jpg`), imageFormat: 'jpeg', jpegQuality: 90,
      puppeteerInstance: browser, isProduction: false });
  }
} finally {
  await browser.close({ silent: true });
}
console.log('done', out);
