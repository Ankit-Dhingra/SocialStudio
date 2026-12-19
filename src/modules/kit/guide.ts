// The Visual Director guide: how to turn ANY approved narration into a scene-kit reel spec.
// Used three ways: the ChatGPT source pack, the copy-paste prompt, and the automatic director (in per-kind pieces).
import { genreGuide, genreOf } from './genres.js';
import { iconGroups } from './icons.js';

/** The guide's opening for a genre: what the reel is, its shape, the rules and the genre's own vocabulary. */
export function guideIntroFor(genre?: string) {
  const g = genreOf(genre);
  return `# Behind The Tech — Visual Director (scene kit v2)

You direct the visuals of a vertical (1080×1920) Hinglish explainer reel. ${g.intro} The voiceover is already recorded and timed word by word.
You do NOT draw pixels. You pick scene kinds from a fixed kit, fill their content, and tie every change to a spoken word (a cue).
The kit renders the look automatically (the reel's theme: colours, fonts, cards, glows, kinetic captions, music and sound effects). Never describe colours or style.

## The reel shape (every topic)
1. STORY HOOK (first narration scenes): one AI illustration of a real-life moment from the script (a place, a person, a vehicle, a shop). Overlays appear on the spoken words: a big title, people, a counter, notifications, a question. The illustration is only a backdrop; everything that moves is an overlay.
2. The camera dives into the story's key prop (phone, coin jar, test tube, old map, shop counter) and the reel cuts to the explanation canvas.
3. ${g.middle} Same names, values and objects throughout the reel.
4. PAYOFF: back to the SAME illustration (grade "warm") with 3–4 takeaway cards.
5. CTA.

## Non-negotiable rules
- Mute-proof: a viewer with sound off must understand the reel. Every step shows its action as on-screen text (a title, a sub-label, a note, a chip). Numbers and values are on screen.
- One action at a time: one thing moves or appears, THEN the next. Never animate two unrelated things on the same word.
- Continuity: reuse the script's own names and values (₹180, "Rahul", "10:00 AM", "1857") in the story, the explanation and the payoff. Nodes keep the same id inside a scene.
- Accuracy: show only what the narration says. Mark illustrations honestly (sub: "example", "simplified"). No invented internals, no invented numbers.
- Headings: a short, crisp **English** phrase of 2–5 words (e.g. "Local demand", "City map", "How it works"), under ~26 characters so it stays on one big line. Never a single vague word, and never translate UI headings into Hinglish.
- Text: crisp, scannable **English ONLY** for all on-screen visual labels, nodes, cards, charts, records, chips, sub-labels, and verdicts (voiceover and bottom captions keep the reel's spoken language). Never Devanagari on screen. Keep labels short (limits below are enforced).
- Visual richness (motion-design quality): make scenes feel alive like a top explainer reel — use real brand "logo"s whenever a named company/product appears, add "sub" numbers/states when the narration gives them, and use rich widgets ("phone" screens, "counter", "gauges", "notifications", moving "packet"s, "state" changes, "focusChip") whenever they fit the narration. Never settle for bare, sparse boxes.
- Real logos: whenever something on screen is a real company or product (PhonePe, HDFC Bank, Zerodha, NASA, Uber), set "logo" to its proper name. The studio finds the official logo automatically; generic things use an icon instead.
- Cover every narration scene exactly once, in order, with beats.

${genreGuide(genre)}`;
}
export const guideCues = `## Cues (timing)
Every "at" / "until" / "doneAt" / "highlightAt" / "zoomAt" / "shake" / "lockAt" / "strikeAt" / "endAt" / "lineAt" / "followAt" / "holdUntil" / "rainAt" field is a cue string.
- "S@N": word N (0-based) of narration scene S. PREFER THIS FORM. Copy S and N from the numbered word list.
- "S:phrase": first occurrence of that exact phrase (as spoken, same script) in scene S. "S:phrase#2" = second occurrence.
- Add "+F" or "-F" to shift by F frames (30 fps): "6@14+12".
- A cue must fall inside its beat (or shot). Times inside a shot are measured from that shot's start automatically.
- Put the visual change ON the word that says it: the packet starts on "bheja", the node turns red on "offline", the counter runs on "1,000".
- A packet needs about 30–40 frames to travel. Give "until" when the next action is close.`;

