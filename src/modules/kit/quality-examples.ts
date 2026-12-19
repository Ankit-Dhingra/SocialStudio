// Compact, English-only structural quality references distilled from our best reference reels (FASTag, WhatsApp, UPI, SIP).
// Passed per scene kind so every reel hits the same choreography bar WITHOUT copying a single topic, name, or layout.

const antiCloneHeader =
  '## Structural Quality Bar (DIFFERENT topic — do NOT clone)\n' +
  'Match this visual density, crisp English labels, logos, counters, state transitions, and word-timed rhythm. ' +
  'NEVER copy its topic, names, numbers, or exact layout — adapt 100% to THIS script and vary choices across reels.';

const techExamples: Partial<Record<string, string>> = {
  story: `{ "kind": "story", "image": "story", "focus": { "x": 0.5, "y": 0.42 }, "grade": "night", "move": "push", "zoomAt": "0@24",
  "title": { "text": "Midnight", "accent": "AUTO PAY", "at": "0@1", "until": "0@15" },
  "focusChip": [
    { "text": "No stopping", "tone": "red", "at": "0@8" },
    { "text": "Tag scanned", "tone": "cyan", "at": "0@12" },
    { "text": "Gate open", "tone": "green", "at": "0@18" }
  ],
  "card": { "who": "Payment Alert", "text": "₹120 debited automatically", "time": "2 sec", "at": "0@19", "highlightAt": "0@22" },
  "question": { "text": "How did that", "accent": "happen so fast?", "at": "0@23" } }`,

  phone: `{ "kind": "phone", "title": { "kicker": "❌ PROBLEM", "text": "All updates at once" }, "app": { "name": "DemoApp", "logo": "Example Brand" },
  "screen": { "type": "steps", "counter": { "to": 500, "label": "events", "at": "1@2" },
    "items": [
      { "label": "Fetch", "icon": "download", "tag": "×500", "tone": "cyan", "at": "1@4" },
      { "label": "Verify", "icon": "shield-check", "tag": "×500", "tone": "purple", "at": "1@8" },
      { "label": "Update UI", "icon": "layers", "tag": "×500", "tone": "amber", "at": "1@12" }
    ],
    "result": { "text": "App slows down", "tone": "red", "at": "1@15" } },
  "side": { "heading": "DEVICE LOAD", "at": "1@3", "gauges": [ { "label": "Memory", "from": 20, "to": 94, "at": "1@8" }, { "label": "CPU", "from": 18, "to": 96, "at": "1@12" } ],
    "alert": { "text": "Overload", "sub": "Queue spikes and screen freezes", "at": "1@15" } },
  "rainAt": "1@2" }`,

  flow: `{ "kind": "flow",
  "titles": [ { "kicker": "01 · DETECT", "text": "Sensor reads tag" }, { "kicker": "02 · VERIFY", "text": "Switch calls bank", "at": "4@0" }, { "kicker": "✓ DONE", "text": "Instant confirmation", "at": "5@0" } ],
  "nodes": [
    { "id": "client", "kind": "device", "label": "Tag", "sub": "Unique ID", "icon": "nfc", "col": 0, "row": 0 },
    { "id": "gateway", "kind": "service", "label": "Reader", "sub": "Lane gate", "icon": "radio", "col": 0, "row": 1 },
    { "id": "switch", "kind": "service", "label": "Payment Switch", "logo": "Example Brand", "col": 1, "row": 1, "at": "4@2" },
    { "id": "ledger", "kind": "store", "label": "Pending Queue", "look": "cylinder", "col": 1, "row": 2, "at": "4@7" }
  ],
  "links": [ { "from": "gateway", "to": "client", "twoWay": true }, { "from": "gateway", "to": "switch", "twoWay": true, "at": "4@2" }, { "from": "switch", "to": "ledger", "twoWay": true, "at": "4@7" } ],
  "ticker": [ { "text": "0 sec", "tone": "cyan", "at": "3@0" }, { "text": "2 sec ✓", "tone": "green", "at": "5@2" } ],
  "events": [
    { "type": "state", "node": "gateway", "state": "active", "sub": "Scanning", "at": "3@3" },
    { "type": "packet", "from": "gateway", "to": "client", "at": "3@4", "until": "3@8", "label": "Ping", "tone": "cyan" },
    { "type": "packet", "from": "client", "to": "gateway", "at": "3@10", "until": "3@14", "label": "Tag ID", "tone": "purple", "lock": true },
    { "type": "break", "from": "switch", "to": "ledger", "at": "4@6", "until": "4@11" },
    { "type": "badge", "node": "ledger", "text": "Retry 30s", "tone": "amber", "at": "4@12" },
    { "type": "count", "node": "ledger", "from": 0, "to": 120, "at": "4@14", "until": "4@18" },
    { "type": "state", "node": "switch", "state": "success", "at": "5@1" },
    { "type": "tag", "node": "client", "text": "Confirmed ✓", "tone": "green", "at": "5@3" }
  ] }`,

  record: `{ "kind": "record", "title": { "kicker": "03 · METADATA", "text": "Original time stays attached", "tone": "green" },
  "header": { "who": "Event #41", "text": "Payload record", "logo": "Example Brand" },
  "fields": [
    { "key": "eventId", "value": "#41", "tone": "cyan", "at": "6@1" },
    { "key": "createdAt", "value": "Mon 10:00 AM", "tone": "green", "at": "6@4", "lockAt": "6@9" },
    { "key": "receivedAt", "value": "Sun 6:00 PM", "tone": "amber", "at": "6@12", "strikeAt": "6@16" }
  ],
  "timeline": { "from": "Mon", "to": "Sun", "note": "6-day gap", "at": "6@5", "endAt": "6@12" },
  "note": { "text": "Created time never overwritten", "tone": "green", "at": "6@17" } }`,
};

