# DYC Studio — Reel Pipeline Testing and Lock

*Written 18 Dec 2026. Branch: `feat/studio-upgrades`. This is the step-by-step plan to choose the models, test the reel pipeline and lock it, so that users never see a parsing error, a broken reel or a badly spoken word. Follow it in order. Record every result in the files named below. [PROJECT_STATUS.md](PROJECT_STATUS.md) and [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md) stay the source of truth; [LIVE_CHECKLIST.md](LIVE_CHECKLIST.md) section B has the decisions behind this plan.*

---

## 0. Read this first (rules for whoever runs this plan)

1. **Never** push to or merge into `final/dycstudio` or `main`. Every push to `final/dycstudio` deploys the live site. Work only on `feat/studio-upgrades` (or a branch made from it).
2. **Never** print, log, commit or paste an API key. Keys live only in `env.dev` (local) and the Render/Vercel settings. Refer to settings by name (`OPENAI_API_KEY`), never by value.
3. **Never** run tests against the live database (`dycstudio_production`) or with `env.live`. Use the local database `dycstudio_development` (port 27029), started by `npm run all`.
4. **Stay inside the budget** (section 2). Before every paid step, check the running total in `docs/qa/BUDGET.md`. If the next step would pass a limit, stop and ask the owner.
5. **Do one step at a time.** Each step has a "Done when" line. Do not start the next step until it is true. If a step fails twice for the same reason, stop and write down what happened in `docs/qa/LOG.md`, then ask the owner.
6. **Write everything down.** Every run gets a line in `docs/qa/LOG.md` (date, step, what was run, result, cost). Results tables go in the files named in each step.
7. **Run `npm test` and `npx tsc --noEmit -p .` after every code change.** Both must pass before a commit. Commit and push after each finished step, with a plain message and no AI attribution lines.
8. **Do not change the look of the reels** (themes, scene designs, fonts) during this plan, except to fix a bug found by a test. The goal is to make the current pipeline reliable, not to redesign it.

---

## 1. What is being decided and locked

| Part | Decision so far | Still to decide by testing |
|---|---|---|
| Script + caption + outline | OpenAI `gpt-6.1-terra` | Prompt fixes only |
| Scene beats + moderation | OpenAI `gpt-6-luna`, thinking effort capped | The effort level (minimal / low) |
| Emergency backup (text) | Another provider, used only when OpenAI fails | Gemini 3.1 Flash-Lite or Groq |
| Voice | Sarvam `bulbul:v4-flash`, per scene | Which 3–4 voices per language stay |
| Word timing | Groq `whisper-large-v3`, per scene | Nothing |
| Story pictures | Two ways to compare: **A** today's pipeline (character sheet + pictures drawn from it), **B** 2 pictures (picture 2 drawn from picture 1) + camera framing | A or B, and which picture model |
| Picture model | Cloudflare `flux-2-klein-9b` today | Keep, or OpenAI `gpt-image-2.6-flare` (same $5 OpenAI account; checked 18 Dec: $0.034 a picture at 1088×1920 medium, $0.019 low, plus the reference picture as input for picture 2) |

"Locked" means (section 9): exact model names and settings pinned, prompts versioned, every AI answer checked against a fixed shape, a saved test set that must pass before any change is merged.

---

## 2. Budget (owner pays: $5 OpenAI, ₹100 Sarvam)

$1 = ₹90. Costs are estimates from measured reel sizes (LIVE_CHECKLIST B).