export const guideStructure = `## JSON structure
{
  "version": "kit/1",
  "header": { "series": "System design", "topic": "<short topic, e.g. UPI>", "brand": "Behind The Tech" },
  "assets": [ { "id": "story", "prompt": "<image scene description, see Images>" } ],      // 1–2 images
  "chapters": { "labels": ["Storage","Processing","Timestamp"], "until": "<cue where payoff starts>",
                "marks": [ { "index": -1, "at": "<cue>" }, { "index": 0, "at": "<cue>" } ] },   // optional chapter strip
  "beats": [
    { "scenes": [0, 1], "shots": [ { "scene": { "kind": "story", ... } } ] },
    { "scenes": [2, 2], "shots": [ { "scene": { "kind": "phone", ... } }, { "at": "2@20", "scene": { "kind": "cards", ... } } ] }
  ]
}
- beats[].scenes = [first, last] narration scene indexes (inclusive). Beats must cover 0..last scene in order, no gaps.
- A beat has 1–3 shots. The first shot has no "at". A later shot cuts in at its "at" cue. Group 1–3 narration scenes in a beat when they explain one mechanism (keeps the same diagram on screen).
- Chapters (optional): 2–4 short labels for the principles; marks switch the highlighted label (-1 = none). The strip hides during story shots.`;

