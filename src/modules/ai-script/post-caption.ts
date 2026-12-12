// The Instagram caption for a reel: written in English with the script (one call), or on its own for pasted and older
// scripts. The creator can edit it after the render; publishing (later) posts it as is.

import { spokenKeys } from './script-versions.js';

/** Instagram's limits for a caption. */
export const captionLimits = { chars: 2200, hashtags: 30 } as const;

/** What a caption should look like; shared by the script prompt and the caption-only call. */
export const captionRules = (brand: string) => [
  'Written in clear, simple English for an Indian audience (no Devanagari, no Hinglish sentences).',
  'Line 1: a hook that makes people stop scrolling, at most 90 characters, different from the title.',
  'Then 2–3 short lines with the key takeaway of the reel, in plain words, with no made-up numbers.',
  `Then one short question that invites comments, and the line "Follow ${brand} for more."`,
  'Then an empty line and 5–8 relevant hashtags (one word each, no spaces), mixing broad and topic-specific ones.',
  'At most 2 emojis in the whole caption. Under 600 characters before the hashtags. Lines are separated by \\n.',
];

const hashtagPattern = /#[\p{L}\p{N}_]+/gu;

export const countHashtags = (text: string) => text.match(hashtagPattern)?.length ?? 0;

/** Problems that stop a caption from being saved (Instagram would refuse it). */
export function captionIssues(text: string): string[] {
  const issues: string[] = [];
  if (text.length > captionLimits.chars) issues.push(`Keep the caption under ${captionLimits.chars.toLocaleString('en-IN')} characters (it has ${text.length.toLocaleString('en-IN')}).`);
  const tags = countHashtags(text);
  if (tags > captionLimits.hashtags) issues.push(`Instagram allows at most ${captionLimits.hashtags} hashtags (this has ${tags}).`);
  return issues;
}

/** Tidies a caption from the model: plain line breaks, no stray quotes or fences, within Instagram's limits. */
export function cleanCaption(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  let text = raw.replace(/\r\n?/g, '\n').replace(/\\n/g, '\n').replace(/^```\w*\s*|\s*```$/g, '').trim().replace(/^"(.*)"$/s, '$1').trim();
  text = text.split('\n').map(line => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n');
  if (!text) return undefined;
  // Extra hashtags beyond Instagram's limit are dropped from the end.
  let seen = 0;
  text = text.replace(hashtagPattern, tag => (++seen > captionLimits.hashtags ? '' : tag)).replace(/[ \t]+\n/g, '\n').trim();
  return text.length > captionLimits.chars ? text.slice(0, captionLimits.chars).trimEnd() : text;
}

type Ask = (prompt: string, system: string) => Promise<string>;

/** The caption out of the model's reply: valid JSON, JSON with raw line breaks inside the string, or plain text. */
export function captionFromReply(reply: string): string {
  const stripped = reply.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const json = stripped.slice(stripped.indexOf('{'), stripped.lastIndexOf('}') + 1);
  try { const parsed = JSON.parse(json); if (typeof parsed?.caption === 'string') return parsed.caption; } catch { /* repaired below */ }
  // Raw line breaks inside the string, or a reply cut off before its closing quote and brace.
  const start = /"caption"\s*:\s*"/.exec(stripped);
  if (start) {
    const body = stripped.slice(start.index + start[0].length).replace(/\s*}\s*$/, '').replace(/"\s*$/, '');
    return body.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
  }
  return stripped;
}

/** Writes a caption from a finished script in one call. Never throws: no caption is better than a failed reel. */
export async function writeCaption(script: Record<string, any>, brand: string, ask: Ask): Promise<string | undefined> {
  const words = spokenKeys.map(key => String(script.roman?.[key] || script[key] || '').trim()).filter(Boolean).join('\n');
  if (!words) return undefined;
  const system = [
    'You write Instagram Reel captions. Reply with JSON only: {"caption": "<the caption>"}.',
    'The caption must follow these rules:',
    ...captionRules(brand).map(rule => `- ${rule}`),
  ].join('\n');
  try {
    const reply = await ask(`REEL TITLE: ${script.title ?? ''}\nCHANNEL: ${brand}\nWHAT THE REEL SAYS:\n${words}`, system);
    return cleanCaption(captionFromReply(reply));
  } catch (error) {
    console.warn(`[Caption] Could not write a caption: ${(error as Error).message}`);
    return undefined;
  }
}
