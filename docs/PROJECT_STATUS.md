# DYC Studio — Project Status

*Updated 18 Dec 2026 · work in progress on branch `feat/studio-upgrades` (not live yet; its checklist: [LIVE_CHECKLIST.md](LIVE_CHECKLIST.md)) · final branch `final/dycstudio` (`cashfree` + `feat/instagram-launching-soon` + clean-up, watermark, daily limit, payment fixes, support email, responsive studio) — **live on both Render and Vercel** · the plan, hosting and step-by-step guides: [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md)*

This file and PRODUCTION_PLAN.md are the only source of truth. This one is **what is done and what is left**; tick items here in the same commit as the work.

## Where we are

- **Live:** **https://dycstudio.in** has been live since 14 Dec 2026, unannounced. Vercel serves the site, Render (free) runs the API, and MongoDB Atlas M0 (Mumbai) holds the data.
- **What works there:** Clerk production sign-in (`pk_live_`/`sk_live_` on `dycstudio.in`), the studio up to stills, Cashfree in **live** mode, and the admin panel (with owner 2FA).
- **What doesn't yet:**
  - Rendering is off until the Oracle server exists (the free host has 512 MB, and Remotion needs ~2 GB).
  - Instagram publishing is shown as **Launching Soon** to users: Meta Business Verification is on hold (no business registration document yet), so App Review can't be submitted. Connect itself works in Standard Access on `dycstudio.in` for people with a role on the Meta app (`@behindthetech.ai` connected).
- **Built and tested:** the product is finished end to end:
  - the reel engine (4 looks, 5 genres);
  - the user studio and credits;
  - Cashfree payments;
  - Instagram publishing;
  - the public website and the admin panel.
- **Not live yet:** the 17 Dec round on branch `feat/studio-upgrades` (look previews, voice, speed and language choices, English reels, Ready to post, onboarding, iPhone header fix, moderation, Sentry, cost alert, iPhone mockup on the landing page). It is pushed but not merged into `final/dycstudio`. Its own list: [LIVE_CHECKLIST.md](LIVE_CHECKLIST.md).
- **Blocking right now:** **Sarvam has no credits**, so making a voice fails on the live site too.
- **What's left:**
  - owner tasks: top up Sarvam, Meta part 2, paid AI keys, the Oracle server;
  - decisions: models and costs, then the image-regeneration cap;
  - code: merge the round, the OpenAI provider, locking the video style.

| Area | Status |
|---|---|
| Reel engine, looks, genres | ✅ Done |
| User studio (Create reel, Drafts, Library, Preferences) | ✅ Done; works on phones and tablets. On `feat/studio-upgrades` (not live): look previews, voice/speed/language, Ready to post, onboarding |
| Credits and plan packs | ✅ Done |
| Payments (Cashfree) | ✅ Live mode on; ₹1 real payment not yet run |
| Instagram publishing | 🟡 Built; Meta part 1 done; shown to users as **Launching Soon** until Business Verification + App Review |
| Instagram caption | ✅ Written with the script (free); edit free; rewrite 0.25 credit, refunded on failure. No separate tab: "Post it in 3 steps" (not live yet) |
| Admin panel | ✅ Done; real API prices not entered |
| Website and legal pages | ✅ Live on dycstudio.in. Not live yet: iPhone 15 Pro mockup and honest Instagram/language wording. Real-phone check left |
| Hosting | 🟡 Live on free services without rendering; Oracle blocked on the PAYG upgrade |
| Automation with OpenAI | 🟡 OpenAI provider (`gpt-6.1-terra` scripts, `gpt-6-luna` `medium` single-shot visuals + `low` moderation/fallback) built with Groq fallback; Gemini removed (`Ankit/finalPipeline`). **Script + Visual pipeline LOCKED (19 Dec):** `DIRECTOR_MODE=single` default (max 3 calls + strict beat repair + `split` fallback), 14 generic scene kinds, 1,500+ Lucide icons, iPhone 15 Pro mockup, verified across all 5 genres + all 4 themes + English & Hinglish (`0` clone flags, `UPI` 1 call `₹0.73`). Next: Voice (Sarvam + Whisper) and Images (`classic` vs `two`). Not merged yet |
| Limits and safety | 🟡 Credits, concurrency, daily reel limit and watermark live. Moderation, Sentry and the cost alert built (Sentry free Developer plan, projects, warning email alert rule, `SENTRY_DSN` in Render and `VITE_SENTRY_DSN` in Vercel set up 18 Dec; activates live on merge). Image-regeneration cap left |
| Voice | 🔴 Sarvam has no credits: voice fails everywhere until topped up |
| Launch | ⬜ Not started |

