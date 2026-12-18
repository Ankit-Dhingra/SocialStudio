import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminDecision, ownerOnly } from '../server/admin-auth.js';
import { istBoundaries, paymentsMode } from '../server/overview.js';

test('only the owner, signed in with two-factor, gets into admin', () => {
  assert.equal(adminDecision(false, 3), 'hidden', 'other users never see admin, even with 2FA');
  assert.equal(adminDecision(true, -1), 'needs-2fa', 'the owner without 2FA is turned away');
  assert.equal(adminDecision(true, Number.NaN), 'needs-2fa');
  assert.equal(adminDecision(true, 0), 'ok');
  assert.equal(adminDecision(true, 600), 'ok');
});

test('the admin gate answers 404 for others and 403 without 2FA', () => {
  const run = (owner: boolean, age: number) => {
    let status = 0; let body: any = null; let passed = false;
    const res: any = { locals: { studioOwner: owner }, status(code: number) { status = code; return this; }, json(value: unknown) { body = value; return this; } };
    ownerOnly(() => age)({} as any, res, () => { passed = true; });
    return { status, body, passed };
  };
  assert.deepEqual(run(false, 5), { status: 404, body: { error: 'Not found.' }, passed: false });
  const no2fa = run(true, -1);
  assert.equal(no2fa.status, 403);
  assert.equal(no2fa.body.code, 'needs-2fa');
  assert.equal(no2fa.passed, false);
  assert.equal(run(true, 2).passed, true);
});

test('days and months start at midnight in India', () => {
  // 12 Dec 2026, 01:00 IST is still 11 Dec in UTC.
  const { day, week, month } = istBoundaries(new Date('2026-12-11T19:30:00Z'));
  assert.equal(day.toISOString(), '2026-12-11T18:30:00.000Z');
  assert.equal(week.toISOString(), '2026-12-05T18:30:00.000Z');
  assert.equal(month.toISOString(), '2026-11-30T18:30:00.000Z');
});

test('payments mode is off without keys for the current Cashfree mode', () => {
  assert.equal(paymentsMode({ mode: 'test', enabled: false }), 'off');
  assert.equal(paymentsMode({ mode: 'test', enabled: true }), 'test');
  assert.equal(paymentsMode({ mode: 'live', enabled: true }), 'live');
});

test('credit changes need a positive amount in quarters, a known reason and a request id', async () => {
  const { creditInput, creditReasons } = await import('../server/users.js');
  const id = '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const ok = creditInput.safeParse({ direction: 'add', credits: 2.5, reason: 'gift', requestId: id });
  assert.ok(ok.success);
  assert.equal(creditReasons.gift, 'Gift from DYC Studio', 'the user sees friendly wording');
  for (const [input, problem] of [
    [{ direction: 'add', credits: 0, reason: 'gift', requestId: id }, /more than 0/],
    [{ direction: 'add', credits: 1.1, reason: 'gift', requestId: id }, /quarters/],
    [{ direction: 'add', credits: 1, reason: 'bribe', requestId: id }, /./],
    [{ direction: 'add', credits: 1, reason: 'gift', requestId: 'x' }, /./],
  ] as const) {
    const result = creditInput.safeParse(input);
    assert.equal(result.success, false);
    assert.match(result.error!.issues[0].message, problem);
  }
});

test('a manual sale needs credits, an amount and how they paid', async () => {
  const { saleInput } = await import('../server/users.js');
  const id = '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const ok = saleInput.safeParse({ planId: 'custom', credits: 500, amount: 10000, method: 'Bank transfer', reference: ' UTR123 ', requestId: id });
  assert.ok(ok.success);
  assert.equal(ok.data.reference, 'UTR123');
  assert.equal(saleInput.safeParse({ planId: 'custom', credits: 5, amount: -1, method: 'UPI', requestId: id }).success, false);
  assert.equal(saleInput.safeParse({ planId: 'custom', credits: 5, amount: 100, method: 'Cheque', requestId: id }).success, false);
});