export const kindGuides: Record<string, string> = {
  story: `### kind "story" — illustration + timed overlays (hook and payoff)
{ "kind": "story", "image": "<asset id>", "focus": { "x": 0.5, "y": 0.42 }, "grade": "night" | "day" | "warm",
  "zoomAt": cue,            // camera pushes into the focus prop (use on the last hook beat, before the dive into tech)
  "shake": cue,             // short screen shake (overload, crash, impact)
  "title": { "text": "≤26 chars", "accent": "≤16 chars (red)", "at": cue, "until": cue },        // e.g. "7 DIN" + "OFFLINE", "₹180" + "KAHAN GAYE?"
  "focusChip": [ { "text": "≤22", "tone": "red|green|amber|cyan|purple|white", "at": cue } ],   // status chip above the prop; each replaces the previous ("✕ No network" → "● Internet ON"); 2–4 chips, max 8
  "people": { "names": ["Maa","Rahul",...2–20], "label": "≤24", "at": cue },                      // avatar row (senders, riders, customers)
  "counter": { "to": 1000, "label": "≤20", "at": cue },                                           // green pill counting up, shown next to people.label
  "notifications": { "app": "WhatsApp", "logo": "WhatsApp", "at": cue, "every": 7,
      "items": [ { "who": "≤24", "text": "≤40", "time": "≤16", "logo": "<brand if the sender is a company>" } ×2–10 ], "remaining": { "from": 1000, "to": 640, "label": "≤20" } },  // phone notification stack
  "question": { "text": "≤40", "accent": "≤20 (amber)", "at": cue },                             // the hook question
  "card": { "who": "≤24", "text": "≤40", "time": "≤16 (optional)", "altTime": "≤24", "at": cue, "highlightAt": cue },   // one message/receipt card; omit "time" if no clock time fits
  "takeaways": { "title": { "kicker": "✓ HOW IT WORKS", "text": "≤48", "tone": "green", "at": cue },
      "items": [ { "text": "≤40", "icon": "<icon>", "tone": "<tone>", "at": cue } ×2–4 ], "note": { "text": "≤48", "at": cue } },   // payoff only (keep concise so the picture stays visible)
  "move": "push" | "pull" | "pan-left" | "pan-right" | "still",                                    // camera move on the first image (default push)
  "poses": [ { "image": "<asset id>", "at": cue, "focus": { "x": 0.5, "y": 0.5 }, "move": "<move>" } ×≤5 ],   // MOTION COMIC: cut to another pose / camera angle on a spoken word
  "fx": ["steam" | "rain" | "snow" | "dust" | "sparkle" | "fireflies" ×≤2] }                         // moving atmosphere over the image
- focus = where the key prop is in the image (0–1, from top-left). The dive transition and focusChip use it. Describe the prop's position in the image prompt so it matches (e.g. "phone held up at upper-right").
- Title/people disappear when notifications or card start. Keep "title" on screen for at least ~2.5–3 seconds (never hide it after 1 second) unless notifications/card replace it. For **app, order, bill, payment, or message** hooks, actively dramatize the opening image with believable UI overlays (e.g. a crisp "card" alert/receipt or "notifications" stack + tonal ✕/●/✓ focusChips + contrasting title/question "accent" + "shake" on twist). For **science, history, or everyday facts** with no app/payment/message moment, never invent fake phone alerts — use crisp title + accent, tonal focusChip state shifts, question, fx, and camera framing cuts.
- Payoff: same image id as the hook (or a pose of it), grade "warm", only "takeaways".
- MOTION COMIC (makes the story feel animated): give the hook 2–4 poses of the same scene, cut on the words where the action changes — wide shot of everyone → medium shot as the phone comes out → close-up of the hand/phone. Mix camera moves (push, pan, pull) so consecutive poses move differently. Add fx when the place has it (chai/food → steam, monsoon → rain, hills in winter → snow, sunset/old room → dust, night village → fireflies, money/success → sparkle).`,

  phone: `### kind "phone" — a phone screen (+ optional side panel)
{ "kind": "phone", "title": { "kicker": "❌ NAIVE APPROACH", "text": "≤48", "tone": "red" },
  "app": { "name": "≤20", "logo": "<logo>" },
  "screen": { "type": "steps", "counter": { "to": 1000, "label": "≤12", "at": cue },
              "items": [ { "label": "≤18", "icon": "<icon> or 1 emoji", "tag": "≤8", "tone": "<tone>", "at": cue } ×1–5 ],
              "result": { "text": "≤32", "tone": "red", "at": cue } }
        OR { "type": "chat", "title": "≤16", "items": [ { "who": "≤16", "text": "≤28", "time": "≤14", "logo": "<brand if the sender is a company>" } ×1–6 ],
              "highlightAt": cue, "flip": { "to": "≤14", "at": cue, "tone": "red" } }     // flip = every time changes (wrong-time bugs, price changes)
        OR { "type": "summary", "heroLabel": "≤18", "heroValue": "≤14", "heroTone": "<tone>", "change": { "to": "≤14", "tone": "<tone>", "at": cue },
              "items": [ { "label": "≤26", "value": "≤14", "icon": "<icon>", "tone": "<tone>", "at": cue, "strikeAt": cue } ×1–5 ],
              "status": { "text": "≤22", "tone": "<tone>", "at": cue } },                 // fare/bill/balance/receipt card with animated total change
  "side": { "heading": "≤24", "at": cue, "gauges": [ { "label": "≤14", "from": 0–100, "to": 0–100, "at": cue } ×≤3 ],
            "alert": { "text": "≤20", "sub": "≤48", "at": cue } },                          // resources, load, battery, latency
  "notes": [ { "text": "≤36", "tone": "<tone>", "solid": true, "at": cue, "until": cue } ×≤3 ],
  "rainAt": cue }                                                                           // packets pour into the phone
Use for: what the user sees, naive approaches, app-side processing, payment/checkout steps, chat lists.`,

  cards: `### kind "cards" — numbered principles / steps
{ "kind": "cards", "title": { "kicker": "✓ THE FIX", "text": "≤48", "at": cue },
  "items": [ { "title": "≤28", "icon": "<icon>", "tone": "<tone>", "at": cue, "note": "≤32", "doneAt": cue } ×2–4 ] }
Each card appears on the word that names it; "doneAt" adds a ✓ and shows the note (use when the narration recaps).`,

  flow: `### kind "flow" — the mechanism: nodes, routes, glowing packets
{ "kind": "flow",
  "titles": [ { "kicker": "FLOW", "text": "≤48" }, { "kicker": "01 · STORAGE", "text": "≤48", "at": cue } ],  // later titles replace earlier ones
  "frame": "none" | "phone",                // "phone" = everything happens inside the user's device (single column)
  "nodes": [ { "id": "server", "kind": "person|service|store|device", "label": "≤20", "sub": "≤22", "logo": "<logo>", "icon": "<icon>", "look": "<store look>",
               "col": 0|1, "row": 0|1|2, "at": cue } ×1–5 ],
  "links": [ { "from": "a", "to": "b", "at": cue, "twoWay": true } ×≤6 ],      // twoWay = separate lanes for request and reply/ACK
  "ticker": [ { "text": "≤16", "tone": "<tone>", "at": cue } ×≤8 ],           // clock/day/price chip at top-right (MON 10:00 AM → SUN 6:00 PM)
  "lists": [ { "title": "≤28", "at": cue, "rows": [ { "id": "≤12", "at": cue, "states": [ { "text": "≤12", "tone": "<tone>", "at": cue } ×1–4 ] } ×1–4 ] } ×≤2 ],
  "events": [ ...≤40 ] }
Grid: 2 columns × 3 rows. col 0 = x left, col 1 = x right; row 0 top, row 2 bottom. One node per cell. Put the main path vertically in col 0 (top → bottom: sender → service → receiver) and side systems (store, cache, bank) in col 1.
When "lists" are used, only col 0 holds nodes (lists take the right column). frame "phone": only col 0, rows 0–2.
Node kinds: person (avatar from label), service (a system, app, organisation or process; use logo or icon), store (a container with a live count), device (phone/card/terminal; icon).
Store "look": cylinder (database/queue/cache, tech only), jar (savings growing, fills with coins), piggy, wallet, bank, vault, book, beaker (liquid level), globe, box. The count fills it. Follow the genre's look rule.
Events:
- { "type": "packet", "from", "to", "at", "until", "label": "≤18", "tone", "lock": true, "count": 1–20, "every": frames, "fail": true, "holdUntil": cue }  — needs a link between from and to (either direction). count>1 = a stream.
- { "type": "state", "node", "state": "idle|active|processing|success|warning|error", "sub": "≤26", "at" }  — node border/glow + new sub-label.
- { "type": "count", "node", "from", "to", "at", "until" }  — animates a store's number.
- { "type": "badge", "node", "text": "≤20", "tone", "at", "until" }  — chip on a node's corner ("⏳ 30 din tak", "TTL 5s").
- { "type": "tag", "node", "text": "≤18", "tone", "lock": true, "at", "until" }  — label parked next to a node (payload waiting, "Encrypted").
- { "type": "break", "from", "to", "at", "until" }  — the link turns red with ✕ (offline, timeout, network drop).
- { "type": "note", "text": "≤36", "tone", "solid": true, "place": "bottom|left", "sub": "≤40", "strike": true, "at", "until" }  — explanation chip; "left" = boxed side note (use with frame "phone").
Tips: 3–5 nodes max. Show the happy path first, then the failure (break / fail / error), then the fix (retry, ACK, cache hit). A long mechanism can span 2–3 narration scenes in one flow beat with changing titles.`,

  record: `### kind "record" — one object's fields (a message, a payment, a cache entry, a token)
{ "kind": "record", "title": { "kicker": "03 · TIMESTAMP", "text": "≤48", "tone": "green" },
  "header": { "who": "≤20", "text": "≤32", "logo": "<logo>" },
  "fields": [ { "key": "≤16", "value": "≤18", "tone": "<tone>", "at": cue, "lockAt": cue, "strikeAt": cue } ×1–5 ],
  "timeline": { "from": "≤10", "to": "≤10", "note": "≤20", "at": cue, "endAt": cue },
  "note": { "text": "≤36", "tone": "<tone>", "at": cue } }
Use for metadata that travels with data (timestamps, IDs, idempotency keys, TTL, status), or a correct/incorrect value comparison (strikeAt).`,

  window: `### kind "window" — only a slice of a big dataset is processed (pagination, virtual lists, batching, sharding)
{ "kind": "window", "title": { ... }, "store": "≤20", "total": "≤10", "visible": 2–10, "at": cue, "label": "≤22",
  "gauge": { "label": "≤12", "from": 94, "to": 14, "at": cue }, "teaser": { "text": "≤24", "emoji": "🤔", "at": cue } }
teaser = dims the scene and teases the next problem ("Ek aur problem…").`,

  chart: `### kind "chart" — numbers over time (growth, decline, two options side by side)
{ "kind": "chart", "title": { "kicker": "HISAAB", "text": "≤48" }, "type": "line" | "bar", "unit": "₹", "suffix": " lakh",
  "labels": ["Saal 0","5","10","15","20"],                       // 2–12 x-axis labels (≤8 chars)
  "series": [ { "label": "≤18", "tone": "green", "values": [0, 4, 11, 24, 50] } ×1–2 ],   // one value per label, same unit
  "at": cue, "until": cue,                                       // the line draws (or bars grow) from at to until
  "marks": [ { "index": 4, "series": 0, "text": "≤22", "tone": "amber", "at": cue } ×≤3 ],   // callout on one point
  "note": { "text": "≤36", "tone": "<tone>", "at": cue } }
Use for compounding, prices over years, population, temperature, anything with a trend. Values must come from the script (or be marked "example").`,

  compare: `### kind "compare" — A vs B
{ "kind": "compare", "title": { "text": "≤48" },
  "left":  { "label": "≤18", "value": "≤14", "sub": "≤28", "amount": 12, "icon": "<icon>", "logo": "<logo>", "tone": "red", "at": cue },
  "right": { "label": "≤18", "value": "≤14", "sub": "≤28", "amount": 38, "icon": "<icon>", "tone": "green", "at": cue },
  "verdict": { "text": "≤32", "tone": "green", "at": cue } }
value = what is shown big ("₹12 lakh", "8 min", "3×"). amount (optional, both sides) draws bars to scale. Use for FD vs SIP, old vs new, myth vs fact, then vs now.`,

  stat: `### kind "stat" — one huge number
{ "kind": "stat", "kicker": "😮 FACT", "value": 38, "decimals": 0, "prefix": "₹", "suffix": " lakh", "label": "≤40", "icon": "<icon>", "tone": "green",
  "at": cue, "until": cue,                                       // counts up from 0 between at and until
  "context": [ { "text": "≤40", "tone": "<tone>", "at": cue } ×≤3 ] }   // lines that make the number relatable
Use for the single most surprising number. One stat per idea.`,

  timeline: `### kind "timeline" — events in time order
{ "kind": "timeline", "title": { "text": "≤48" },
  "items": [ { "when": "≤10", "text": "≤28", "sub": "≤36", "icon": "<icon>", "tone": "<tone>", "at": cue } ×3–5 ] }
At least 3 points (2 dates are not a timeline: use "compare" instead). when = "1857", "Saal 1", "10:00 AM", "Day 3". Each item lights up on its word and the line grows to it. Use for history, product launches, life cycles, a day in order.`,

  diagram: `### kind "diagram" — one thing and its labelled parts
{ "kind": "diagram", "title": { "text": "≤48" },
  "center": { "label": "≤20", "sub": "≤24", "icon": "<icon>", "logo": "<logo>", "tone": "cyan", "at": cue },
  "parts": [ { "label": "≤18", "sub": "≤26", "icon": "<icon>", "tone": "<tone>", "at": cue } ×2–6 ],   // placed around the centre, clockwise from the top
  "note": { "text": "≤36", "tone": "<tone>", "at": cue } }
Use for anatomy (the heart and its parts), what an SIP is made of, the parts of a system, the causes of an event.`,

  list: `### kind "list" — ranked top-N / checklist / key points with right-side value badges
{ "kind": "list", "title": { "kicker": "KEY POINTS", "text": "≤48" }, "numbered": true,
  "items": [ { "label": "≤34", "sub": "≤32", "value": "≤12", "icon": "<icon>", "logo": "<logo>", "tone": "<tone>", "at": cue, "highlightAt": cue } ×2–6 ],
  "note": { "text": "≤36", "tone": "<tone>", "at": cue } }
Use for ranked lists, rules, mistakes, causes, conditions, trade-offs or facts (with optional right-side badges like "3×", "₹500", "1853"). Keep labels crisp and complete (put extra detail in "sub"). Keep at least 2 items in every list shot (never split into 1-item shots).`,

  calc: `### kind "calc" — step-by-step math or logic breakdown ending in a highlighted result
{ "kind": "calc", "title": { "kicker": "THE MATH", "text": "≤48" },
  "steps": [ { "op": "+|-|×|÷|→", "label": "≤24", "value": "≤16", "sub": "≤28", "icon": "<icon>", "tone": "<tone>", "at": cue } ×2–5 ],
  "result": { "label": "≤22", "value": "≤18", "sub": "≤32", "tone": "<tone>", "at": cue },
  "note": { "text": "≤36", "tone": "<tone>", "at": cue } }
Omit "op" on the first step. Use for any fee/EMI/interest/ratio/formula/scale/load calculation grounded in the narration.`,

  cta: `### kind "cta" — the last scene
{ "kind": "cta", "kicker": "SYSTEM DESIGN · REELS", "line": "≤40", "lineAt": cue, "followAt": cue }   // followAt on the word "follow"
- kicker and line are filled in by the studio (the genre's label and promise; the channel name and Follow button are drawn too). You only choose lineAt and followAt.`,
};

