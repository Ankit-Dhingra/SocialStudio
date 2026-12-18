# DYC Studio — Live Checklist (branch `feat/studio-upgrades`)

*Started 17 Dec 2026 from `final/dycstudio` (`9d01716`). Updated 17 Dec 2026. This is the working checklist for this round; tick items in the same commit as the work. [PROJECT_STATUS.md](PROJECT_STATUS.md) and [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md) stay the source of truth.*

**Where this round stands:** all the code for this round is written, tested (115 tests pass, the site and admin builds pass) and pushed on `feat/studio-upgrades`. **None of it is live yet**: the live site deploys from `final/dycstudio`, and this branch has not been merged into it.

Legend: ✅ done · 🟡 done, still to check · ⬜ not started · ⏸ waiting on a decision or on something else

---

## Pending now, in order

| # | What | Who | Why it waits |
|---|---|---|---|
| 1 | **Top up Sarvam.** It has no credits: every voice call fails with 402, **on the live site too**, so nobody can make a voice today | Owner | Needs payment in the Sarvam dashboard |
| 2 | Make the voice samples (`npx tsx scripts/make-voice-samples.ts`, with ffmpeg on PATH), listen, keep the best 3–4 voices per language | Agent, then owner listens | Needs #1 |
| 3 | Make one English reel end to end (script → voice → stills) and check the text fit | Agent | Needs #1 |
| 4 | ~~Create a free Sentry project; add `SENTRY_DSN` in Render and `VITE_SENTRY_DSN` in Vercel; add a Sentry alert rule that emails on warnings~~ **Done 18 Dec** (free Developer org `dyc-studio`, `dycstudio-api` + `dycstudio-web`, warning email alert rule, `SENTRY_DSN` in Render, `VITE_SENTRY_DSN` in Vercel Production; activates live on #6 merge) | Owner / Agent | Done |
| 5 | ~~Check that Render redeployed after the settings clean-up and that `/health` answers~~ **Done 18 Dec** (`Deploy succeeded | Live`, `/health` ok) | Agent | Done |
| 6 | **Merge `feat/studio-upgrades` into `final/dycstudio`** (this deploys it to dycstudio.in) | Agent, on the owner's go-ahead | After #1–#3, so the voice choice works when it goes live |
| 7 | After the merge, on a real iPhone (Safari and Chrome) and an Android phone: the Overview header no longer sticks; Preferences, Create reel, Ready to post and the landing page look right | Owner | Needs #6 |
| 8 | OpenAI work and the model test (section B): text decided (OpenAI Terra + Luna), pictures to test | Agent; owner gives an OpenAI key ($5) and tops up Sarvam (₹100) | Needs the keys |
| 9 | Lock the video style (section G) | Agent | Needs #8 |

Not in this round: Oracle server, Meta App Review, pronunciation list for users, pure Hindi, light/dark themes, a new logo.

---

## A. Clean-ups

- ✅ **Render → `dycstudio-api` → Environment:** `TTS_PROVIDER`, `EDGE_TTS_VOICE`, `ELEVENLABS_*` deleted (17 Dec; 35 settings left, `CASHFREE_MODE` kept)
- ✅ The redeploy after that change (and `SENTRY_DSN`) and `/health`: verified 18 Dec (`Deploy succeeded | Live`, `/health` returns `status: ok`)
- ✅ **Cloudinary emptied** (17 Dec, with the owner's OK): all 671 files (465 MB) and the 3 folders. Nothing pointed to it. The account can be closed
- ✅ **Old local database** `socialstudio_development` dropped (17 Dec); local work uses `dycstudio_development`
- ✅ Decision: Cashfree receipts for now, no GST invoices

## B. Models and costs (text decided 18 Dec; build and test next)

### What one reel costs today (worked out 17 Dec)

Measured from the local reels and the planner prompts: a reel has 12–16 scenes, about 2,000 spoken characters, 75–150 s of audio, 7–13 planned beats (about 1.5 tries each) and 1–3 story pictures at 1088×1920. No API call has been metered yet (live or local), so these are estimates. Prices are list prices from third-party price pages, to check on each provider's own page before they go into Admin → API usage → Prices (the prices there now are placeholders). $1 = ₹90.

| Step | Today | Use per reel | ₹ per reel |
|---|---|---|---|
| Script + caption | Groq `qwen/qwen3.8-27b` ($0.80 / $4.00 per M tokens) | ~10k in, ~4k out | 2.2 |
| Moderation | same model | ~1.5k in | 0.2 |
| Scene plan | Groq `openai/gpt-oss-120b` ($0.15 / $0.60) | ~72k in, ~30k out | 2.6 |
| Voice | Sarvam `bulbul:v4-flash` (₹20 per 10k characters) | ~2,000 characters | 4.0 |
| Word timing | Groq `whisper-large-v3` ($0.111 per hour) | ~2 min | 0.3 |
| Story pictures | Cloudflare `flux-2-klein-9b` (~$0.02 a picture at this size) | 3 pictures | 5.4 |
| **Total** | | | **≈ ₹15** |

Income per reel (1 credit): Starter ₹40, Creator ₹30, Pro ₹25, less about 2% Cashfree fee. Each sign-up gets 2 free reels (≈ ₹30 of cost).

**Owner's direction (17 Dec):** Groq models (qwen, gpt-oss) are not good enough. Text: **Gemini or OpenAI only**. Pictures: **Gemini, Cloudflare Flux or a Flux-dev-class model**.

### Shortlist: Gemini and OpenAI (checked on the official pages, 17 Dec)

Checked on developers.openai.com (pricing, deprecations, model pages) and ai.google.dev (pricing):
- **Shut down, cannot be used:** `gpt-5-mini`, `gpt-5-nano`, `gpt-image-1-mini`. `gpt-image-2` is deprecated (shut down 10 Feb 2027).
- **Current OpenAI text:** `gpt-6-luna` $0.10 / $0.50 · `gpt-6.1-terra` $1 / $5 · `gpt-6.2-sol` $2 / $10 · `gpt-6.3-astra` $8 / $40 (per M tokens, in / out). Cached input is 90% off.
- **Current Gemini text:** `gemini-3.8-flash` $0.75 / $3.75 until 31 Dec, **$1.50 / $7.50 from 1 Jan 2027** · `gemini-3.5-flash-lite` $0.30 / $2.50 · `gemini-3.1-flash-lite` $0.25 / $1.50 · `gemini-3.1-pro-preview` $2 / $12. Output prices include thinking tokens.
- **Gemini pictures:** `gemini-nano-banana-2.1`, `gemini-nano-banana-3` and `gemini-3.1-flash-lite-image` all cost $0.0336 per 1K picture; Nano Banana 2.1 / 3 cost $0.0504 at 2K.
- **`gemini-2.5-flash` (today's backup in env.live) is no longer on the pricing page.** Check whether the backup still answers; replace it either way.

**Split the planner (agreed):** `director.ts` already makes 1 outline call (`planOutline`: the scene kinds, intents and picture prompts for the whole reel) and then 1 call per beat (`directBeat`: on-screen text, cue words, values, layout). The outline can get its own, stronger model at little cost. Beats are not only slot-filling: they write every heading and label on screen and time the changes to the voice. `validateBeat` catches broken structure and length, not dull or wrong content, and a beat that fails 6 tries falls back to a plain layout. So the beat model must be tested on **fallback rate and retries**, not only cost.

**Prompt caching helps less than it seems:** (1) the beat prompt today starts with the genre intro and cues, then the kind guide (different per beat), so only ~1.2k of ~3.8k tokens is a shared prefix. Moving the vocabulary and the reel's plan ahead of the kind guide raises that to ~70%. (2) Output, with thinking, is 70–85% of the beat cost, so caching saves about ₹0.4 (Luna) to ₹1.2 (Flash-Lite) a reel. Capping the thinking effort on beats saves more.

Per reel, with the split (script + outline ~13.5k in / 7k out; beats ~68k in / 27k out; $1 = ₹90; Gemini Flash at the January price):

| Part | Model | ₹ |
|---|---|---|
| Script + outline | Gemini 3.8 Flash | 6.5 |
| Script + outline | GPT-6.1 Terra | 4.4 |
| Script + outline | GPT-6.2 Sol | 8.7 |
| Beats | GPT-6 Luna | 1.8 |
| Beats | Gemini 3.1 Flash-Lite | 5.2 |
| Beats | Gemini 3.5 Flash-Lite | 7.9 |
| Pictures (3) | Cloudflare flux-2-klein-9b | 5.4 |
| Pictures (3) | Nano Banana 2.1, 1K (9:16 ≈ 768×1344, shown at 1080×1920) | 9.1 |
| Pictures (3) | Nano Banana 2.1, 2K | 13.6 |
| Fixed | Voice, timing, moderation | 4.5 |

| Set | Script + outline | Beats | Pictures | ₹ per reel |
|---|---|---|---|---|
| A. Lean | GPT-6.1 Terra | GPT-6 Luna | flux-2-klein-9b | ≈ 16 |
| B. Gemini script, cheap beats | Gemini 3.8 Flash | GPT-6 Luna | flux-2-klein-9b | ≈ 18 |
| C. Better characters | Gemini 3.8 Flash | GPT-6 Luna | Nano Banana 2.1, 1K | ≈ 22 |
| D. Full Gemini | Gemini 3.8 Flash | Gemini 3.1 Flash-Lite | Nano Banana 2.1, 1K | ≈ 25 (no margin on Pro) |

A Pro reel earns ₹25 before the Cashfree fee, the 2 free reels per sign-up, failed runs and redraws, so anything above ~₹18 leaves almost nothing on Pro.

**Test before locking (same 10 topics, Hinglish and English):** script + outline on Gemini 3.8 Flash vs GPT-6.1 Terra; beats on GPT-6 Luna vs Gemini 3.1 Flash-Lite (retries, fallbacks, look); pictures on flux-2-klein-9b vs Nano Banana 2.1 at 1K (look, likeness across a reel, softness at full size). Needs: a paid Gemini key, an OpenAI key, and in code an OpenAI provider, a Gemini picture provider and a separate outline model.

**Proposal for the image-regeneration cap:** 3 free redraws per reel, then 0.1 credit per redraw (a redraw costs ≈ ₹1.8 on 9b, ₹0.4 on 4b).

### Decided 18 Dec (owner)

- **Text: OpenAI only.** Script, caption and outline on `gpt-6.1-terra`; scene beats and moderation on `gpt-6-luna` (thinking effort capped). No Gemini text models.
- **Emergency backup on another provider** (used only when OpenAI is down or refusing): Gemini 3.1 Flash-Lite or Groq. Replaces `gemini-2.5-flash`, which is no longer on Google's price list.
- **Story pictures: two ways, to compare before deciding (18 Dec).** (a) Today's pipeline as it is. (b) The same pipeline with **only two things** from the 13 Dec `story-shots` test (FASTag toll plaza): 2 story pictures, picture 2 drawn from picture 1 (same people and place, only the moment changes), and camera framing on them (wide, medium, close; no framing held over 4 s). In both, everything else stays as today: the look, the scenes, the explainer, and all text, headings and phone screens added by Remotion. A reel with no pictures at all was considered and left out.
- **Pictures: open between** Cloudflare `flux-2-klein-9b` (today), Gemini `gemini-nano-banana-2.1` at 1K, and fal.ai Flux 2 dev (only if the first two disappoint). `gpt-image-2` is out (shuts down 10 Feb 2027).
- **Voice and timing stay per scene** (Sarvam, Groq Whisper): cheap, and re-voicing one scene stays cheap.
- **Caption inside the script call:** already built (the script JSON returns `caption`; a separate call only for pasted scripts or when the model leaves it out).
- **Beat batching (2–3 beats per call): not now.** It saves ~₹0.3 a reel and puts the most risk on the weakest model; prompt caching saves about the same with no risk. Try only if the test shows beats feel disconnected.
- **Moderation:** our own 8-category check stays (OpenAI's free endpoint misses defamation, "guaranteed returns" claims and election propaganda, and over-flags neutral war history). The free endpoint becomes the fallback when our check is down (today the text is allowed then).

### OpenAI work (to build, then test)

**Step-by-step plan with budgets, pass rules and the lock: [PIPELINE_TESTING.md](PIPELINE_TESTING.md).** Owner pays $5 OpenAI and ₹100 Sarvam; 40 scripts and 40 dry plans are tested cheaply, and only 5 topics get voice, made into 10 full reels (way A and way B).

1. ⬜ **OpenAI provider** for text (Responses API, JSON output, usage metered for Admin → API usage), behind `.env` settings, with the cross-provider emergency backup
2. ⬜ **Separate outline model:** `planOutline` gets its own model setting (Terra); `directBeat` keeps the light one (Luna)
3. ⬜ **Moderation on Luna**, with OpenAI's free `omni-moderation-latest` as the fallback when the check fails
4. ⬜ **Prompt caching:** reorder the beat prompt so the shared rules (intro, cues, vocabulary) and the reel's plan come first and the kind guide last; check the cached-token share in the metered usage
5. ⬜ **2 pictures + camera framing, as a switch next to today's pictures:** with the switch on, the outline asks for exactly 2 story pictures (picture 2 drawn from picture 1, no character sheet) and the story shots use wide, medium and close framing on them; with it off, today's pipeline is unchanged. How the character stays the same without a sheet: picture 1's prompt carries a full description of the people (age, face, hair, clothes and colours, car); picture 2 repeats that description and is drawn with picture 1 as its reference picture, so it keeps the faces, place and light. Saves 1 picture per reel (≈ ₹1.8 on Flux 9B). If picture 1 is redrawn, picture 2 is redrawn from it. Nothing else from `story-shots` comes back; text stays a Remotion layer
6. ⬜ **OpenAI `gpt-image-2.6-flare`** as a picture option (1088×1920, picture 2 drawn from picture 1 through the edit call), behind the same setting as Flux. Replaces Nano Banana in the test: Gemini needs its own $5 minimum prepay (checked 18 Dec), OpenAI pictures come from the same $5. About $0.034 a picture at medium, $0.019 at low (≈ ₹6–7 for 2 pictures with the reference input)
7. ⬜ **Redraw cap:** 3 free redraws per reel, then 0.1 credit each
8. ⬜ **Test, same 10 topics in Hinglish and English** (include FASTag, WhatsApp and SIP), on Terra / Luna: **today's pictures vs 2 pictures + camera framing**, all pictures on flux-2-klein-9b (≈ ₹3.6 for 2 pictures), plus OpenAI gpt-image-2.6-flare on 1–2 reels only as a side check (≈ ₹6–7 for 2 pictures; owner: no more OpenAI pictures than that). Score: Hinglish quality of the script, beat retries and plain-layout fallbacks, picture look and likeness, softness at full size, cost and time per reel. The owner picks the picture approach and model from the results
9. ⬜ **Lock** the set; enter the real prices in Admin → API usage → Prices (the cost alert needs them)

Needs from the owner: an OpenAI API key with $5 and ₹100 on Sarvam (in `env.dev` for the test, then Render). No Gemini payment.

Note: a Pro reel earns ₹25 before the Cashfree fee, free reels, failed runs and redraws. Set 3 leaves about ₹5 on Pro; Starter and Creator are fine with either set.

## C. Studio

- ✅ **Look previews on Preferences:** 3 real stills per look (flow, cards, story scene) in `dashboard/public/looks/`, dots to switch, a tick on the chosen card; also in the Create reel preference bar. Made by `scripts/make-look-previews.ts`
- 🟡 **Voice choice:** 6 Hinglish and 5 English Sarvam voices with a Play sample button; saved in Preferences and changeable per reel (Voice step → Change voice remakes the voice). **The samples are not made yet** (pending #1, #2); until then the button says "Sample not available yet"
- ✅ **Speed choice:** Calm 1.0, Normal 1.15, Fast 1.3; saved in Preferences, changeable per reel
- ✅ **Ready to post:** "Post it in 3 steps" (save the reel, copy the caption, open Instagram; "Direct publishing soon") after the render and on the Library reel page; works on phones
- ✅ **Onboarding:** a first visit with no reels shows "Make your first reel": 3 steps, the free credits, and example topics per genre that open Create reel filled in
- 🟡 **iPhone: Overview header gets stuck:** fixed in code (at 900 px and below the page scrolls as a normal page and the top bar is sticky). Still to check on a real iPhone (pending #7)
- ✅ Caption tab: not needed as its own tab (replaced by Ready to post)
- ⏸ Pronunciation list for normal users: later

## D. Language

- ✅ **Hinglish and English** as a choice in Preferences and per reel: English script prompt for every genre, English voices, amounts and percentages spoken in English, edits saved as typed, English headings and closing lines from the visual planner. Tested with Groq: no Devanagari, 12 scenes, caption written
- ⬜ One English reel end to end with the voice (pending #3), then every look and genre in English as part of the G test set
- ⏸ Pure Hindi (Devanagari on screen): later, if users ask

## E. Safety and monitoring

- ✅ **Topic and script moderation:** topics, pasted scripts and edited script, scene and caption text are checked before anything is charged. Clear cases are refused by rule, the rest by a short Groq check. Neutral education on hard subjects is allowed; if the check is down, the text is allowed. Live test: 8 of 8 right. `MODERATION=off` turns it off
- ✅ **Sentry:** built for the API, the render worker and the website; sends only when `SENTRY_DSN` / `VITE_SENTRY_DSN` is set, with no request bodies, cookies or headers. **Configured 18 Dec:** free Developer plan org `dyc-studio` (no billing/payment method on file), projects `dycstudio-api` (Node.js) and `dycstudio-web` (React), warning-level email alert rule on `dycstudio-api`, `SENTRY_DSN` set in Render and `VITE_SENTRY_DSN` set in Vercel Production (activates live on merge)
- 🟡 **Daily API-cost alert:** every hour the API adds up today's priced API cost; the first time a day it passes `COST_ALERT_INR` (default ₹500) it goes to Sentry and shows on Admin → Overview. Sentry is ready; still needs real prices (B) and merge to go live

## F. Landing page

- ✅ **Accurate iPhone mockup** (`dashboard/src/components/IPhone.jsx`, `dashboard/src/styles/iphone.css`): iPhone 15 Pro proportions (393×852 pt screen, 22 pt border, Dynamic Island, side buttons), the reel at 9:16 with status bar, caption, actions and tab bar as a reels app shows it. In the hero, the demos and the sign-in pages
- ✅ **Honest wording:** Instagram publishing says "coming soon" everywhere on the landing, pricing and sign-in pages (download and post today); languages say Hinglish and English. The Terms and Privacy pages keep describing Instagram publishing, because Meta App Review needs that text
- ⏸ **Landing redesign and new logo:** a light "ink, paper and marigold" redesign with a new logo was built on 17 Dec; the owner preferred the earlier page, so it was reverted. The earlier dark page and the play-button logo stay. A new logo can be tried on its own later
- ⏸ Brand colours in the studio and light/dark/system themes: later (plan §6)

## G. Lock the video style (after B)

1. ⬜ **Test set:** 20 fixed topics, 4 per genre, spread over all 4 looks, in Hinglish and English
2. ⬜ **Render and check** against a written list: no text overflow, words in time with the voice, no blank or filler scenes, right icons, watermark placed right, length within 60–90 s
3. ⬜ **Fix and freeze:** fix what fails, then save "golden" stills and add an automatic test that compares new stills against them (see below)
4. ⬜ **QA gate:** any change to looks or scenes must pass the test set before it is merged

**What "golden stills" means.** Once a reel looks right, we save a few frames of it (for example the first frame of each scene) as reference pictures, the "golden" ones, in the repo. The test renders the same reel from a saved plan (no AI and no voice calls, so the input never changes) and compares the new frames with the golden ones pixel by pixel. If a code change moves a heading, changes a colour, overflows text or breaks a scene, the pictures differ and the test fails, showing a picture of the difference. When a change is meant (a new look), we look at the difference and accept it as the new golden picture. This way a change in one place cannot quietly break the style somewhere else.

Rendering needs about 2 GB of memory, so the test set runs on a PC, not on the live server.

---

## New settings from this round (all optional)

| Setting | Where | What it does |
|---|---|---|
| `SENTRY_DSN` | Render | API and worker error reports |
| `VITE_SENTRY_DSN` | Vercel | Website error reports |
| `COST_ALERT_INR` | Render | Daily API-cost limit in ₹ (default 500) |
| `COST_ALERT` | Render | `off` turns the cost alert off |
| `MODERATION` | Render | `off` turns moderation off |
| `MODERATION_MODEL` | Render | Model for the moderation check (default `GROQ_MODEL`) |

---

## Log

| Date | Commit | What |
|---|---|---|
| 17 Dec 2026 | `8b66076` | Branch `feat/studio-upgrades` made from `final/dycstudio`; this checklist written |
| 17 Dec 2026 | — | Render voice settings deleted; old local database dropped; Cloudinary emptied (671 files, 3 folders) |
| 17 Dec 2026 | `043201c` | Look previews; voice, speed and language choices; Ready to post |
| 17 Dec 2026 | `0e5cb12` | First-reel guide; iPhone stuck-header fix |
| 17 Dec 2026 | `c3cc61b` | Moderation, Sentry, daily API-cost alert |
| 17 Dec 2026 | `432766d` | English reels |
| 17 Dec 2026 | — | Found: **Sarvam has no credits** (402 on every call; the live key is the same account) |
| 17 Dec 2026 | `b551174` | Accurate iPhone mockup on the landing and sign-in pages (a full light redesign was tried and reverted at the owner's request) |
| 17 Dec 2026 | `6bb5404` | Landing, pricing and sign-in wording: Instagram "coming soon", Hinglish and English |