test('an offer price is charged only while it is on, lower and not ended', async () => {
  const { livePrice } = await import('../../src/modules/accounts/plans.js');
  const now = new Date('2026-12-20T10:00:00Z');
  const plan = { price: 1199, mrp: null, offer: { active: true, price: 899, label: 'New Year offer', endsAt: new Date('2026-12-31T18:29:00Z') } };
  assert.deepEqual(livePrice(plan, now), { price: 899, mrp: 1199, offer: { label: 'New Year offer', endsAt: plan.offer.endsAt } });
  assert.equal(livePrice({ ...plan, offer: { ...plan.offer, label: '' } }, now).offer!.label, 'Save 25%', 'no label shows the saving');
  assert.equal(livePrice(plan, new Date('2027-01-01T00:00:00Z')).price, 1199, 'the normal price comes back after the end date');
  assert.equal(livePrice({ ...plan, offer: { ...plan.offer, active: false } }, now).price, 1199, 'switched off');
  assert.equal(livePrice({ ...plan, offer: { ...plan.offer, price: 1500 } }, now).price, 1199, 'an offer above the price is ignored');
  assert.equal(livePrice({ ...plan, offer: { ...plan.offer, endsAt: null } }, now).price, 899, 'no end date runs until switched off');
  assert.equal(livePrice({ price: 599, mrp: 799, offer: null }, now).mrp, 799);
});

test('the plan form rejects offers that make no sense', async () => {
  const { planInput } = await import('../server/plans.js');
  const base = { name: 'Creator', credits: 40, price: 1199, features: ['40 reels'], popular: true, active: true, sortOrder: 2,
    offer: { active: false, price: null, label: null, endsAt: null } };
  assert.ok(planInput.safeParse(base).success);
  const problem = (offer: object) => planInput.safeParse({ ...base, offer: { ...base.offer, ...offer } }).error?.issues[0].message;
  assert.match(problem({ active: true })!, /offer price/);
  assert.match(problem({ active: true, price: 1199 })!, /below the normal price/);
  assert.match(problem({ active: true, price: 899, endsAt: '2020-01-01T00:00:00Z' })!, /already passed/);
  assert.equal(problem({ active: true, price: 899, endsAt: '2099-01-01T00:00:00Z' }), undefined);
  assert.match(planInput.safeParse({ ...base, price: 99.5 }).error!.issues[0].message, /whole rupees/);
});

test('payment date ranges follow Indian days', async () => {
  const { rangeOf } = await import('../server/payments.js');
  const now = new Date('2026-12-12T10:00:00Z');
  const iso = (range: { start: Date | null; end: Date | null }) => [range.start?.toISOString() ?? null, range.end?.toISOString() ?? null];
  assert.deepEqual(iso(rangeOf({ range: 'today' }, now)), ['2026-12-11T18:30:00.000Z', null]);
  assert.deepEqual(iso(rangeOf({ range: 'lastmonth' }, now)), ['2026-10-31T18:30:00.000Z', '2026-11-30T18:30:00.000Z']);
  assert.deepEqual(iso(rangeOf({ range: 'custom', from: '2026-12-01', to: '2026-12-05' }, now)), ['2026-11-30T18:30:00.000Z', '2026-12-05T18:30:00.000Z'],
    'the "to" day is included in full');
  assert.deepEqual(iso(rangeOf({ range: 'all' }, now)), [null, null]);
  // January: last month is the previous December.
  assert.deepEqual(iso(rangeOf({ range: 'lastmonth' }, new Date('2027-01-05T10:00:00Z'))), ['2026-11-30T18:30:00.000Z', '2026-12-31T18:30:00.000Z']);
});

test('CSV cells are quoted and never run as spreadsheet formulas', async () => {
  const { csvCell } = await import('../server/payments.js');
  assert.equal(csvCell('Creator'), '"Creator"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+91 98'), `"'+91 98"`);
  assert.equal(csvCell(1199), '1199');
  assert.equal(csvCell(null), '');
});

test('the contact inbox opens on new messages and only knows real topics', async () => {
  const { contactQuery } = await import('../server/contact.js');
  assert.deepEqual(contactQuery.parse({}), { status: 'new', topic: 'all', q: '', page: 1 });
  assert.equal(contactQuery.safeParse({ topic: 'Delete my data' }).success, true);
  assert.equal(contactQuery.safeParse({ topic: 'Something else' }).success, false);
});

