// Tests for the scene-kit reel flow: cues, validation, auto-fixes, heading layout, pronunciations and paste cleaning.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanPastedText } from '../dashboard/src/lib/paste-clean.js';
import { KitCueError, cueFrame, normalizeSpec, resolveReel, type NarrationSegment } from '../src/modules/kit/resolve.js';
import { contentShift, designedTitleBottom, titleMetrics } from '../src/modules/kit/title-metrics.js';
import { applyPronunciations, riskyWords } from '../src/modules/tts/pronunciations.js';
import { autoFit, buildChapters, cleanDisplayPunctuation, cleanSingleShotRaw, repairOutlineBeats, devanagariHeadingIssues, dropEchoLabels, qualityIssues, runAutomaticDirector, wrapFlatShots, clampCues, fillShotCuts, fixIcons, romanizeScreenText, useSparePoses } from '../src/modules/kit/director.js';
import { reelBeat } from '../src/modules/kit/reel-spec.js';
import { toHinglish } from '../src/modules/video/hinglish-text.js';

// Two narration scenes of 30 frames per word.
const segments: NarrationSegment[] = [
  { start: 0, duration: 150, words: ['Rahul', 'ne', 'message', 'bheja.', 'Phone', 'offline'], wordFrames: [0, 25, 50, 75, 100, 125],
    altWords: ['राहुल', 'ने', 'मैसेज', 'भेजा।', 'फोन', 'ऑफलाइन'] },
  { start: 150, duration: 120, words: ['Follow', 'Behind', 'The', 'Tech.'], wordFrames: [0, 30, 60, 90] },
];

const reel = (beats: unknown[], extra: Record<string, unknown> = {}) => ({
  version: 'kit/1', header: { series: 'System design', topic: 'Chat', brand: 'Behind The Tech' },
  assets: [{ id: 'story', prompt: 'A student holding a phone at a hill station at dusk.' }], beats, ...extra,
});
const flowBeat = (events: unknown[], nodes?: unknown[]) => ({
  scenes: [0, 0],
  shots: [{ scene: { kind: 'flow', titles: [{ text: 'Ek message ka safar' }],
    nodes: nodes ?? [
      { id: 'rahul', kind: 'person', label: 'Rahul', col: 0, row: 0 },
      { id: 'server', kind: 'service', label: 'Server', col: 0, row: 1 },
    ],
    links: [{ from: 'rahul', to: 'server' }], events } }],
});
const ctaBeat = { scenes: [1, 1], shots: [{ scene: { kind: 'cta', line: 'Har app ke peeche ki engineering', followAt: '1@0' } }] };

test('cues resolve by word index, phrase, offset and spoken form', () => {
  assert.equal(cueFrame('0@2', segments), 50);
  assert.equal(cueFrame('0:message bheja', segments), 50);
  assert.equal(cueFrame('0@2+8', segments), 58);
  assert.equal(cueFrame('1:Tech', segments), 240);
  assert.equal(cueFrame('0:ऑफलाइन', segments), 125); // phrase copied from the spoken (Devanagari) text
  assert.throws(() => cueFrame('0:nahi hai', segments), /phrase not found/);
  assert.throws(() => cueFrame('5@0', segments), /does not exist/);
});

test('a valid spec resolves to shots with local frames', () => {
  const resolved = resolveReel(reel([flowBeat([{ type: 'packet', from: 'rahul', to: 'server', at: '0@2', until: '0@3' }]), ctaBeat]), segments);
  assert.equal(resolved.shots.length, 2);
  assert.equal(resolved.total, 270);
  const packet = (resolved.shots[0].scene as any).events[0];
  assert.deepEqual([packet.at, packet.until], [50, 75]);
  assert.equal((resolved.shots[1].scene as any).followAt, 0);
});

test('validation reports every problem at once', () => {
  try {
    resolveReel(reel([flowBeat([{ type: 'packet', from: 'rahul', to: 'servr', at: '0:missing' }]), ctaBeat]), segments);
    assert.fail('expected validation errors');
  } catch (error) {
    assert.ok(error instanceof KitCueError);
    const text = error.issues.join('\n');
    assert.match(text, /unknown node "servr"/);
    assert.match(text, /phrase not found/);
  }
});

test('beats must cover every scene once, in order', () => {
  assert.throws(() => resolveReel(reel([ctaBeat]), segments), /scene 0 must come next/);
});

test('placeholder text from the guide is rejected', () => {
  const beat = flowBeat([]);
  (beat.shots[0].scene as any).titles = [{ text: '≤48' }];
  assert.throws(() => resolveReel(reel([beat, ctaBeat]), segments), /Placeholder text/);
});

test('cosmetic slips are fixed automatically', () => {
  const spec = normalizeSpec({
    ...reel([{ scenes: [0, 0], shots: [{ scene: { kind: 'story', image: 'Highway_Trip', focus: { x: 0.5, y: 0.4 } } }] }, ctaBeat]),
    header: { series: 'System design', topic: 'How FASTag Automatically Deducts Toll', brand: 'Behind The Tech' },
    assets: [{ id: 'Highway_Trip', prompt: 'A car crossing a highway toll plaza at dusk.' }],
  }) as any;
  assert.ok(spec.header.topic.length <= 20);
  assert.equal(spec.assets[0].id, 'highway-trip');
  assert.equal(spec.beats[0].shots[0].scene.image, 'highway-trip');
  assert.doesNotThrow(() => resolveReel(spec, segments));
  assert.deepEqual(clampCues({ at: '1@4', until: '0@2', text: '1@4 words' }, segments), { at: '1@3', until: '0@2', text: '1@4 words' });
});