---

## What is left

### Pending right now (in order)
1. **Owner: top up Sarvam.** No credits: every voice call fails (402), on the live site too.
2. Agent: make the voice samples and one English reel end to end (needs 1).
3. **Merge `feat/studio-upgrades` into `final/dycstudio`** on the owner's go-ahead (this deploys it and activates Sentry on both Render and Vercel).
4. Owner: check the studio and landing page on a real iPhone and Android phone.
5. **Pipeline testing and lock** — the last big step before go-live, step by step in [PIPELINE_TESTING.md](PIPELINE_TESTING.md): build the OpenAI work (LIVE_CHECKLIST B), test 40 scripts and 40 dry plans, voice 5 topics and render 10 full reels (today's pictures vs 2 pictures + camera framing), fix, then lock (pinned models, versioned prompts, fixture tests, golden stills, QA gate) and enter real API prices. Owner pays $5 OpenAI and ₹100 Sarvam; pictures compared on Flux klein 9B vs OpenAI gpt-image-2.6-flare (no Gemini payment: its minimum is also $5).
6. Go live: merge, settings on Render, one real reel, phone and ₹1 payment tests; Oracle and the merges to `main` after that.

The full lists below are ordered. The PRODUCTION_PLAN section with the steps is given in brackets.

### 1. Finish the quiet go-live (plan §3.1)
- [x] **Put `final/dycstudio` live:** Render (`dycstudio-api`) and Vercel (`social-studio` Production environment) both switched to `final/dycstudio` and verified live (15 Dec)
- [ ] ₹1 real Cashfree payment with a normal account, then set the test pack inactive (§4.1)
- [x] Render → Environment: `TTS_PROVIDER`, `EDGE_TTS_VOICE`, `ELEVENLABS_*` deleted (17 Dec); `SENTRY_DSN` added, redeploy and `/health` verified (18 Dec)
- [ ] **Top up Sarvam** (it has no credits: every voice call fails with 402, on the live site too), then make the voice samples (`scripts/make-voice-samples.ts`)
- [ ] Studio on dycstudio.in: write a script and make the voice (rendering stays queued, as expected)
- [ ] Contact form: send a message and see it in Admin → Contact us
- [x] Vercel → Settings → Environments → Production → Branch Tracking = `final/dycstudio` (15 Dec)

### 2. Owner: outside accounts on the new domain (plan §3.2)
- [x] **Meta, part 1:** production redirect (`https://dycstudio.in/api/instagram/callback`), deauthorize (`https://dycstudio.in/api/instagram/deauthorize`) and data-deletion (`https://dycstudio.in/api/instagram/data-deletion`) URLs; privacy/terms URLs, app domain (`dycstudio.in`), category (`Business and pages`), 1024×1024 app icon, and app name (`DYC Studio`, App ID `1876222380499634`) saved; Unified Login config (`2193482645385956`), `instagram_basic` + `instagram_content_publish` testing complete; `@behindthetech.ai` connected on `dycstudio.in` (§4.2)
- [ ] **Meta, part 2 (on hold: no business registration document yet):** App Review draft `1878812626907276` created (`App settings` complete); Business Verification started up to document upload (needs Udyam MSME / business registration document, then connect verified portfolio), plus `Allowed usage` (descriptions, screencast, compliance), `Data handling`, `Reviewer instructions`, `Submit for review`, and `Publish` (§4.2)
- [x] **Clerk production instance** (`dycstudio.in` verified, `pk_live_`/`sk_live_` live in Render, `CLERK_TEST_KEYS_IN_PRODUCTION` deleted from Render and `render.yaml`, owner signed up on `dycstudio.in`, `OWNER_CLERK_USER_ID` updated in Render, `/admin/` verified with 2FA gate, Google OAuth enabled with custom Google Cloud credentials in project `dyc-studio`) (§4.3)
- [x] **Cashfree:** business name and website → DYC Studio / dycstudio.in
- [x] Support email on `@dycstudio.in` (`support@dycstudio.in` via ImprovMX → `dycstudioofficial@gmail.com`, MX + SPF at GoDaddy DNS), and `dashboard/src/lib/business.js` updated (§4.5 / Brand)
- [ ] `@dycstudio` on Instagram, YouTube and X
- [ ] IP India trademark search, then file "DYC Studio" in class 42 (and 9)
- [ ] Optional: `dyc.studio` redirecting to dycstudio.in

### 3. Owner: paid keys (plan §3.3)
- [ ] OpenAI key (after the OpenAI provider) or paid Groq; spend limits on every AI dashboard
- [ ] Cloudflare: Workers Paid for more Flux pictures (decide first: the R2 card is on the same account); a $1 budget alert

### 4. Owner: Oracle server (plan §3.4, §4.4)
- [ ] Pay As You Go upgrade (support request 17000304, billing-address mismatch)
- [ ] Create the Arm server, stop the old E3 instance, Docker + Caddy, rendering on, backups, retire Render

### 5. Code (any time; plan §3.5)
- [x] Final branch `final/dycstudio` made from `cashfree` + `feat/instagram-launching-soon`
- [x] Caption tab not needed: "Post it in 3 steps" (save, copy caption, open Instagram) after the render and on the Library reel page (`feat/studio-upgrades`)
- [x] Look previews, voice, speed and language (Hinglish, English) in Preferences and per reel (`feat/studio-upgrades`)
- [x] Moderation of topics and scripts, Sentry, daily API-cost alert, English reels, onboarding, iPhone header fix, iPhone mockup: built on `feat/studio-upgrades`
- [ ] Merge `feat/studio-upgrades` into `final/dycstudio` (every push there deploys); waits for the Sarvam top-up
- [ ] When Meta approves: switch Instagram back on (plan §4.2, "Turning Instagram back on")
- [x] OpenAI provider behind `.env` settings (`OPENAI_API_KEY`, `SCRIPT_MODEL`, `OUTLINE_MODEL`, `BEAT_MODEL`, `BEAT_REASONING_EFFORT`, `SINGLE_DIRECTOR_MODEL`, `SINGLE_DIRECTOR_EFFORT`, `DIRECTOR_MODE`, `MODERATION_MODEL`) with Groq fallback; Gemini removed (`Ankit/finalPipeline`, 18 Dec). **Script + Visual pipeline LOCKED (19 Dec):** `gpt-6.1-terra` scripts + **`DIRECTOR_MODE=single`** default (`gpt-6-luna` `effort: medium`, hard cap max 3 calls + strict beat repair + `split` fallback). Verified across all 5 genres + all 4 themes + English & Hinglish (`0` clone flags, `0` Groq fallbacks; fresh `UPI` script ₹0.65 + 1-call plan ₹0.73 + `upi-single-preview.mp4` `15.92 MB`). All generic overlap/schema fixes applied & verified clean (`card.time` optional, `phone.steps` Lucide/emoji, `StoryScene` `title`/`card`, `DiagramScene` `y=1350`, `FlowScene` `y=1395`, `PhoneScene` `compact` summary + `y=1395`, `cleanSingleShotRaw` strips stray `shots[0].at`; `tsc` 0 errors, `138/138` tests pass). Next: Voice (Sarvam + Whisper) & Images (`classic` vs `two`)
- [ ] Merge `final/dycstudio` → `admin` → `main` (pull request); then point Render and Vercel at `main`
- [x] Studio on phones and tablets (320–900 px): slide-in menu, phone layouts on every page, desktop unchanged (`dashboard/src/styles/studio-mobile.css`)
- [x] Accurate iPhone 15 Pro mockup on the landing and sign-in pages (`feat/studio-upgrades`); a full landing redesign was tried and reverted at the owner's request, the earlier page and logo stay
- [ ] Phone-size check of the landing page, and of the studio on a real iPhone and Android phone (after the merge)
- [ ] Optional: a new logo on its own (the full landing redesign was tried on 17 Dec and reverted at the owner's request)
- [x] Per-user daily reel limit: 10 (`DAILY_REEL_LIMIT`)
- [ ] Image-regeneration cap
- [x] Watermark on reels made before the first paid pack
- [ ] Oracle server setup: backups script, deploy on push
- [ ] Pronunciation list for normal users (today they respell the word in the scene; the saved list is admin only)
- [x] Onboarding: "Make your first reel" with example topics (`feat/studio-upgrades`)
- [ ] Lock the video style: test set, render and check, golden stills, QA gate (after the models; LIVE_CHECKLIST G)
- [x] Expanded generic scene kit (`Ankit/finalPipeline`, 19 Dec): added **`phone.screen.type: "summary"`**, **`kind: "list"`**, and **`kind: "calc"`**; upgraded Remotion **`IPhoneMockup`** to match the landing-page **iPhone 15 Pro** (titanium frame, 4 buttons, Dynamic Island, status bar SVGs); wired **`outline.chapters`** via `buildChapters()`; enabled **1,500+ Lucide icons** with neutral `circle-dot` fallback; added meaning-first pacing + `qualityIssues()` dead-air guard + genre-safe anti-clone `quality-examples.ts` (`138/138` tests pass, **`19/19` live OpenAI strict schemas accepted**). Fixed `list`/`cards`/`calc` `min(2)` shot-split guard; rendered **`zomato-v5-preview.mp4`** (`17` calls, **`₹2.05`**, `0` fallbacks, **15 shots / 106 cues**, `badge:4` + `tag:2` + `state:7` + `packet:5`); added natural non-forced observable-moment hook tip across all 5 genres (`master-script-prompt.txt`, `script-prompts.ts`) + `story` `title` hold rule (`guide.ts`, `48/48` targeted tests pass)
- [ ] Later scenes: zoom-in, map, old-photo frame *(top-N `list` and `calc` done above)*

### 6. Decisions
- [x] Trial watermark: yes, large and moving, gone after any paid pack
- [x] Cashfree receipts for now, no GST invoices (17 Dec)
- [ ] Models and costs: pick the main and backup models, then the image-regeneration cap
- [x] Per-user daily reel cap: 10

### 7. Clean-ups
- [ ] Enter real API prices in Admin → API usage → Prices
- [x] Delete the old files in Cloudinary (17 Dec: all 671 files, 465 MB, and 3 folders; the account can be closed)
- [x] Drop the old local database `socialstudio_development` (17 Dec)
- [x] Old test purchases copied to the live database: the 2 paid Razorpay ones (₹599 each, Razorpay was only ever in test mode) had no test mark and counted as revenue; the API now marks them test at start-up. Deleting all 4 old test purchases in Atlas is optional
- [ ] Optional: delete the `vercel-temp` branch (the Vercel project now builds `final/dycstudio`); rename the GitHub repo and folder from SocialStudio; tidy the many old branches
- [ ] Brand colours and the themes (plan §6): later
- [ ] Optional: close the empty Cloudinary account

---

## What is done

**Reel engine**
- Script on Groq (or pasted from ChatGPT, admin only).
- Sarvam voice with Groq Whisper word timing; a pronunciation list; re-voice one scene. On `feat/studio-upgrades` (not live): Hinglish or English, 11 voices, 3 speeds (Calm 1.0, Normal 1.15, Fast 1.3).
- A scene-kit plan made by the automatic director (Groq/Gemini), which repairs bad icons, cues and text itself.
- Stills preview, then a 1080×1920 MP4 with Remotion.
- 4 looks: Dark, Light, Cartoon, Whiteboard.
- 5 genres, each with its own script prompt: Tech, Finance, Science, Facts, History.
- Motion-comic story scenes (character sheets, poses cut on spoken words, camera moves, weather and sparkle effects).
- Data scenes: chart, compare, stat, timeline, diagram.
- Any Lucide icon; real company logos (Simple Icons); 3-word captions with the spoken word popped.
- QA of 12 Dec passed on all 5 genres, and all 9 fixes after it were made:
  - layouts fit any item count;
  - no filler scenes;
  - planning runs in a MongoDB job queue;
  - the newest 3 versions of each reel are kept;
  - failed pictures retry in the background, with a refund or a free upload.

**Studio for users**
- Overview; Create reel step by step (Topic + Script → Voice → Visuals → Render), read and edited in Roman Hinglish.
- Preferences (genre, look, channel name); Drafts; Library with a reel page.
- Render queue in MongoDB, with a queue place and progress; a separate worker is possible (`npm run worker`).
- Advanced studio for the admin account only.

**Credits and packs**
- Balance in `users.credits`; every change is one `credit_ledger` line, written in a MongoDB transaction.
- Starter ₹599/15, Creator ₹1,199/40, Pro ₹2,499/100, as one-time packs that never expire, from the plan master in MongoDB.
- 2 free credits on sign-up; 1 credit a reel; 0.25 for extras; our failures refund.
- At most 6 paid steps at a time across all users, one per reel.
- Credits page with Buy, Credit history and Payments tabs.

**Payments (Cashfree; Razorpay rejected the account on 13 Dec)**
- The server sets the price; checkout is a pop-up (UPI, cards, net banking, wallets). Accounts without a mobile number are asked once in a matching modal popup (`BuyTab.jsx`), checked for invalid/dummy numbers, and saved uniquely per user in `user_phones` (without OTP for now; refuses duplicates with "This mobile number is already in use.").
- Verify after the pop-up, plus a signed webhook (checked on the live site 15 Dec), plus a check of unpaid orders every 10 minutes; credits are added once.
- Amount and currency are checked; the return from Cashfree's page (`/?cf_order=`) is handled.
- Test/live switch in Admin → Payments; test payments carry a badge and stay out of revenue.
- Sandbox payment passed on 13 Dec. Live mode is on at dycstudio.in, and dycstudio.in is whitelisted in Cashfree.
- 14 Dec, production hardening:
  - the API warns at start-up when live payments can't work (missing keys, test mode, no https `PUBLIC_APP_URL`);
  - amount mismatches are logged;
  - order ids start `dyc_`.

**Instagram**
- **Launching Soon (15 Dec):** the Instagram page shows a Launching Soon card, "Publish to Instagram" is disabled with a Launching Soon tag in Create reel and the Library, and the landing Instagram section has a Launching Soon pill. The full page is kept as `InstagramPageFull` in `dashboard/src/pages/Instagram.jsx`; the API is unchanged.
- An English caption and hashtags come with every script.
- **Caption credits (15 Dec):** the caption written with the script is the free one; editing is free; "Write again" asks first and costs 0.25 credit (ledger reason `caption`, shown as "Caption written again"), refunded if it fails. The caption card is also on the Library reel page.
- Connect through Meta's Unified login ("Continue with Instagram"); publish now, or schedule up to 10 days ahead.
- Live post to @behindthetech.ai on 12 Dec.
- Meta app renamed DYC Studio; production URLs, policy URLs and app domain on dycstudio.in; permissions `instagram_basic` + `instagram_content_publish`; App Review draft `1878812626907276`.

**Public website**
- Landing page: demo reels, how it works, Instagram, pricing from the plan master, FAQ, a menu on narrow screens.
- Terms, Privacy, Refund, Shipping, Data deletion, and Contact (with a form).
- Announcement banner.
- Rebranded to **DYC Studio** on 14 Dec (logo, favicon, every page and internal name).

**Admin panel (`/admin`, owner only, two-factor, actions logged in `admin_audit`)**
- Overview; Users (search, filters, sort, Instagram link, credits, manual sale, block).
- Plans with offer prices; Payments with the test/live switch and CSV; Contact inbox.
- Banner; API usage (cost per reel, service, day, user); Cloudflare (R2 against the free tier, estimated bill).

**Storage and hosting**
- Cloudflare R2 for all reel files, with a usage guard that keeps it inside the free tier; Cloudinary removed (14 Dec).
- Live on Vercel + Render + Atlas since 14 Dec. The details are in PRODUCTION_PLAN §2: services, DNS at GoDaddy, UptimeRobot keep-awake, Cashfree whitelisting, data copied (18 collections, 433 documents).
- Checks passed on 14 Dec:
  - site and pricing, `/terms`;
  - `/health` through Vercel, `no-store` on `/api`;
  - Clerk sign-in (normal and owner);
  - `/admin/` with the Atlas data.
- Clerk production since 15 Dec: the live site serves a `pk_live_` key; the owner signed up again, `/admin/` opens with two-factor, and Google OAuth ("Continue with Google") is live on `/sign-in`.

---

## Known issues

| Issue | Effect | Fix |
|---|---|---|
| No rendering on the live site | Reels can be planned but not rendered | Oracle server (plan §4.4) |
| Render free sleeps | First request after a sleep is slow if the ping misses | UptimeRobot every 5 min; Oracle later |
| Free Cloudflare picture quota | About 8 Flux pictures a day; Flux is off for now | Workers Paid; users can upload their own pictures free |
| Groq free tier | Slow or refused when busy (17 Dec: Gemini 503 and Groq 429 together in testing); scenes planned one at a time | Paid Groq or OpenAI; then raise `PLAN_PARALLEL_SCENES` |
| Sarvam has no credits | Making the voice fails (402), locally and live | Top up the Sarvam account |
| Instagram for everyone | Only people with a role on the Meta app can connect | Meta App Review |
| Work limit for script and voice is in memory | Lost on restart; can't span servers | Renders and planning already use the MongoDB queue |
| Bundled ffmpeg tested only on Windows | Unknown on Linux Arm | Check on the Oracle server |

---

## Recent work

| Date | Commit | What |
|---|---|---|
| 19 Dec 2026 | branch `Ankit/finalPipeline` | Hardened beat quality from Zomato dry-plan review (`director.ts`, `guide.ts`, `tests/kit.test.ts`): `qualityIssues()` rejects generic headings (`Possible design`), echoing `compare` values, and vague `record` placeholders (`Count`/`Check`/`Available`); `cleanDisplayPunctuation()` trims stray trailing `;`/`,`; payoff framing kept calm (max 2 cuts) |
| 19 Dec 2026 | branch `Ankit/finalPipeline` (`f9e3830`) | Locked script model **`gpt-6.1-terra`** after side-by-side tests (`luna` vs `terra` vs `sol` vs Groq; total scratch test spend ₹6.32, ~₹0.39 cached/script on Terra). Backed up old prompt to `master-script-prompt.v4-backup.txt` and upgraded `master-script-prompt.txt` + `script-prompts.ts` (all 5 genres + English) with zero-hardcoding personal hooks (`तुम/तुम्हारा` / `you/your`), natural spoken Hinglish, fresh rounded examples, once-only hedging (sharp `conclusion`), and consistent ~1.5 min (`240–280` words) balance |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`ae90597`) | Built §5.5 (`STORY_PICTURES=classic|two`: 2 pictures + camera framing `wide`/`medium`/`close`, clean cuts on same image, `place: 'new'`, dependent clear on pic 1 replace; default stays `classic`) and §5.6 (`IMAGE_PROVIDER=cloudflare|openai`: `gpt-image-2.6-flare` generate/edit, API meter + admin price row; default stays `cloudflare`). §5.7 decision: keep `0.25` credit per paid redraw (no cap on paid redraws; revisit 1 free redraw after real metered costs). Added `tests/story-pictures.test.ts` |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`37ba60d`) | Live `ping.ts --schemas` verified **17/17** OpenAI strict schemas accepted by `gpt-6-luna` (zero 400s, zero cut-offs) |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`7452d7e`) | Review fixes: `director.ts` switches to Groq only on true provider outages (not 422 cut-off/refusal, which now retry on OpenAI with a short note); `moderation.ts` uses `effort: 'none'` (200 tokens), raises Groq fallback to 500 tokens, and restores single-quote style; added `--schemas` live check flag to `scripts/qa/ping.ts` (not run yet); added 422 retry regression test |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`9a763ff`) | Added free `omni-moderation-latest` safety-net fallback in `moderation.ts` (only when OpenAI + Groq both fail; avoids false-flagging plain `violence`) and reordered `beatSystem()` in `director.ts` so shared rules sit before the kind guide for OpenAI prefix caching (same prompt content) |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`3c0800f`) | Added OpenAI strict Structured Output schemas (`src/modules/ai-script/schemas.ts`, `src/modules/kit/schemas.ts`) for 8-key tech Hinglish / 9-key script, caption, moderation, outline, and all 12 beat kinds (derived directly from `reel-spec.ts` with `stripNulls()`); Groq fallback unchanged; added `tests/schemas.test.ts` |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`fa0e231`) | `ping.ts` verified all 4 services live (OpenAI `gpt-6-luna`, Sarvam `bulbul:v4-flash`, Groq Whisper `whisper-large-v3`, Cloudflare `flux-2-klein-9b` uncommented in `.env`/`env.dev`). Caught and fixed real API bug: `gpt-6-luna` rejects `reasoning.effort: "minimal"` → updated type/director/moderation (`low`)/ping (`none`); 7/7 provider tests pass |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`0192c87`) | Hardening fixes on OpenAI/Groq fallback (`planOutline` + `directBeat` immediate Groq fallback without leaking error text, `CreateReel.jsx` strips `(OpenAI…)`, `PublicPages.jsx` removes Gemini, dynamic env reads in `MasterScriptService`, guarded `MODERATION_MODEL`, retry backoff on empty output, deduplicated `configuredModels()`, regression test); cleaned `GEMINI_*` and switched `REEL_DIRECTOR_PROVIDER=openai` in `.env`/`env.dev` (`env.live` untouched); created `docs/qa/` (`LOG.md`, `BUDGET.md`, `topics.md`, `moderation-set.md`) and `scripts/qa/ping.ts` (not run yet); Cloudflare free tier confirmed for initial picture testing |
| 18 Dec 2026 | branch `Ankit/finalPipeline` (`57e4c36`) | Added OpenAI Responses API provider (`src/modules/ai-script/openai-provider.ts`), wired OpenAI primary + Groq fallback across script, visual director (`OUTLINE_MODEL`/`BEAT_MODEL`/`BEAT_REASONING_EFFORT`), moderation, and API meter; removed `gemini-provider.ts` and Gemini references from `admin/server/usage.ts`, `.env.example`, and `render.yaml`; added `tests/openai-provider.test.ts`. Review fixes: cut-off answers rejected, no-credit 429s skip retries, moderation `minimal` effort / 500 tokens, script JSON mode, outline no longer reads the Groq `REEL_KIT_DIRECTOR_MODEL`, `MODERATION_MODEL` in `render.yaml`, admin price rows for outline and moderation models. 123 tests pass |
| 18 Dec 2026 | branch `feat/studio-upgrades` | Mobile number popup on Credits → Buy (`BuyTab.jsx`), code-level sanity validation (`saneIndianMobile`), and unique per-user persistence in MongoDB `user_phones` (`src/modules/accounts/phones.ts`, `409` if number is already used by another account) |
| 18 Dec 2026 | — | Sentry free Developer org `dyc-studio` created (no card/billing info); projects `dycstudio-api` (Node) and `dycstudio-web` (React) created; warning email alert rule added for `#dyc-studio`; `SENTRY_DSN` added in Render (redeploy + `/health` verified) and `VITE_SENTRY_DSN` added in Vercel Production (activates on next deploy/merge) |
| 17 Dec 2026 | branch `feat/studio-upgrades` (`043201c`…`432766d`) | Look previews; voice, speed and language (Hinglish, English) choices; "Post it in 3 steps"; first-reel guide; iPhone stuck-header fix; moderation, Sentry, daily API-cost alert; English reels; accurate iPhone mockup on the landing page. 115 tests pass. Not merged or live yet |
| 15 Dec 2026 | `eb38f6e` | **`final/dycstudio` put live** on Render and Vercel; checked after the switch: new site and admin build served, `/health`, plans, admin, webhook refuses unsigned events |
| 15 Dec 2026 | branch `final/dycstudio` | Studio made responsive: top bar and slide-in menu at 900 px and below, phone layouts for every page and dialog; checked at 320, 390 and 768 px with sample data |
| 15 Dec 2026 | branch `final/dycstudio` | Final branch: moving watermark until the first paid pack; 10 new reels a day; unpaid-order check; **fix: a null id could block every online purchase after the first**; Edge and ElevenLabs voices, dev scripts, the Clerk test-key switch and 191 unused CSS rules removed; `env.dev` / `env.live` structured and `env.dev` read by the app; 8 new tests |
| 15 Dec 2026 | branch `feat/instagram-launching-soon` | Instagram shown as Launching Soon (Meta verification on hold); caption rewrite costs 0.25 credit with refund on failure; caption card on the Library reel page |
| 15 Dec 2026 | — | Meta part 1 done in the Meta dashboard: dycstudio.in URLs, app renamed DYC Studio, Connect tested on dycstudio.in |
| 15 Dec 2026 | — | Support email `support@dycstudio.in` (and catch-all `*@dycstudio.in`) set up via ImprovMX → `dycstudioofficial@gmail.com` with MX + SPF records at GoDaddy DNS; `dashboard/src/lib/business.js` updated |
| 15 Dec 2026 | — | Created git-ignored `env.dev` (from local `.env`) and `env.live` (exported from Render `dycstudio-api`) |
| 15 Dec 2026 | — | Google OAuth added to Clerk production (`dyc-studio` Google Cloud project, published, enabled for sign-up/sign-in, verified on `dycstudio.in/sign-in`) |
| 15 Dec 2026 | branch `feat/instagram-launching-soon` | Clerk production on dycstudio.in (live keys; `CLERK_TEST_KEYS_IN_PRODUCTION` removed from Render and `render.yaml`); Cashfree business name and website set to DYC Studio / dycstudio.in |
| 14 Dec 2026 | `f3c19e3` | Clean-up: one-off scripts (DB copy, migrations), reference videos, landing-demo source, old PRD and extra docs removed (restore any of them from `bfb1072`); docs merged into these two files; Cashfree start-up checks and `dyc_` order ids |
| 14 Dec 2026 | `bfb1072` | Live on dycstudio.in (done in the browser by an agent): Atlas Mumbai, data copied, Render, Vercel, GoDaddy DNS, UptimeRobot, Cashfree whitelisting; `/admin/` rewrite |
| 14 Dec 2026 | `f354084`, `45835ef` | Deploy setup: `render.yaml`, `dashboard/vercel.json`, TRUST_PROXY, temporary Clerk test-key switch, no caching of `/api` |
| 14 Dec 2026 | `9205598`, `3b4acf8`, `0bf7e11` | Rebrand to DYC Studio (visible and internal names; local DB `dycstudio_development`) |
| 14 Dec 2026 | `0a15cd9`, `2093ae4` | Storage on Cloudflare R2 with a usage guard; Cloudinary removed |
| 13 Dec 2026 | `c9f1231` | Payments: Cashfree instead of Razorpay, test/live switch; sandbox payment passed |
| 13 Dec 2026 | `b65b520`, `bec80c2` | Meta app settings and permissions trimmed for App Review |
| 12–13 Dec 2026 | `fc2ac21`…`05cd8e7` | Admin panel: Overview, Users, Plans, Payments, Contact, Banner, API usage |
| 12 Dec 2026 | `f762871`…`cbb57bc` | Instagram: caption, Unified login, publish and schedule; live post |
| 12 Dec 2026 | `38f7f9e`…`980921d` | Pipeline QA and the 9 fixes |
| 12 Dec 2026 | branch `partb/user-flow` | User flow, preferences, credits ledger, plan master, render queue |
| 10–11 Dec 2026 | branch `phase1/automation` | Looks, genres, data scenes, motion-comic story scenes |
| 5–7 Dec 2026 | `a111e62`…`36f945d` | Scene-kit flow, real logos, old pipeline removed, landing page and demo reels |

---

## Running it locally

```powershell
npm run all            # MongoDB (rs0, port 27029) + API (4017) + studio (5179) + admin; Ctrl+C stops everything
npm test               # all tests (the DB tests need MongoDB running)
npx tsc --noEmit -p .  # typecheck
```

- Local URLs:
  - studio and landing: http://127.0.0.1:5179;
  - admin: http://127.0.0.1:5179/admin.
- Local data is in `dycstudio_development`, separate from the live database.
- Code map: see the README.
- Settings come from `env.dev`.
- The old developer scripts (`scripts/`) were removed on 15 Dec; they are in git history at `e8313cc`.