test('banner input: links, button pairs, end dates and close timing', async () => {
  const { bannerInput, isBannerLink } = await import('../server/banner.js');
  const base = { active: true, message: 'New Year offer: Creator at ₹899', buttonText: null, buttonLink: null, style: 'offer', where: 'both', endsAt: null, reshowHours: 4 };
  assert.equal(bannerInput.safeParse(base).success, true);
  assert.equal(isBannerLink('/pricing'), true);
  assert.equal(isBannerLink('https://dycstudio.in/blog'), true);
  assert.equal(isBannerLink('//evil.example'), false, 'no protocol-relative links');
  assert.equal(isBannerLink('javascript:alert(1)'), false);
  assert.equal(isBannerLink('http://insecure.example'), false);
  assert.equal(bannerInput.safeParse({ ...base, buttonText: 'See packs' }).success, false, 'button text needs a link');
  assert.equal(bannerInput.safeParse({ ...base, buttonText: 'See packs', buttonLink: '/pricing' }).success, true);
  assert.equal(bannerInput.safeParse({ ...base, buttonText: '', buttonLink: '' }).success, true, 'empty button fields mean no button');
  assert.equal(bannerInput.safeParse({ ...base, message: '' }).success, false, 'a live banner needs a message');
  assert.equal(bannerInput.safeParse({ ...base, active: false, message: '' }).success, true, 'an off banner may be empty');
  assert.equal(bannerInput.safeParse({ ...base, endsAt: '2020-01-01T00:00:00Z' }).success, false);
  assert.equal(bannerInput.safeParse({ ...base, reshowHours: 0 }).success, true, '0 = can\'t be closed');
  assert.equal(bannerInput.safeParse({ ...base, reshowHours: 3 }).success, false);
  assert.equal(bannerInput.safeParse({ ...base, style: 'sale' }).success, true, 'red-to-pink sale style');
  assert.equal(bannerInput.safeParse({ ...base, style: 'party' }).success, false, 'unknown styles are refused');
  assert.equal(bannerInput.safeParse({ ...base, icon: 'snowman' }).success, true, 'a chosen icon');
  assert.equal(bannerInput.safeParse({ ...base, icon: 'unicorn' }).success, false, 'unknown icons are refused');
  const noIcon = bannerInput.safeParse(base);
  assert.equal(noIcon.success && noIcon.data.icon, 'auto', 'banners saved before icons existed follow the style');
});

test('the banner icon lists in the server, the site and the admin preview match', async () => {
  const { readFile } = await import('node:fs/promises');
  const { bannerIcons } = await import('../../src/modules/banner/banner.js');
  for (const file of ['../../dashboard/src/components/banner-icons.jsx', '../web/src/components/banner-icons.jsx']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    const list = source.slice(source.indexOf('BANNER_ICONS = ['), source.indexOf('];', source.indexOf('BANNER_ICONS = [')));
    const ids = [...list.matchAll(/\['([a-z]+)',/g)].map(match => match[1]);
    assert.deepEqual(ids, [...bannerIcons], file);
  }
});

test('a closed banner comes back after its hours, or at once after an edit', async () => {
  // The dashboard's rule, checked here so the admin choices behave as promised.
  const rulePath: string = '../../dashboard/src/components/banner-rule.js';
  const { bannerVisible } = await import(rulePath) as { bannerVisible: (banner: object, place: string, closed: object | null, now: number) => boolean };
  const banner = { version: 3, where: 'both', endsAt: null, reshowHours: 4 };
  const now = Date.parse('2026-12-12T12:00:00Z');
  assert.equal(bannerVisible(banner, 'studio', null, now), true);
  assert.equal(bannerVisible({ ...banner, where: 'landing' }, 'studio', null, now), false);
  assert.equal(bannerVisible(banner, 'studio', { version: 3, at: now - 3 * 3_600_000 }, now), false, 'closed 3 h ago, comes back at 4 h');
  assert.equal(bannerVisible(banner, 'studio', { version: 3, at: now - 4 * 3_600_000 }, now), true);
  assert.equal(bannerVisible(banner, 'studio', { version: 2, at: now - 60_000 }, now), true, 'an edit shows it again');
  assert.equal(bannerVisible({ ...banner, reshowHours: 0 }, 'studio', { version: 3, at: now }, now), true, 'can\'t be closed');
  assert.equal(bannerVisible({ ...banner, endsAt: '2026-12-12T11:00:00Z' }, 'studio', null, now), false, 'ended');
});

test('the API meter recognises each paid AI call and only those', async () => {
  const { identifyApiCall, usageFrom } = await import('../../src/modules/usage/api-meter.js');
  const json = (body: object) => ({ method: 'POST', body: JSON.stringify(body) });
  assert.deepEqual(identifyApiCall('https://api.openai.com/v1/responses', json({ model: 'gpt-6.1-terra' })),
    { provider: 'openai', kind: 'text', model: 'gpt-6.1-terra', units: {}, readUsage: 'openai-responses' });
  assert.deepEqual(identifyApiCall('https://api.openai.com/v1/images/generations', json({ model: 'gpt-image-2.6-flare' })),
    { provider: 'openai', kind: 'image', model: 'gpt-image-2.6-flare', units: {}, readUsage: 'image' });
  const imgForm = new FormData(); imgForm.append('model', 'gpt-image-2.6-flare');
  assert.deepEqual(identifyApiCall('https://api.openai.com/v1/images/edits', { method: 'POST', body: imgForm }),
    { provider: 'openai', kind: 'image', model: 'gpt-image-2.6-flare', units: {}, readUsage: 'image' });
  assert.equal(identifyApiCall('https://api.groq.com/openai/v1/chat/completions', json({ model: 'openai/gpt-oss-120b' }))?.model, 'openai/gpt-oss-120b');
  const form = new FormData(); form.append('model', 'whisper-large-v3');
  assert.equal(identifyApiCall('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', body: form })?.kind, 'transcribe');
  assert.deepEqual(identifyApiCall('https://api.sarvam.ai/text-to-speech', json({ text: 'नमस्ते दोस्तों', model: 'bulbul:v4-flash' }))?.units, { characters: 14 });
  assert.equal(identifyApiCall('https://api.sarvam.ai/transliterate', json({ input: 'namaste' }))?.units.characters, 7);
  assert.equal(identifyApiCall('https://api.cloudflare.com/client/v4/accounts/1/ai/run/@cf/black-forest-labs/flux-2-klein-9b')?.model, '@cf/black-forest-labs/flux-2-klein-9b');
  assert.equal(identifyApiCall('https://api.cashfree.com/pg/orders'), null);
  assert.equal(identifyApiCall('https://graph.instagram.com/me'), null);
  assert.equal(identifyApiCall('not a url'), null);
  assert.deepEqual(usageFrom('openai-responses', { usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 40 }, output_tokens: 50 } }),
    { inputTokens: 100, cachedInputTokens: 40, outputTokens: 50 }, 'OpenAI Responses usage records cached tokens');
  assert.deepEqual(usageFrom('openai', { usage: { prompt_tokens: 7, completion_tokens: 3 } }), { inputTokens: 7, outputTokens: 3 });
  assert.deepEqual(usageFrom('whisper', { duration: 31.5 }), { seconds: 31.5 });
});