test('long headings shrink, and content moves below a wrapped heading', () => {
  const short = titleMetrics('Ek message ka safar', 'FLOW');
  assert.equal(short.fontSize, 56);
  assert.equal(short.lines, 1);
  assert.equal(contentShift([{ text: 'Ek message ka safar', kicker: 'FLOW' }]), 0);
  const long = titleMetrics('NETC finds the issuing bank and checks the linked balance', 'FLOW');
  assert.equal(long.lines, 2);
  assert.ok(long.bottom > designedTitleBottom);
  assert.ok(contentShift([{ text: 'NETC finds the issuing bank and checks the linked balance', kicker: 'FLOW' }]) > 0);
});

test('pronunciations change only listed whole words', () => {
  const list = [{ word: 'FASTag', say: 'फास्टैग', updatedAt: 0 }, { word: 'UPI', keep: true, updatedAt: 0 }];
  assert.equal(applyPronunciations('कार पर FASTag है, fastag-based UPI नहीं', list), 'कार पर फास्टैग है, फास्टैग-based UPI नहीं');
  assert.equal(applyPronunciations('MyFASTagApp', list), 'MyFASTagApp');
});

test('risky words are detected once with their scenes and saved decisions', () => {
  const words = riskyWords(['FASTag और NPCI', 'फिर FASTag, H3 cell', 'normal words only'], [{ word: 'NPCI', keep: true, updatedAt: 0 }]);
  const byWord = Object.fromEntries(words.map(word => [word.word, word]));
  assert.deepEqual(byWord.FASTag.scenes, [0, 1]);
  assert.equal(byWord.FASTag.status, 'new');
  assert.equal(byWord.NPCI.status, 'keep');
  assert.ok(byWord.H3);
  assert.equal(words.length, 3);
});

test('ChatGPT copy escaping is removed before parsing', () => {
  const pasted = '{\\\n&#x20; "title": "a b",\\\n&#x20; "x": "q\\nz"\\\n}';
  assert.deepEqual(JSON.parse(cleanPastedText(pasted)), { title: 'a b', x: 'q\nz' });
});

test('logos: library matches, aliases and uploads (temporary library)', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  process.env.LOGOS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-logos-'));
  const { logoNames, resolveLogo, saveCustomLogo, saveLogoAlias, stageLogos } = await import('../src/modules/kit/logos.js');
  assert.equal(resolveLogo('PhonePe').source, 'library');
  assert.equal(resolveLogo('HDFC').title, 'HDFC Bank');
  assert.equal(resolveLogo('Kafka').title, 'Apache Kafka');
  assert.equal(resolveLogo('NPCI').source, 'missing');
  assert.equal(saveLogoAlias('Postgres', 'PostgreSQL'), 'PostgreSQL');
  assert.equal(resolveLogo('postgres').title, 'PostgreSQL');
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4f00000000049454e44ae426082', 'hex');
  saveCustomLogo('NPCI', png);
  assert.equal(resolveLogo('npci').source, 'custom');
  assert.throws(() => saveCustomLogo('Bad', Buffer.from('<svg onload="x()"></svg>')), /Upload a PNG/);
  const spec = { beats: [{ shots: [{ scene: { nodes: [{ logo: 'NPCI' }, { logo: 'Uber' }], app: { logo: 'uber' } } }] }] };
  assert.deepEqual(logoNames(spec).sort(), ['NPCI', 'uber']);
  const staged = stageLogos(spec, fs.mkdtempSync(path.join(os.tmpdir(), 'kit-public-')));
  assert.equal(staged.npci.type, 'image');
  assert.equal(staged.uber.type, 'glyph');
});

test('genre scenes: chart values must match labels, looks only on stores, Lucide names old and new', async () => {
  const { isKnownIcon } = await import('../src/modules/kit/icons.js');
  assert.ok(['piggy-bank', 'trending-up', 'alert-triangle', 'triangle-alert', 'db', 'gear'].every(isKnownIcon));
  assert.equal(isKnownIcon('building-two-floors'), false);

  const chart = (values: number[], marks: unknown[] = []) => ({ scenes: [0, 0], shots: [{ scene: { kind: 'chart', title: { text: 'Paisa ka safar' }, type: 'line',
    labels: ['Saal 0', '10', '20'], series: [{ label: 'Paisa', tone: 'green', values }], at: '0@0', until: '0@4', marks } }] });
  const ok = resolveReel(reel([chart([0, 11, 50], [{ index: 2, text: '₹50 lakh', at: '0@5' }]), ctaBeat]), segments);
  assert.equal((ok.shots[0].scene as any).marks[0].at, 125);
  assert.throws(() => resolveReel(reel([chart([0, 11], [{ index: 3, text: 'Kahan?', at: '0@5' }]), ctaBeat]), segments),
    (error: KitCueError) => /2 values but 3 labels/.test(error.issues.join('\n')) && /past the last label/.test(error.issues.join('\n')));

  const jar = flowBeat([{ type: 'count', node: 'server', from: 0, to: 5000, at: '0@2', until: '0@3' }],
    [{ id: 'rahul', kind: 'person', label: 'Rahul', col: 0, row: 0, look: 'jar' }, { id: 'server', kind: 'store', label: 'Aapka paisa', col: 0, row: 1, look: 'jar' }]);
  assert.throws(() => resolveReel(reel([jar, ctaBeat]), segments), (error: KitCueError) => /only "store" nodes have a look/.test(error.issues.join('\n')));
});