export const guideVocabulary = `## Allowed values
tone: cyan (data moving / active), purple (processing), green (success / online / correct), amber (waiting / warning), red (error / wrong / offline), white.
icon: prefer the most specific real-world Lucide icon name in kebab-case (1,500+ icons are supported, e.g. "cooking-pot", "heart-pulse", "train-front", "flame", "microscope", "landmark" — any valid Lucide name works; common examples below). If nothing fits, leave "icon" out for a neutral symbol.
${Object.entries(iconGroups).map(([group, names]) => `  ${group}: ${names.join(', ')}`).join('\n')}
sub (under a label): one short fact the narration gives, such as a number, a role or a state ("₹50 per car", "Toll plaza", "Offline"). Never the icon, the shape or the box kind ("server", "database", "cylinder", "device"), and never the label again; leave it out rather than repeat.
logo: the company/product name as people write it ("HDFC Bank", "Google Pay", "Apache Kafka"). Use it for every real brand; omit it for generic components (they get an icon).
Kicker convention: follow the genre's kicker style above (e.g. "❌ PROBLEM", "✓ THE FIX", "01 · <IDEA>").
Headings & values: use crisp **English** only on screen (keep Hinglish for voiceover and bottom captions). NEVER use generic filler headings like "Possible design" or "Overview" — name what THIS specific step does. Never stamp robotic disclaimers like "Illustrative", "Illustrative example", "Simplified", "Simplified model", or "Not real formula" anywhere on screen (caveats belong in the caption). Never repeat a label inside its value ("Citywide orders" → "Orders"), and never write vague placeholder values ("Count", "Check", "Available", "Status") — write concrete states, short rules, or numbers from the narration.`;