test('API cost comes from the entered prices, in rupees', async () => {
  const { costOf, priceInput } = await import('../server/usage.js');
  const units = { inputTokens: 2_000_000, outputTokens: 500_000, characters: 25_000, seconds: 1800, images: 3 };
  const row = (over: object) => ({ provider: 'x', kind: 'text' as const, model: 'm', currency: 'USD' as const, input: null, output: null, characters: null, hours: null, image: null, ...over });
  assert.equal(costOf('text', units, row({ input: 0.3, output: 2.5 }), 85), (2 * 0.3 + 0.5 * 2.5) * 85);
  assert.equal(costOf('text', units, row({ input: 0.3 }), 85), null, 'an output price is missing');
  assert.equal(costOf('text', units, row({ input: 0.3, output: 2.5 }), null), null, 'dollars need the rate');
  assert.equal(costOf('voice', units, row({ kind: 'voice', currency: 'INR', characters: 15 }), null), 37.5, '25K characters at ₹15 per 10K');
  assert.equal(costOf('transcribe', units, row({ kind: 'transcribe', hours: 0.111 }), 80), 0.5 * 0.111 * 80);
  assert.equal(costOf('image', units, row({ kind: 'image', currency: 'INR', image: 0 }), null), 0, 'a free tier costs nothing');
  assert.equal(costOf('image', units, undefined, 85), null);
  assert.equal(priceInput.safeParse({ usdToInr: 85, rows: [row({ input: -1 })] }).success, false);
  assert.equal(priceInput.safeParse({ usdToInr: null, rows: [row({ input: 0.3, output: 2.5 })] }).success, true);
});

test('the users list sorts by joined date, reels or spent, either way', async () => {
  const { listQuery } = await import('../server/users.js');
  assert.deepEqual(listQuery.parse({}), { q: '', filter: 'all', page: 1, sort: 'joined', dir: 'desc' }, 'newest users first by default');
  assert.equal(listQuery.parse({ sort: 'reels', dir: 'asc' }).sort, 'reels');
  assert.equal(listQuery.parse({ sort: 'spent', dir: 'desc' }).dir, 'desc');
  assert.equal(listQuery.safeParse({ sort: 'email' }).success, false, 'unknown columns are refused');
  assert.equal(listQuery.safeParse({ sort: 'reels', dir: 'up' }).success, false, 'unknown directions are refused');
});