test('motion comic: poses must use known images, references must point at character sheets', () => {
  const story = (extra: Record<string, unknown>) => ({ scenes: [0, 0], shots: [{ scene: { kind: 'story', image: 'story', focus: { x: 0.5, y: 0.5 }, ...extra } }] });
  const ok = resolveReel(reel([story({ fx: ['steam'], poses: [{ image: 'story', at: '0@2', move: 'pan-left', fx: ['dust'] }] }), ctaBeat]), segments);
  assert.equal((ok.shots[0].scene as any).poses[0].at, 50);
  assert.throws(() => resolveReel(reel([story({ poses: [{ image: 'missing', at: '0@2' }] }), ctaBeat]), segments),
    (error: KitCueError) => /poses\[0\]\.image: unknown asset "missing"/.test(error.issues.join('\n')));
  const withSheet = (reference: string) => reel([story({}), ctaBeat], { assets: [
    { id: 'rahul-sheet', role: 'character', prompt: 'Rahul: 26, slim, short black hair, mustard-yellow hoodie.' },
    { id: 'story', reference, prompt: 'Rahul on a rooftop balcony at dusk tapping his phone.' }] });
  assert.doesNotThrow(() => resolveReel(withSheet('rahul-sheet'), segments));
  assert.throws(() => resolveReel(withSheet('story'), segments), (error: KitCueError) => /cannot be drawn from itself/.test(error.issues.join('\n')));
  assert.throws(() => resolveReel(withSheet('nope'), segments), (error: KitCueError) => /unknown asset "nope"/.test(error.issues.join('\n')));
});

test('director repairs: any valid Lucide icon is kept, unknown names are dropped, unused pose images join the hook', () => {
  // Valid Lucide icons (including ones outside the curated prompt examples like "cooking-pot"), aliases, and emoji stay; junk is dropped.
  const fixed = fixIcons({ items: [{ icon: 'piggy-bank' }, { icon: 'Piggy Bank' }, { icon: 'cooking-pot' }, { icon: 'alert-triangle' }, { icon: 'fire-icon' }, { icon: 'zzzz' }, { icon: '🏦' }] });
  assert.deepEqual(fixed.items.map((item: { icon?: string }) => item.icon), ['piggy-bank', 'piggy-bank', 'cooking-pot', 'alert-triangle', undefined, undefined, '🏦']);
  assert.ok(!('icon' in fixed.items[5]));
  const spec = reel([{ scenes: [0, 0], shots: [{ scene: { kind: 'story', image: 'story', focus: { x: 0.5, y: 0.5 } } }] }, ctaBeat], { assets: [
    { id: 'sheet', role: 'character', prompt: 'Rahul: 26, slim, short black hair, mustard-yellow hoodie.' },
    { id: 'story', reference: 'sheet', prompt: 'Rahul on a rooftop balcony at dusk tapping his phone.' },
    { id: 'close', reference: 'sheet', prompt: 'Close-up of Rahul holding his phone on the balcony.' }] }) as any;
  useSparePoses(spec, segments);
  assert.deepEqual(spec.beats[0].shots[0].scene.poses.map((pose: { image: string }) => pose.image), ['close']);
  assert.doesNotThrow(() => resolveReel(spec, segments));
  assert.deepEqual(clampCues({ at: '1@4', until: '0@2', text: '1@4 words' }, segments), { at: '1@3', until: '0@2', text: '1@4 words' });
});

test('captions: Devanagari reads as everyday Hinglish', () => {
  assert.equal(toHinglish('राहुल सिर्फ 5000 रुपये, दोस्त हँसते हैं। 20 साल बाद 50 लाख। पैसा जितना पुराना'),
    'rahul sirf 5000 rupaye, dost hanste hain. 20 saal baad 50 lakh. paisa jitna purana');
});

test('screen text: Devanagari copied from the narration is shown in Roman script', () => {
  assert.deepEqual(romanizeScreenText({ title: { text: 'दूध vs शहद' }, image: 'story', at: '1@2' }), { title: { text: 'doodh vs shahad' }, image: 'story', at: '1@2' });
});

test('director repairs: later shots without a cut word get one inside the beat', () => {
  const beat = fillShotCuts({ scenes: [0, 0], shots: [{ scene: {} }, { scene: {} }, { scene: {}, at: '0@5' }] }, segments);
  assert.deepEqual(beat.shots.map((shot: { at?: string }) => shot.at), [undefined, '0@2', '0@5']);
});

