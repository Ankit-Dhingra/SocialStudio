import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captionIssues, cleanCaption, countHashtags, writeCaption } from '../src/modules/ai-script/post-caption.js';

test('captions from the model are tidied and kept within Instagram limits', () => {
  assert.equal(cleanCaption('"Why your toll gets cut twice\\nFASTag explained.\\n\\n\\n\\n#fastag #tech"'),
    'Why your toll gets cut twice\nFASTag explained.\n\n#fastag #tech');
  const many = `Hook\n\n${Array.from({ length: 35 }, (_, i) => `#tag${i}`).join(' ')}`;
  assert.equal(countHashtags(cleanCaption(many)!), 30, 'extra hashtags are dropped from the end');
  assert.equal(cleanCaption('x'.repeat(2500))!.length, 2200);
  assert.equal(cleanCaption('   '), undefined);
  assert.equal(cleanCaption(42), undefined);
});

test('a caption Instagram would refuse cannot be saved', () => {
  assert.deepEqual(captionIssues('Fine caption #one #two'), []);
  assert.match(captionIssues('x'.repeat(2201)).join(' '), /2,200 characters/);
  assert.match(captionIssues(Array.from({ length: 31 }, (_, i) => `#t${i}`).join(' ')).join(' '), /at most 30 hashtags/);
});

test('the caption writer reads the Roman script and never throws', async () => {
  let asked = '';
  const caption = await writeCaption({ title: 'FASTag', hook: 'टोल', roman: { hook: 'Toll plaza par' } }, 'QA Tech',
    async (prompt, system) => { asked = prompt + system; return '{"caption": "Ever paid toll twice?\\nHere is why.\\n\\n#fastag #india"}'; });
  assert.equal(caption, 'Ever paid toll twice?\nHere is why.\n\n#fastag #india');
  assert.match(asked, /Toll plaza par/);
  assert.match(asked, /Follow QA Tech for more/);
  assert.equal(await writeCaption({ hook: 'x' }, 'QA', async () => { throw new Error('rate limit'); }), undefined);
  assert.equal(await writeCaption({ title: 'empty' }, 'QA', async () => 'unused'), undefined, 'no script, no call');
});

test('a reply with raw line breaks inside the JSON string still gives the caption', async () => {
  const { captionFromReply } = await import('../src/modules/ai-script/post-caption.js');
  assert.equal(captionFromReply('{"caption": "Ever wonder how FASTag works? 🚗\nRFID talks to the reader.\n\n#fastag"}'),
    'Ever wonder how FASTag works? 🚗\nRFID talks to the reader.\n\n#fastag');
  assert.equal(captionFromReply('```json\n{"caption": "Say \\"hi\\"\\nok"}\n```'), 'Say "hi"\nok');
  assert.equal(captionFromReply('Just a caption #tag'), 'Just a caption #tag');
});

test('a reply cut off before its closing quote still gives the caption', async () => {
  const { captionFromReply } = await import('../src/modules/ai-script/post-caption.js');
  assert.equal(captionFromReply('{"caption": "Toll in 2 seconds?\n\n#FASTag #Engineering'), 'Toll in 2 seconds?\n\n#FASTag #Engineering');
});