export const guideImages = `## Images (assets, max 10)
- CHARACTER SHEETS FIRST: one asset per recurring person (or group), { "id": "rahul-sheet", "role": "character", "prompt": "<the character bible>" }. The character bible fixes the look: age, build, face, hair, skin tone, exact clothes and colours, accessories ("Rahul: 26, slim, short neat black hair, light stubble, mustard-yellow hoodie over a white T-shirt, dark blue jeans, white sneakers, black digital watch"). A sheet is never shown; it is the reference for every pose.
- POSES: each story image sets "reference": "<sheet id>" and repeats the character bible inside its prompt, then the scene, the pose and the camera ("wide shot", "medium shot", "close-up of his hand holding the phone", "over-the-shoulder"). 2–4 poses for the hook, 1 for the payoff.
- ANIMATION FRAMES (best motion): for the key hook shot, add 1–2 variants of the SAME frame with "reference": "<that story image id>" and a prompt that says only what changes ("same shot, now Aman laughs with his head back and Rahul lifts his phone"). Cut between them on the spoken words; the background stays still while the people act, like an animated film.
- When the story jumps years ahead, add a second sheet for the older look ("Rahul at 46: grey temples, fuller face, reading glasses") and use it for those poses.
- prompt = only the scene: who, where, time of day, the key prop and WHERE it is in the frame, the emotion. 2–5 sentences. The channel style (illustration look, no text, portrait, empty top/bottom) is appended automatically — do not repeat it.
- Ground it in the script's own situation (Manali dhaba, toll plaza at night, dark store aisle, metro station). Indian context.
- The key prop must be large and clearly placed (e.g. "phone held up at upper-right", "FASTag sticker on the windshield, centre"), and set "focus" to match.
- Never ask for text, numbers, logos or readable screens in the image. Those are overlays.`;