test('director repairs: a stray "until" on a flow event is fixed instead of dropping the beat', () => {
  const flow = {
    kind: 'flow', titles: [{ text: 'SIP flow' }],
    nodes: [{ id: 'you', kind: 'person', label: 'You', col: 0, row: 0 }, { id: 'fund', kind: 'store', label: 'Fund', col: 0, row: 1 }],
    links: [{ from: 'you', to: 'fund' }],
    events: [
      { type: 'state', node: 'fund', state: 'success', until: '0@3' },
      { type: 'state', node: 'you', state: 'active', at: '0@1', until: '0@4' },
    ],
  };
  const beat = { scenes: [0, 0], shots: [{ scene: flow }] };
  assert.equal(reelBeat.safeParse(beat).success, false);
  const fixed = autoFit(structuredClone(beat));
  assert.equal(reelBeat.safeParse(fixed).success, true);
  assert.deepEqual(fixed.shots[0].scene.events, [
    { type: 'state', node: 'fund', state: 'success', at: '0@3' },
    { type: 'state', node: 'you', state: 'active', at: '0@1' },
  ]);
});

test('director repairs: a shot written without "scene" is wrapped instead of dropping the beat', () => {
  const beat = wrapFlatShots({ scenes: [0, 0], shots: [{ kind: 'cta', line: 'Follow', lineAt: '0@0' }, { at: '0@3', kind: 'cta', line: 'Again' }, { scene: { kind: 'cta' } }] });
  assert.deepEqual(beat.shots, [
    { scene: { kind: 'cta', line: 'Follow', lineAt: '0@0' } },
    { at: '0@3', scene: { kind: 'cta', line: 'Again' } },
    { scene: { kind: 'cta' } },
  ]);
});

test('new plans need at least 3 timeline points', () => {
  const item = (when: string) => ({ when, text: 'x', at: 0 });
  const beat = (items: unknown[]) => ({ scenes: [0, 0], shots: [{ scene: { kind: 'timeline', title: { text: 'x' }, items } }] }) as any;
  assert.equal(qualityIssues(beat([item('1'), item('2')])).length, 1);
  assert.deepEqual(qualityIssues(beat([item('1'), item('2'), item('3')])), []);
});

test('labels that only repeat the icon, shape, kind or label are dropped', () => {
  const nodes = dropEchoLabels([
    { id: 'a', kind: 'service', label: 'NPCI', sub: 'Server', icon: 'server' },
    { id: 'b', kind: 'store', label: 'SBI', sub: 'cylinder', look: 'cylinder' },
    { id: 'c', kind: 'device', label: 'Phone', sub: 'phone' },
    { id: 'd', kind: 'service', label: 'NPCI', sub: 'device' },
    { id: 'e', kind: 'service', label: 'NPCI', sub: 'Routes ₹ between banks' },
  ]);
  assert.deepEqual(nodes.map((node: { sub?: string }) => node.sub), [undefined, undefined, undefined, undefined, 'Routes ₹ between banks']);
  assert.equal(dropEchoLabels({ title: 'Save first', note: 'save first' }).note, undefined);
});

test('every listed icon and genre icon exists', async () => {
  const { iconSet, isKnownIcon } = await import('../src/modules/kit/icons.js');
  const { genres } = await import('../src/modules/kit/genres.js');
  assert.deepEqual([...iconSet].filter(name => !isKnownIcon(name)), []);
  for (const genre of Object.values(genres)) assert.deepEqual(genre.icons.filter(name => !iconSet.has(name)), [], genre.id);
});