const generalExamples: Partial<Record<string, string>> = {
  story: `{ "kind": "story", "image": "story", "focus": { "x": 0.68, "y": 0.52 }, "grade": "day", "move": "push", "fx": ["sparkle"], "zoomAt": "0@24",
  "title": { "text": "₹5,000", "accent": "EVERY MONTH", "at": "0@2", "until": "0@10" },
  "focusChip": [
    { "text": "20 years", "tone": "cyan", "at": "0@6" },
    { "text": "Invested: ₹12L", "tone": "white", "at": "0@13" },
    { "text": "Value: ~₹50L", "tone": "green", "at": "0@19" }
  ],
  "question": { "text": "Where did the", "accent": "extra ₹38L come from?", "at": "0@22" } }`,

  chart: `{ "kind": "chart", "title": { "kicker": "THE MATH", "text": "20-year growth" }, "type": "line", "unit": "₹", "suffix": "L",
  "labels": ["Y0", "Y5", "Y10", "Y15", "Y20"],
  "series": [ { "label": "Invested", "tone": "amber", "values": [0, 3, 6, 9, 12] }, { "label": "Total", "tone": "green", "values": [0, 4.1, 11.6, 25.2, 50] } ],
  "at": "3@0", "until": "3@14",
  "marks": [ { "index": 2, "series": 1, "text": "₹6L → ~₹12L", "tone": "cyan", "at": "3@7" }, { "index": 3, "series": 1, "text": "₹25L", "tone": "amber", "at": "3@11" } ],
  "note": { "text": "Compounding drives later gains", "tone": "white", "at": "3@2" } }`,

  compare: `{ "kind": "compare", "title": { "text": "Early vs late growth" },
  "left": { "label": "First 15 yrs", "value": "~₹25L", "sub": "Years 0–15", "amount": 25, "icon": "hourglass", "tone": "cyan", "at": "4@2" },
  "right": { "label": "Last 5 yrs", "value": "+₹25L", "sub": "Years 15–20", "amount": 25, "icon": "rocket", "tone": "green", "at": "4@7" },
  "verdict": { "text": "Same gain in one-third time", "tone": "green", "at": "4@12" } }`,

  diagram: `{ "kind": "diagram", "title": { "kicker": "INSIDE LOOK", "text": "Core components" },
  "center": { "label": "Core Engine", "sub": "Main driver", "icon": "repeat", "tone": "green", "at": "2@1" },
  "parts": [
    { "label": "Input", "sub": "Initial resource", "icon": "droplets", "tone": "cyan", "at": "2@4" },
    { "label": "Feedback", "sub": "Multiplies effect", "icon": "trending-up", "tone": "green", "at": "2@8" },
    { "label": "Limit", "sub": "Real-world cap", "icon": "gauge", "tone": "amber", "at": "2@12" }
  ],
  "note": { "text": "All parts interact together", "tone": "cyan", "at": "2@14" } }`,
};

/** Returns a concise genre-safe structural quality reference for the given scene kind (if available). */
export function qualityExampleFor(kind: string, genre?: string): string {
  const isTech = (genre ?? 'tech').toLowerCase() === 'tech';
  const sample = (isTech ? techExamples[kind] : generalExamples[kind]) ?? generalExamples[kind];
  if (!sample) return '';
  return `${antiCloneHeader}\n${sample}`;
}