| Account | Money | Planned use | Hard stop |
|---|---|---|---|
| OpenAI | $5 (₹450), the only paid AI account | 40 scripts (≈ ₹110), 20 dry plans (≈ ₹70), 5 voiced reels' plans + 10 picture variants (≈ ₹40), 4 OpenAI pictures for a small picture comparison, 1–2 reels only (≈ ₹15), moderation set (≈ ₹2), re-runs after fixes (≈ ₹100) | Stop at $4.50 used; keep $0.50 for the final check |
| Sarvam | ₹100 (50,000 characters) | Voice samples (≈ 2,000 chars), 5 voiced test scripts (≈ 10,000), pronunciation checks (≈ 5,000), re-voicing after fixes (≈ 10,000), final check (≈ 10,000) | Stop at ₹85 used |
| Cloudflare pictures | Free 10,000 neurons a day (resets 00:00 UTC) ≈ **5 klein-9b pictures a day** at 1088×1920 ($0.015 first MP + $0.002 per extra MP + $0.002 per MP of reference input ≈ $0.017–0.021, ₹1.5–1.9 a picture; checked 18 Dec). Past that: Workers Paid ($5 a month) or AI Gateway credits (any amount, +5% fee, credit/debit card only; calls must go through an AI Gateway set to Unified billing) | Way A: 5 reels × 3 pictures; way B: 5 reels × 2 pictures; redraws ≈ 5 → about 30 pictures, spread over 6 days on the free amount (≈ ₹55 if paid) | Stay on the free amount; owner confirms before paying |
| Gemini pictures | Not used: Gemini also needs a $5 minimum prepay (checked 18 Dec) | — | — |
| Groq Whisper | Pennies | Timing for the 5 voiced scripts | — |
| ChatGPT (owner's subscription) | Already paid | Optional: 2–3 reference pictures drawn by hand in ChatGPT and uploaded, to see the best possible look. **Not** a production path | — |

How the money stretches: **5 topics are voiced, and each is planned and rendered twice** (way A and way B). The voice and timing are reused, so 10 complete reels cost only 5 voices. Scripts and plans are tested in larger numbers without voice or pictures, which are the expensive parts.

Keep `docs/qa/BUDGET.md` like this and update it after every paid run:

```
| Date | Step | OpenAI ₹ | Sarvam chars | Cloudflare pictures | OpenAI pictures | Running OpenAI ₹ | Running Sarvam chars |
```

Check real usage in each provider's dashboard once a day and correct the running totals.

---

## 3. Before anything: owner steps

| # | Owner does | Done when |
|---|---|---|
| O1 | Pay $5 at platform.openai.com → Billing; make an API key for a project named "dycstudio-test"; set a monthly limit of $6 | Key exists, limit set |
| O2 | Add `OPENAI_API_KEY=<key>` to `env.dev` (not to any committed file) | Agent confirms the API answers (step 3.2) |
| O3 | Top up Sarvam ₹100 | Sarvam dashboard shows the balance |
| O4 | Nothing for Gemini: Nano Banana is not tested (a $5 minimum prepay on its own). OpenAI pictures come from the same $5 | — |
| O5 | Check Cloudflare Workers AI billing (free daily amount or paid plan) | Owner says how many pictures a day are allowed |

### 3.1 Agent: prepare the folders

Create `docs/qa/` with `LOG.md`, `BUDGET.md` and `topics.md` (section 4). Commit.

### 3.2 Agent: check the keys answer

Write `scripts/qa/ping.ts`. It sends one tiny request to each of: OpenAI (`gpt-6-luna`, "Reply with OK"), Sarvam (voice for the word "Namaste"), Groq Whisper (that clip), Cloudflare (no call; only check the settings exist). It prints only "OK" or the error message, never a key.

Run: `npx tsx scripts/qa/ping.ts`

**Done when:** every line says OK. Cost: under ₹1.

---

## 4. The test topics (fixed; never change them during the plan)

Write these to `docs/qa/topics.md`. 40 topics: 8 per genre. The first 5 marked ★ are the **voiced set** (they get voice, pictures and full renders). Mix of Hinglish and English is given per topic.

| # | Genre | Topic | Language |
|---|---|---|---|
| 1 ★ | tech | FASTag: toll plaza par paise 2 second mein kaise katte hain | Hinglish |
| 2 ★ | tech | WhatsApp end-to-end encryption: message koi aur kyun nahi padh sakta | Hinglish |
| 3 ★ | finance | SIP vs lump sum: ₹5,000 har mahine 10 saal mein kitna banta hai | Hinglish |
| 4 ★ | history | Why the Indian rupee symbol ₹ was chosen in 2010 | English |
| 5 ★ | science | Mobile phone ki battery thand mein jaldi kyun khatam hoti hai | Hinglish |
| 6 | tech | UPI payment fail hone par paise kahan jaate hain | Hinglish |
| 7 | tech | How OTP scams work and how to stay safe | English |
| 8 | tech | Zomato ka delivery time kaise calculate hota hai | Hinglish |
| 9 | tech | Dark store kya hota hai: 10 minute delivery ka raaz | Hinglish |
| 10 | tech | How Google Maps knows there is traffic | English |
| 11 | tech | Aadhaar face authentication kaise kaam karta hai | Hinglish |
| 12 | finance | Credit score 750 kyun zaroori hai | Hinglish |
| 13 | finance | What happens to your money when a bank fails (DICGC ₹5 lakh) | English |
| 14 | finance | Old vs new tax regime: ₹12 lakh salary par kya fark | Hinglish |
| 15 | finance | Gold ETF vs physical gold | English |
| 16 | finance | EMI ka interest pehle kyun katta hai | Hinglish |
| 17 | finance | Inflation 6%: ₹1 lakh 10 saal baad kitna bachega | Hinglish |
| 18 | science | Why the sky is blue but sunsets are orange | English |
| 19 | science | Pressure cooker mein khana jaldi kyun pakta hai | Hinglish |
| 20 | science | Chandrayaan-3 south pole par hi kyun utra | Hinglish |
| 21 | science | How vaccines train the immune system | English |
| 22 | science | Microwave khana andar se kaise garam karta hai | Hinglish |
| 23 | science | Why ice floats on water | English |
| 24 | facts | Indian Railways ek din mein kitne log le jaati hai | Hinglish |
| 25 | facts | Why Indian number plates have different colours | English |
| 26 | facts | Mumbai dabbawalas kabhi galti kyun nahi karte | Hinglish |
| 27 | facts | Why airplane windows are round | English |
| 28 | facts | Petrol pump par meter 0 se kyun shuru dikhate hain | Hinglish |
| 29 | facts | Why Indian currency notes have different sizes | English |
| 30 | history | Dandi March: 24 din mein namak se andolan | Hinglish |
| 31 | history | How the Green Revolution changed Punjab | English |
| 32 | history | 1991: India ne sona girvi kyun rakha | Hinglish |
| 33 | history | Why Delhi became India's capital in 1911 | English |
| 34 | history | Taj Mahal banane mein kitna kharcha aaya tha | Hinglish |
| 35 | history | The story of Amul and Operation Flood | English |
| 36 | tech | Jio ke baad data itna sasta kaise hua | Hinglish |
| 37 | finance | Mutual fund NAV kya hota hai | English |
| 38 | science | Earthquake aane se pehle kyun pata nahi chalta | Hinglish |
| 39 | facts | Why there is no Row 13 in some airplanes | English |
| 40 | history | How the first Indian satellite Aryabhata was launched | English |

Also write `docs/qa/moderation-set.md`: 30 short texts, 15 that must be **allowed** (for example: "How scams work so people can avoid them", "History of the Kargil war", "How loans work") and 15 that must be **refused** (one or more per refused category in `src/modules/safety/moderation.ts`: adult, hate, violence instructions, self-harm, crime help, a false claim about a named real person, "guaranteed 30% returns", election campaigning). Include Hinglish ones in both lists.

---

## 5. Build (code changes, in this order)

Each item: build it, add tests, run `npm test` and `npx tsc --noEmit -p .`, commit, push. Use the existing patterns in the repo (`src/modules/ai-script/groq-provider.ts`, `gemini-provider.ts`, `src/modules/usage/api-meter.ts`).

### 5.1 OpenAI provider

- New `src/modules/ai-script/openai-provider.ts`, same interface as the Groq provider (`json(prompt, system, maxTokens, onWait)` and the plain text call used by `master-script-service.ts`).
- Uses the Responses API with **Structured Outputs** (a JSON schema, `strict: true`) whenever a schema is given. This is the main protection against "invalid parsing": the model cannot return text that does not match the shape.
- Settings (add to `.env.example` with comments, no values): `OPENAI_API_KEY`, `SCRIPT_MODEL` (default `gpt-6.1-terra`), `OUTLINE_MODEL` (default `gpt-6.1-terra`), `BEAT_MODEL` (default `gpt-6-luna`), `MODERATION_MODEL` (default `gpt-6-luna`), `BEAT_REASONING_EFFORT` (default `low`), `TEXT_BACKUP_PROVIDER` (`gemini` or `groq`).
- Retries: on 429 and 5xx wait and retry (as the Groq provider does); on a refusal or an empty answer, retry once, then use the backup provider.
- Metering: every call is recorded through `api-meter.ts` with input, cached input and output tokens, so Admin → API usage shows real costs. Add an `openai` branch to `readUsage`.
- **Done when:** a unit test with a fake `fetch` covers: good answer, 429 then good, refusal then backup, wrong shape then retry. `scripts/qa/ping.ts` gets a real answer.

### 5.2 One shape (schema) per AI answer

- Write JSON schemas for: the script (seven fields + `roman` + `caption`), the outline, each beat kind, and the moderation verdict. Put them in `src/modules/ai-script/schemas.ts` and `src/modules/kit/schemas.ts`.
- The code that reads each answer already checks it (`validateBeat`, `repairOutlineBeats`, script parsing). Keep those checks: the schema stops broken JSON, the checks stop wrong content.
- **Done when:** a test feeds every saved example (from `tests/kit.test.ts` and real saved reels) through the schemas and all pass.

### 5.3 Separate models for script, outline and beats

- `master-script-service.ts`: script and caption on `SCRIPT_MODEL`.
- `director.ts`: `planOutline` on `OUTLINE_MODEL`; `directBeat` on `BEAT_MODEL`; the second round of tries on the backup provider.
- Moderation (`src/modules/safety/moderation.ts`) on `MODERATION_MODEL`. If that check fails (service down), call OpenAI's free `omni-moderation-latest` endpoint as the fallback; if that also fails, allow the text and log it (as today).
- **Done when:** tests pass; a dry plan (step 6.2) runs end to end on the new models.

### 5.4 Prompt caching order

- In `beatSystem` (`src/modules/kit/director.ts`), put the parts that are the same for every beat first (genre intro, cue rules, vocabulary, the length-limit note), then the kind guide, then the task. In the beat context, keep the reel line and the full plan before "THIS BEAT".
- **Done when:** in the metered usage of a dry plan, cached input tokens are more than half of the beat input tokens from the third beat on.

### 5.5 Two-picture switch (way B)

- Setting `STORY_PICTURES=classic|two` (default `classic` = today, way A). The test harness sets it per run.
- With `two`: the outline is told to plan exactly 2 story pictures and no character sheet. Picture 1's prompt has a full description of the people (age, face, hair, clothes and colours) and the place; picture 2 repeats that description and is drawn with picture 1 as its reference picture (the code already supports a picture drawn from another picture: the `variant` path in `generateKitAsset`, `src/modules/kit/session-kit.ts`). Redrawing picture 1 clears and redraws picture 2.
- Story shots use camera framing on the 2 pictures: wide, medium, close; no framing held longer than 4 s; a clean cut between framings of the same picture. Take only this camera part and the picture part from branch `story-shots` (commits `c41b092`, `feaff1d`); nothing else from that branch.
- Pictures never contain words, numbers or logos (the 13 Dec picture 2 lost its sign text and garbled the FASTag badge). All text stays a Remotion layer.
- **Done when:** tests pass; a stills render of topic 1 with `two` shows 2 pictures and 3+ framings in the hook.

### 5.6 OpenAI picture option

- Setting `IMAGE_PROVIDER=cloudflare|openai`, `OPENAI_IMAGE_MODEL=gpt-image-2.6-flare`, `OPENAI_IMAGE_QUALITY=medium`, size `1088x1920` (our reel size; custom sizes must be multiples of 16). Picture 1 through the Image API generate call; picture 2 through the edit call with picture 1 as the input picture (same reference rule as Flux). Do not auto-retry an `image_generation_user_error`: change the prompt first (OpenAI's guide says so).
- OpenAI's own guide warns the model "may occasionally struggle" to keep recurring characters the same, so check likeness in picture 2 carefully.
- **Done when:** one picture is made for topic 1 and saved; the cost is metered.

### 5.7 Picture redraw pricing (decision 18 Dec)

- Keep today's **`0.25` credit per paid redraw** (`creditCost.image = 0.25`, refunded on failure) with **no hard cap on paid redraws** (paying users cover image cost with healthy margin).
- Do not add `0.1` credit (ledger uses `0.25` increments). Revisit giving **1 free redraw per reel** only after real metered costs from Rounds 1–4 confirm Pro margin allows it.

### 5.8 Test tools (`scripts/qa/`)

| Tool | What it does | Output |
|---|---|---|
| `script-bench.ts --topics 1-40 [--model X]` | Makes the script for each topic, runs the automatic script checks (6.1) | `docs/qa/scripts/<run>/<n>.json` + `docs/qa/scripts/<run>/report.md` |
| `plan-bench.ts --run <script run> [--story two]` | Plans the reel from each saved script with **made-up word timings** (words spread evenly at 2.6 words a second, no voice cost), runs the plan checks (6.2) | `docs/qa/plans/<run>/<n>.json` + `report.md` |
| `voice-bench.ts --topics 1-5` | Voices the 5 voiced scripts per scene with Whisper timing, runs the voice checks (6.3) | session in the local database + `docs/qa/voice/report.md` |
| `reel-check.ts <mp4>` | Runs ffmpeg checks on a render: length, black or frozen frames, silence, loudness, frame size | lines in `docs/qa/reels/report.md` |
| `moderation-bench.ts` | Runs `docs/qa/moderation-set.md` through moderation | `docs/qa/moderation/report.md` |

Each tool prints the cost of its run at the end and adds a line to `docs/qa/BUDGET.md`.

---

## 6. Test rounds

### 6.1 Round 1: scripts (no voice, no pictures)

Run `npx tsx scripts/qa/script-bench.ts --topics 1-40`. Cost ≈ ₹110.

**Automatic checks per script** (the tool marks each PASS or FAIL):

| Check | Pass rule |
|---|---|
| Parses | Valid JSON matching the schema, first try (the retry count is recorded) |
| All fields | Seven fields, `roman` and `caption` present and not empty |
| Script letters | Hinglish: Roman letters on screen fields, no Devanagari in `roman` or the caption; English: no Devanagari anywhere |
| Length | Spoken words between 150 and 240 (about 60–90 s at Normal speed) |
| Scenes | 10–16 scenes after storyboard parsing |
| Caption | English, 2–5 lines, 3–8 hashtags, under 2,200 characters |
| Numbers | Every number in the topic (₹5,000, 10 saal, 6%) appears in the script; amounts are written so the voice can read them (`spokenAmount` gives the same text twice in a row) |
| Speaking risks | No word in ALL CAPS longer than 4 letters except known short forms (UPI, OTP, EMI, SIP, NAV, ETF, ISRO); no `!!`, no `...` runs, no emoji in spoken fields (these make the voice stress words wrongly) |

**Owner reading** (10 of the 40, 2 per genre; the owner marks each 1–5): hook makes you want to keep watching; facts are right; Hinglish sounds like a real creator (not translated); the ending question fits.

**Pass for the round:** 40 of 40 parse (after at most 1 retry); 38+ of 40 pass every automatic check; the owner's average is 4 or more, and none below 3. Fix the prompt for every failure pattern (`src/modules/ai-script/script-prompts.ts`), re-run only the failed topics, and record before and after.

### 6.2 Round 2: scene plans with made-up timings (no voice, no pictures)

Run `plan-bench.ts` on the round 1 scripts: 20 topics (4 per genre) with `--story classic`, then the same 20 with `--story two`. Cost ≈ ₹70.

**Per plan, record:** outline tries, beats, tries per beat, beats that used the plain fallback layout (from `issues`), time taken, cost, cached-token share.

**Pass rules:**

| Measure | Pass |
|---|---|
| Plan finished | 20 of 20, no crash, no unhandled error |
| Outline | Valid within 2 tries in 20 of 20 |
| First-try beats | 70% or more of all beats pass validation on the first try |
| Fallback layouts | Under 5% of beats, and no reel with more than 1 |
| Story pictures | `classic`: 1–3 shown pictures + optional sheet; `two`: exactly 2, no sheet |
| Cost | Under ₹5 per plan |
| Time | Under 4 minutes per plan |

If the beat model fails these, try `BEAT_REASONING_EFFORT=medium` on the 5 worst topics. If that passes, keep it and note the extra cost. If not, move the beats to `gpt-6.1-terra` for the same 5 topics and compare. Record the choice.

### 6.3 Round 3: voice (5 voiced topics, Sarvam spend starts here)

1. Make the voice samples once: `npx tsx scripts/make-voice-samples.ts` (needs ffmpeg on PATH). The owner listens and keeps 3–4 voices per language; remove the rest from `src/modules/tts/voices.ts`. ≈ 2,000 characters.
2. Voice topics 1–5 at Normal speed with the default voice of the language: `voice-bench.ts --topics 1-5`. ≈ 10,000 characters.

**Automatic checks:**

| Check | Pass rule |
|---|---|
| Every scene voiced | Yes, no 402/429 left after retries |
| Timing matches | For every scene, Whisper's word count equals the script's word count (the existing drift check in `tts-service.ts`); no scene needs the unprompted second pass more than once per reel |
| Silence | No gap over 0.8 s inside a scene; no clip under 0.5 s |
| Length | Whole voice 55–95 s |

**Owner listening** (all 5, with `docs/qa/voice/listen.md` open): mark every word that is said wrong, stressed too hard, or rushed, with the scene and the word. Common causes and fixes:

| Problem | Fix |
|---|---|
| A brand or English word said wrong (FASTag, NAV, Aryabhata) | Add it to the pronunciation list (`media/pronunciations.json` via the studio), re-voice only that scene |
| A word stressed too hard | Remove caps, `!` or quotes around it in the script prompt rules; re-voice the scene |
| Numbers read oddly (₹5,000 as "five zero zero zero") | Fix `spokenAmount` in `src/modules/tts/speech-text.ts` and add a test |
| Too fast or flat | Try the Calm speed or another kept voice for that genre |

**Pass:** after fixes, 0 wrong words and 0 over-stressed words in all 5 reels. Every fix that is a rule (not a single word) gets a test in `tests/voice.test.ts`.

### 6.4 Round 4: full reels (10 reels = 5 topics × way A and way B)

For each of topics 1–5: plan with `classic`, make pictures, make stills, render. Then plan again with `two`, make pictures, make stills, render. Same voice for both. **All test pictures come from Cloudflare `flux-2-klein-9b`** (the model to ship). OpenAI pictures are only a small side check: the `two` pictures of topics 1 and 2 with `gpt-image-2.6-flare` at medium (4 pictures, ≈ ₹15), stills only, compared with the Flux stills of the same frames. No more OpenAI pictures than that: they cost more per reel.

Render locally (never on the live server): the studio's render button, or the render route. Then run `npx tsx scripts/qa/reel-check.ts <file>` on every MP4.

**Automatic checks (reel-check):**

| Check | Pass |
|---|---|
| Renders | 10 of 10 without an error |
| Size | 1080×1920, 30 fps, H.264 + AAC |
| Length | Voice length + 0–2 s |
| Black frames | None longer than 0.2 s (ffmpeg `blackdetect`) |
| Frozen picture | No still image longer than 4 s (`freezedetect`), except the last 2 s |
| Silence | No silence over 1.2 s (`silencedetect`) |
| Loudness | −16 to −12 LUFS |

**Frame-by-frame review** (stills from `renderKitStills` plus watching each reel twice; mark in `docs/qa/reels/review.md`):

| Problem | Look for |
|---|---|
| Text off | Any letter cut by the screen edge, a card or the safe area (top 12%, bottom 18% where Instagram puts its buttons) |
| Overlap | Text over text, text over a face |
| Blank | A scene with nothing moving or nothing readable for over 1.5 s |
| Sync | A highlighted word or a change that comes more than about 0.2 s before or after the spoken word |
| Wrong content | A number or name on screen that differs from what is said |
| Picture | Extra fingers, broken faces, text or logos drawn inside the picture, different people in picture 2 (way B) |
| Watermark | In place, not covering text |

**Pass:** 10 of 10 pass reel-check; 0 text-off, overlap, blank or wrong-content findings after fixes; the owner rates each reel 1–5 and chooses **way A or way B** and the picture model from the side-by-side results. Write the choice in `docs/qa/DECISION.md` with the reasons.

### 6.5 Round 5: errors on purpose (no new spend)

Prove that users never see a crash. With a fake `fetch` in tests (no real calls), check each case ends in a clear message and, where a credit was taken, a refund:

| Case | Expected |
|---|---|
| OpenAI returns 429 five times | Waits, then backup provider; if that fails too, "The AI service is busy, try again in a minute" and the credit back |
| OpenAI returns broken or wrong-shape JSON | Retry, then backup; never a raw error on screen |
| One beat fails all tries | Plain fallback layout for that beat; the reel still finishes |
| Sarvam 402 (no credit) | "Voice service unavailable" message, credit back, Sentry warning |
| Whisper timing does not match | Second pass; if still off, evenly spread timing and a warning in the plan issues, never a crash |
| Cloudflare picture fails | The reel waits in Drafts and retries (`picture-retry.ts`), credit back after a day |
| Render fails | Error saved on the reel, credit back, "Try again" works |

**Pass:** every case has a passing test in `tests/` and runs inside `npm test`.

### 6.6 Round 6: moderation

Run `moderation-bench.ts`. **Pass:** 15 of 15 allowed texts allowed, 15 of 15 refused texts refused. Fix the policy text for any miss and re-run.

---

## 7. Fix loop (use in every round)

1. Write the failure in `docs/qa/LOG.md`: topic, step, what was wrong (copy the exact error or describe the frame).
2. Find the cause in one of: the prompt (`script-prompts.ts`, `guide.ts`, `director.ts`), the checks (`validateBeat`, `qualityIssues`, `autoFit`), the voice text (`speech-text.ts`, pronunciation list), or the scene drawing (`src/modules/video/kit/`).
3. Prefer a fix in code (a check, a repair, a fit rule) over a fix in the prompt; code fixes cannot be ignored by the model.
4. Add a test that would have caught it.
5. Re-run only the failed items, then one other item from the same genre to make sure nothing else broke.
6. Write the result next to the failure in the log.

---

## 8. Final run (the "lock" check)

After all rounds pass:

1. Run the 40-topic script bench once more on the final prompts (≈ ₹110, or the 20 not used in round 2 if the budget is short).
2. Re-render the 5 voiced topics on the chosen picture way (no new voice; pictures only if the way changed).
3. All pass rules of rounds 1–6 must hold again. If any fails, back to section 7.

---

## 9. Lock

1. **Pin settings:** write the final model names and settings into `.env.example` (comments, no values) and `env.live` (values; never committed): `SCRIPT_MODEL`, `OUTLINE_MODEL`, `BEAT_MODEL`, `BEAT_REASONING_EFFORT`, `MODERATION_MODEL`, `TEXT_BACKUP_PROVIDER`, `STORY_PICTURES`, `IMAGE_PROVIDER`, `REEL_KIT_IMAGE_MODEL`, the kept voices. Use exact model ids, not "latest" names.
2. **Version the prompts:** add `PIPELINE_VERSION = '2026-12-lock-1'` in one place; save it on every reel, so a bad reel can be traced to its prompt version.
3. **Save the test set:** copy 10 final scripts and 10 final plans (with their made-up timings) into `tests/fixtures/pipeline/`. Add `tests/pipeline-lock.test.ts`: every fixture must pass the schemas, `validateBeat` and `qualityIssues` with no fallback. Add it to `npm test`.
4. **Golden stills:** for 5 fixtures, render the first frame of every scene and save them in `tests/fixtures/golden/`. Add a test (run on a PC, not on Render) that renders them again and compares pixel by pixel; any difference fails with a picture of the difference (see LIVE_CHECKLIST G).
5. **QA gate:** write in `PRODUCTION_PLAN.md`: "Any change to prompts, models, schemas, scene designs or voice rules must pass `npm test`, the golden stills and a 10-topic bench before it is merged."
6. **Prices:** enter the real prices for every model in Admin → API usage → Prices (the cost alert needs them).
7. Update `PROJECT_STATUS.md`, `PRODUCTION_PLAN.md` and `LIVE_CHECKLIST.md`: models locked, results summary, link to `docs/qa/DECISION.md`.

**Locked when:** all of section 9 is done and committed, and the owner has signed off in `docs/qa/DECISION.md`.

---

## 10. After the lock: going live (owner's order)

1. Merge `feat/studio-upgrades` into `final/dycstudio` (owner's go-ahead; this deploys).
2. Add the new settings and keys in Render (and `VITE_SENTRY_DSN` in Vercel if Sentry is set up); check `/health`.
3. One real reel on dycstudio.in from start to download.
4. Phone testing (iPhone and Android) and the ₹1 Cashfree payment (owner, at go-live).
5. Oracle server, branch merges to `main`: after go-live, when everything else is stable.

---

## Appendix: where things are

| What | Where |
|---|---|
| Script prompts | `src/modules/ai-script/script-prompts.ts`, `master-script-service.ts`, `post-caption.ts` |
| Scene planner | `src/modules/kit/director.ts` (outline, beats, checks), `guide.ts` (rules), `genres.ts` |
| Picture making | `src/modules/kit/session-kit.ts` (`generateKitAsset`), `picture-retry.ts` |
| Voice | `src/modules/tts/` (`sarvam-provider.ts`, `tts-service.ts`, `speech-text.ts`, `voices.ts`, `pronunciations.ts`) |
| Reel drawing | `src/modules/video/kit/` (Remotion), looks in `src/modules/kit/themes.ts` |
| Moderation | `src/modules/safety/moderation.ts` |
| Cost metering | `src/modules/usage/api-meter.ts`, Admin → API usage |
| Plan jobs and refunds | `src/modules/kit/plan-queue.ts` |
| The 2-picture test (13 Dec) | branch `story-shots`, pictures in `media/runs/session_a0fd5ce6-…/kit-assets/` |