test('a scene that keeps failing stops the plan with a draft; Try again plans only that scene', async () => {
  const { runAutomaticDirector, PlanIncomplete } = await import('../src/modules/kit/director.js');
  const session = {
    id: 'session_test', genre: 'tech', topic: 'FASTag', brand: 'QA Tech', storyboard: { title: 'FASTag', scenes: ['ek do teen char', 'paanch chhe saat aath', 'follow karo abhi tum'].map(narration => ({ narration })) },
    timeline: { segments: [0, 1, 2].map(i => ({ startFrame: i * 120, durationInFrames: 120, wordFrames: [0, 30, 60, 90] })) }, audioResult: { clips: [] },
  } as any;
  const outline = { header: { series: 'Tech', topic: 'FASTag', brand: 'QA Tech' }, assets: [{ id: 'hook', prompt: 'A driver at a toll plaza at night holding a phone.' }],
    beats: [{ scenes: [0, 0], kind: 'story', intent: 'hook' }, { scenes: [1, 1], kind: 'cards', intent: 'rules' }, { scenes: [2, 2], kind: 'cta', intent: 'follow' }] };
  const beats: Record<string, unknown> = {
    story: { shots: [{ scene: { kind: 'story', image: 'hook', focus: { x: 0.5, y: 0.5 } } }] },
    cards: { shots: [{ scene: { kind: 'cards', title: { text: 'Two rules' }, items: [{ title: 'One', tone: 'cyan', at: '1@0' }, { title: 'Two', tone: 'green', at: '1@2' }] } }] },
    cta: { shots: [{ scene: { kind: 'cta', line: 'Follow QA Tech', followAt: '2@1' } }] },
  };
  const fake = (cardsWork: boolean) => {
    const calls: string[] = [];
    return { calls, ai: { name: 'fake', json: async (prompt: string, system: string) => {
      if (system.includes('OUTLINE only')) { calls.push('outline'); return JSON.stringify(outline); }
      const kind = /THIS BEAT \(#\d+\): scenes \[[^\]]+\], kind "(\w+)"/.exec(prompt)![1];
      calls.push(kind);
      return JSON.stringify(kind === 'cards' && !cardsWork ? { shots: [{ scene: { kind: 'cards', items: [] } }] } : beats[kind]);
    } } };
  };
  const first = fake(false);
  const failure = await runAutomaticDirector(session, () => {}, { clients: { ai: first.ai } }).then(() => undefined, error => error);
  assert.ok(failure instanceof PlanIncomplete);
  assert.equal(failure.failed, 1);
  assert.equal(first.calls.filter(call => call === 'cards').length, 6, 'four tries with notes, then two fresh tries');
  assert.deepEqual(failure.draft.beats.map((beat: unknown) => Boolean(beat)), [true, false, true]);
  const second = fake(true);
  const done = await runAutomaticDirector(session, () => {}, { draft: failure.draft, clients: { ai: second.ai } });
  assert.deepEqual(second.calls, ['cards'], 'only the missing scene is planned again');
  assert.equal(done.spec.beats.length, 3);
  assert.equal((done.spec.beats[1].shots[0].scene as any).kind, 'cards');
});

test('one-word Devanagari headings go back to the model; phrases and Roman headings pass', () => {
  assert.equal(devanagariHeadingIssues({ shots: [{ scene: { kind: 'cards', title: { text: 'नीली' } } }] }).length, 1);
  assert.equal(devanagariHeadingIssues({ shots: [{ scene: { kind: 'flow', titles: [{ text: 'OK' }, { text: 'नीली' }] } }] }).length, 1);
  assert.deepEqual(devanagariHeadingIssues({ shots: [{ scene: { kind: 'cards', title: { text: 'नीली रोशनी क्यों' } } }] }), []);
  assert.deepEqual(devanagariHeadingIssues({ shots: [{ scene: { kind: 'cards', title: { text: 'Toll' } } }] }), []);
});

test('the scene time limit keeps the plan so far instead of skipping or filling scenes', async () => {
  const { runAutomaticDirector, PlanIncomplete } = await import('../src/modules/kit/director.js');
  const session = {
    id: 'session_test', genre: 'tech', topic: 'FASTag', brand: 'QA Tech', storyboard: { title: 'FASTag', scenes: ['ek do teen char', 'paanch chhe saat aath', 'follow karo abhi tum'].map(narration => ({ narration })) },
    timeline: { segments: [0, 1, 2].map(i => ({ startFrame: i * 120, durationInFrames: 120, wordFrames: [0, 30, 60, 90] })) }, audioResult: { clips: [] },
  } as any;
  const outline = { header: { series: 'Tech', topic: 'FASTag', brand: 'QA Tech' }, assets: [{ id: 'hook', prompt: 'A driver at a toll plaza at night holding a phone.' }],
    beats: [{ scenes: [0, 0], kind: 'story', intent: 'hook' }, { scenes: [1, 1], kind: 'cards', intent: 'rules' }, { scenes: [2, 2], kind: 'cta', intent: 'follow' }] };
  const saved: number[] = [];
  let cardCalls = 0;
  const ai = { name: 'fake', json: async (prompt: string, system: string) => {
    if (system.includes('OUTLINE only')) return JSON.stringify(outline);
    const kind = /kind "(\w+)"/.exec(prompt.split('THIS BEAT')[1])![1];
    if (kind === 'cards') { cardCalls++; await new Promise(resolve => setTimeout(resolve, 30)); return '{"shots": []}'; }
    return JSON.stringify(kind === 'story' ? { shots: [{ scene: { kind: 'story', image: 'hook', focus: { x: 0.5, y: 0.5 } } }] } : { shots: [{ scene: { kind: 'cta', line: 'x', followAt: '2@1' } }] });
  } };
  const failure = await runAutomaticDirector(session, () => {}, { clients: { ai }, sceneBudgetMs: 50, parallel: 3,
    onDraft: draft => { saved.push(draft.beats.filter(Boolean).length); } }).then(() => undefined, error => error);
  assert.ok(failure instanceof PlanIncomplete);
  assert.ok(cardCalls < 6, `stopped retrying at the time limit (${cardCalls} tries)`);
  assert.deepEqual(failure.draft.beats.map((beat: unknown) => Boolean(beat)), [true, false, true]);
  assert.deepEqual(saved.sort(), [1, 2], 'the plan so far is saved after each finished scene');
});

test('outline scene slips are repaired; real holes are sent back', () => {
  const beat = (scenes: unknown, kind = 'cards') => ({ scenes, kind, intent: 'x' }) as any;
  // Scene 11 left out: it joins the beat before.
  assert.deepEqual(repairOutlineBeats([beat([0, 0], 'story'), beat([1, 3]), beat([4, 6]), beat([7, 9]), beat([10, 10]), beat([12, 12], 'cta')], 13).map(b => b.scenes),
    [[0, 0], [1, 3], [4, 6], [7, 9], [10, 11], [12, 12]]);
  assert.deepEqual(repairOutlineBeats([beat([0, 0], 'story'), beat([1, 2]), beat([4, 4], 'cta')], 5).map(b => b.scenes), [[0, 0], [1, 3], [4, 4]]);
  // Overlap trimmed; a beat swallowed whole is dropped; a single number means one scene.
  assert.deepEqual(repairOutlineBeats([beat([0, 1], 'story'), beat([1, 2]), beat(3, 'cta')], 4).map(b => b.scenes), [[0, 1], [2, 2], [3, 3]]);
  assert.deepEqual(repairOutlineBeats([beat([0, 2], 'story'), beat([1, 2]), beat([3, 3], 'cta')], 4).map(b => b.scenes), [[0, 2], [3, 3]]);
  assert.throws(() => repairOutlineBeats([beat([0, 0], 'story'), beat([5, 5], 'cta')], 6), /scenes 1–4 are not covered/);
  assert.throws(() => repairOutlineBeats([beat([0, 0], 'diagramz')], 1), /not a scene kind/);
});

test('outlines counted from 1 or running past the end are repaired', () => {
  const beat = (scenes: unknown, kind = 'cards') => ({ scenes, kind, intent: 'x' }) as any;
  assert.deepEqual(repairOutlineBeats([beat([1, 1], 'story'), beat([2, 4]), beat([5, 5], 'cta')], 5).map(b => b.scenes), [[0, 0], [1, 3], [4, 4]]);
  assert.deepEqual(repairOutlineBeats([beat([0, 0], 'story'), beat([1, 3]), beat([4, 5], 'cta'), beat([6, 6], 'cta')], 5).map(b => b.scenes), [[0, 0], [1, 3], [4, 4]]);
});

test('outlines always open on the story hook and close on the follow line', () => {
  const beat = (scenes: unknown, kind = 'cards') => ({ scenes, kind, intent: 'x' }) as any;
  assert.deepEqual(repairOutlineBeats([beat([0, 0], 'cards'), beat([1, 3]), beat([4, 5], 'stat')], 6).map(b => [b.kind, b.scenes]),
    [['story', [0, 0]], ['cards', [1, 3]], ['stat', [4, 4]], ['cta', [5, 5]]]);
  assert.deepEqual(repairOutlineBeats([beat([0, 0], 'story'), beat([1, 1], 'stat')], 2).map(b => b.kind), ['story', 'cta']);
});

test('a new version is free only when nothing in the video changed', async () => {
  const { renderRevision } = await import('../src/modules/kit/session-kit.js');
  const base = () => ({ id: 'session_x', theme: 'dark', brand: 'QA Tech', storyboard: { scenes: [{ narration: 'ek do', caption: 'ek do' }] },
    audioResult: { clips: [{ url: '/audio/runs/session_x/a.wav' }] },
    kitVisuals: { source: 'automatic', spec: { beats: [1] }, assets: { hook: { url: '/x.png' } }, updatedAt: 1 } }) as any;
  const same = renderRevision(base());
  assert.equal(renderRevision({ ...base(), kitVisuals: { ...base().kitVisuals, updatedAt: 2 } }), same, 'saving without changes keeps it');
  for (const change of [
    (s: any) => { s.brand = 'Other'; }, (s: any) => { s.theme = 'light'; }, (s: any) => { s.storyboard.scenes[0].caption = 'ek teen'; },
    (s: any) => { s.audioResult.clips[0].url = '/audio/runs/session_x/b.wav'; }, (s: any) => { s.kitVisuals.assets.hook.url = '/y.png'; },
    (s: any) => { s.kitVisuals.spec.beats.push(2); },
  ]) { const s = base(); change(s); assert.notEqual(renderRevision(s), same); }
});

test('a look on a node that is not a store is repaired', () => {
  const [a, b, c, d] = dropEchoLabels([
    { label: 'Bank server', kind: 'service', look: 'bank' }, { label: 'Wallet', look: 'wallet' },
    { label: 'Phone', look: 'shiny' }, { label: 'Ledger', kind: 'store', look: 'book' },
  ]);
  assert.deepEqual([a, b, c, d], [{ label: 'Bank server', kind: 'service' }, { label: 'Wallet', look: 'wallet', kind: 'store' }, { label: 'Phone' }, { label: 'Ledger', kind: 'store', look: 'book' }]);
});

test('qualityIssues catches generic headings, echo compare values, and vague record placeholders; punctuation is trimmed', () => {
  const badCompare: any = cleanDisplayPunctuation({
    scenes: [0, 0],
    shots: [{
      scene: {
        kind: 'compare',
        title: { text: 'Possible design;' },
        left: { label: 'Citywide orders', value: 'Orders', tone: 'cyan', at: '0@0' },
        right: { label: 'Available riders', value: '10', tone: 'green', at: '0@1' },
        verdict: { text: 'Kuch ilaakon mein baarish;', tone: 'amber', at: '0@2' },
      },
    }],
  });
  assert.equal(badCompare.shots[0].scene.title.text, 'Possible design');
  assert.equal(badCompare.shots[0].scene.verdict.text, 'Kuch ilaakon mein baarish');
  const compareIssues = qualityIssues(badCompare);
  assert.ok(compareIssues.some(msg => /too generic/.test(msg)));
  assert.ok(compareIssues.some(msg => /repeats the label/.test(msg)));

  const badRecord: any = {
    scenes: [0, 0],
    shots: [{
      scene: {
        kind: 'record',
        title: { text: 'Cell state' },
        header: { who: 'Cell', text: 'Local' },
        fields: [{ key: 'Demand', value: 'Count', tone: 'cyan' }, { key: 'Freshness', value: 'Last 60s', tone: 'green' }],
      },
    }],
  };
  const recordIssues = qualityIssues(badRecord);
  assert.equal(recordIssues.length, 1);
  assert.match(recordIssues[0], /vague placeholder/);
});

test('autoFit trims over-long labels at word boundaries without dangling operators', () => {
  const fitted: any = autoFit(flowBeat([], [
    { id: 'r', kind: 'person', label: 'Rider', sub: 'Location + live rider availability status', col: 0, row: 0 },
    { id: 'b', kind: 'service', label: 'Backend', col: 0, row: 1 },
  ]));
  assert.equal(fitted.shots[0].scene.nodes[0].sub, 'Location + live rider');
});

test('new list, calc, and phone.summary blocks validate and buildChapters wires timed marks', () => {
  assert.equal(reelBeat.safeParse({
    scenes: [0, 0],
    shots: [{ scene: { kind: 'list', title: { text: 'Key rules' }, numbered: true, items: [
      { label: 'Pay full due', value: '0% fee', tone: 'green', at: '0@0' },
      { label: 'Avoid min due', sub: 'High interest', tone: 'red', at: '0@1', highlightAt: '0@2' },
    ] } }],
  }).success, true);
  assert.equal(reelBeat.safeParse({
    scenes: [0, 0],
    shots: [{ scene: { kind: 'calc', title: { text: 'Demand ratio' }, steps: [
      { label: 'Orders', value: '100', tone: 'amber', at: '0@0' },
      { op: '÷', label: 'Riders', value: '20', tone: 'cyan', at: '0@1' },
    ], result: { label: 'Orders per rider', value: '5', tone: 'green', at: '0@2' } } }],
  }).success, true);
  assert.equal(reelBeat.safeParse({
    scenes: [0, 0],
    shots: [{ scene: { kind: 'phone', title: { text: 'Bill split' }, app: { name: 'App' }, screen: {
      type: 'summary', heroLabel: 'Total due', heroValue: '₹30', change: { to: '₹90', tone: 'amber', at: '0@1' },
      items: [{ label: 'Base fee', value: '₹30', tone: 'cyan', at: '0@0' }, { label: 'Rain surge', value: '+₹60', tone: 'amber', at: '0@1' }],
      status: { text: 'High demand', tone: 'amber', at: '0@2' },
    } } }],
  }).success, true);

  const beats: any[] = [
    { scenes: [0, 0], shots: [{ scene: { kind: 'story', image: 's', focus: { x: 0.5, y: 0.5 } } }] },
    { scenes: [1, 2], shots: [{ scene: { kind: 'flow', titles: [{ text: 'A' }], nodes: [], links: [], events: [] } }] },
    { scenes: [3, 4], shots: [{ scene: { kind: 'calc', title: { text: 'B' }, steps: [], result: { label: 'R', value: '1', tone: 'green', at: '3@0' } } }] },
    { scenes: [5, 5], shots: [{ scene: { kind: 'list', title: { text: 'C' }, items: [] } }] },
    { scenes: [6, 6], shots: [{ scene: { kind: 'story', image: 's', focus: { x: 0.5, y: 0.5 } } }] },
    { scenes: [7, 7], shots: [{ scene: { kind: 'cta', line: 'Follow', followAt: '7@0' } }] },
  ];
  const ch = buildChapters(['Grid', 'Math', 'Checks'], beats);
  assert.ok(ch);
  assert.deepEqual(ch.labels, ['Grid', 'Math', 'Checks']);
  assert.equal(ch.until, '6@0');
  assert.deepEqual(ch.marks.map(m => m.at), ['1@0', '3@0', '5@0']);
});

test('qualityIssues flags a long static shot with too few teaching cues and allows well-paced beats', () => {
  const longSegs: NarrationSegment[] = [
    { start: 0, duration: 420, words: ['a', 'b', 'c', 'd', 'e'], wordFrames: [0, 80, 160, 240, 320] }, // 14s
  ];
  const sparse: any = {
    scenes: [0, 0],
    shots: [{
      scene: {
        kind: 'compare',
        title: { text: 'Same fee' },
        left: { label: 'Orders', value: '100', tone: 'cyan', at: '0@0' },
        right: { label: 'Riders', value: '20', tone: 'amber', at: '0@1' },
      },
    }],
  };
  const issues = qualityIssues(sparse, longSegs);
  assert.ok(issues.some(msg => /14\.0s with only 2/.test(msg)));

  const split: any = {
    scenes: [0, 0],
    shots: [
      { scene: { kind: 'compare', title: { text: 'Dry area' }, left: { label: 'Orders', value: '10', tone: 'cyan', at: '0@0' }, right: { label: 'Riders', value: '10', tone: 'green', at: '0@1' } } },
      { at: '0@3', scene: { kind: 'compare', title: { text: 'Rain area' }, left: { label: 'Orders', value: '20', tone: 'amber', at: '0@3' }, right: { label: 'Riders', value: '10', tone: 'red', at: '0@4' } } },
    ],
  };
  assert.deepEqual(qualityIssues(split, longSegs), []);
});

test('cleanSingleShotRaw deterministically strips shots[0].at, empty card.time, caps shots/titles, and allows phone.steps Lucide icons', () => {
  const segs: NarrationSegment[] = [
    { start: 0, duration: 90, words: ['one', 'two', 'three', 'four'], wordFrames: [0, 20, 40, 60] },
    { start: 90, duration: 90, words: ['five', 'six', 'seven', 'eight'], wordFrames: [0, 20, 40, 60] },
  ];
  const raw = {
    version: '2',
    header: { series: 'TEST', topic: 'Topic', brand: 'DYC' },
    assets: [{ id: 'a', prompt: 'Wide scene of desk.' }, { id: 'b', prompt: 'Close scene of phone.' }],
    beats: [
      {
        scenes: [0, 0],
        shots: [{
          at: '0@1',
          scene: { kind: 'story', image: 'story', focus: { x: 0.5, y: 0.5 }, card: { who: 'Alert', text: 'Updated', time: '   ', at: '0@1' } },
        }],
      },
      {
        scenes: [1, 1],
        shots: [
          { at: '1@0', scene: { kind: 'phone', title: { text: 'Steps' }, app: { name: 'App' }, screen: { type: 'steps', items: [{ label: 'Check', icon: 'map-pin', tone: 'cyan', at: '1@1' }], result: { text: 'Sent for bank verification', tone: 'green', at: '1@2' } } } },
          { at: '1@1', scene: { kind: 'flow', titles: [{ text: 'T1' }, { text: 'T2' }, { text: 'T3' }, { text: 'T4' }, { text: 'T5' }], nodes: [{ id: 'a', kind: 'service', label: 'A', col: 0, row: 0 }, { id: 'b', kind: 'service', label: 'B', col: 0, row: 1 }], links: [{ from: 'a', to: 'b' }], events: [] } },
          { at: '1@2', scene: { kind: 'cta', kicker: 'K', line: 'L', followAt: '1@3' } },
          { at: '1@3', scene: { kind: 'cta', kicker: 'K', line: 'L', followAt: '1@3' } },
        ],
      },
    ],
  };
  const cleaned = cleanSingleShotRaw(raw, segs, 'two', 'tech');
  assert.equal(cleaned.version, 'kit/1');
  assert.equal(cleaned.beats[0].shots[0].at, undefined);
  assert.equal(cleaned.beats[0].shots[0].scene.card.time, undefined);
  assert.equal(cleaned.beats[1].shots.length, 3);
  assert.equal(cleaned.beats[1].shots[0].at, undefined);
  assert.equal(cleaned.beats[1].shots[0].scene.screen.items[0].icon, 'map-pin');
  assert.equal(cleaned.beats[1].shots[0].scene.screen.result.text, 'Sent for bank verification');
  assert.equal(cleaned.beats[1].shots[1].scene.titles.length, 4);
});

test('single-shot repairs only the failed beat and keeps valid beats intact', async () => {
  const session: any = {
    id: 'test_partial',
    topic: 'Test',
    genre: 'tech',
    brand: 'DYC',
    storyboard: { title: 'Test', scenes: [{ type: 'hook', narration: 'ek do teen' }, { type: 'cta', narration: 'follow karo' }] },
    timeline: { segments: [{ startFrame: 0, durationInFrames: 90, wordFrames: [0, 30, 60] }, { startFrame: 90, durationInFrames: 90, wordFrames: [0, 30] }] },
  };
  let calls = 0;
  const mockAi = {
    name: 'mock',
    json: async () => {
      calls += 1;
      if (calls === 1) {
        return JSON.stringify({
          version: 'kit/1',
          header: { series: 'SYS', topic: 'Test', brand: 'DYC' },
          assets: [{ id: 'story', prompt: 'Wide scene of a desk with a phone.' }, { id: 'story-2', reference: 'story', prompt: 'Close view of the phone screen.' }],
          beats: [
            { scenes: [0, 0], shots: [{ scene: { kind: 'story', image: 'story', focus: { x: 0.5, y: 0.5 } } }] },
            { scenes: [1, 1], shots: [{ scene: { kind: 'cta', kicker: 'K', line: 'L', followAt: '99@99' } }] },
          ],
        });
      }
      return JSON.stringify({ scenes: [1, 1], shots: [{ scene: { kind: 'cta', kicker: 'K', line: 'L', followAt: '1@1' } }] });
    },
  };
  const res = await runAutomaticDirector(session, () => {}, { directorMode: 'single', storyPictures: 'two', clients: { ai: mockAi } });
  assert.equal(calls, 2, 'must repair only the 1 failed beat without re-running valid beat 0 or outline');
  assert.equal(res.spec.beats.length, 2);
});