export const guideImagesTwo = `## Images (assets: exactly 2)
- Every reel uses exactly TWO story images (no character sheet); the camera ("frame": "wide" | "medium" | "close", "focus", "move") and the overlays make the other shots.
- "story" = the WIDE establishing shot: every person, the place and the key object clearly visible. Start the prompt with a fixed description of each person: name, age, build, face, hair, skin tone, exact clothes and colours ("Rahul: 26, slim, short neat black hair, light stubble, mustard-yellow hoodie over a white T-shirt, dark blue jeans").
- "story-2" = the KEY MOMENT of THIS script (what the narration says happens, never a guess), with "reference": "story" (it is drawn from the first picture, so the people stay the same). Repeat the same person descriptions WORD FOR WORD, then the new action ("Rahul looks down at his phone as the SMS arrives"). Same place.
- Only when the key moment happens in a DIFFERENT place or years later (history, a life story), add "place": "new" to story-2 and describe the new place, and any change of age or clothes. The people still come from "story"; the background does not.
- The payoff reuses "story" (warm grade); never ask for a third picture.
- In story beats, cut between "wide", "medium" and "close" framings on spoken words (via "frame" on the scene and poses) and never hold one framing longer than 4 seconds.
- prompt = only the scene: who, where, time of day, the key prop and WHERE it is in the frame, the emotion. 2–5 sentences. The channel style (illustration look, no text, portrait, empty top/bottom) is appended automatically — do not repeat it.
- Ground it in the script's own situation (Manali dhaba, toll plaza at night, dark store aisle, metro station). Indian context.
- The key prop must be large and clearly placed (e.g. "phone held up at upper-right", "FASTag sticker on the windshield, centre"), and set "focus" to match.
- Never ask for text, numbers, logos or readable screens in the image. Those are overlays.`;

export const guideOutput = `## Output
Return exactly ONE JSON object (the reel spec). In ChatGPT: inside a single \`\`\`json code block, no prose. Check before returning: every narration scene covered once in order; every cue uses a real scene and word index; every node/link/asset id exists; text limits respected; no Devanagari on screen.`;

export function fullGuide(genre?: string) {
  return [guideIntroFor(genre), guideCues, guideStructure, '## Scene kinds', ...Object.values(kindGuides), guideVocabulary, guideImages, guideOutput].join('\n\n');
}
