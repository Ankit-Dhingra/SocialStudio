# DYC Studio — Live Checklist (branch `feat/studio-upgrades`)

*Started 17 Dec 2026 from `final/dycstudio` (`9d01716`). This is the working checklist for this round of work; tick items in the same commit as the work. When the round is merged, the results move into [PROJECT_STATUS.md](PROJECT_STATUS.md) and [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md), which stay the source of truth.*

Legend: ⬜ not started · 🟡 in progress · ✅ done · ⏸ waiting on a decision

---

## A. Clean-ups

- ✅ **Render → `dycstudio-api` → Environment:** `TTS_PROVIDER`, `EDGE_TTS_VOICE`, `ELEVENLABS_*` deleted (17 Dec; 35 settings left, `CASHFREE_MODE` kept); the redeploy and `/health` still to check
- ✅ **Cloudinary:** emptied 17 Dec with the owner's OK: all 671 files (465 MB) and the 3 folders deleted. Nothing in the local or live database pointed to it; the landing demos are served from `dashboard/public/demos`. The account can be closed
- ✅ **Old local database** `socialstudio_development` dropped (17 Dec); local work uses `dycstudio_development`
- ✅ Decision: Cashfree receipts for now, no GST invoices

## B. Models and costs ⏸ (decide next; then lock)

- ⬜ Run the same 10 topics through 3–4 script models (Groq paid, OpenAI small, Gemini Flash; current: Groq `qwen/qwen3.8-27b`, Gemini `gemini-2.5-flash` as backup)
- ⬜ Score each: script quality, how often the plan needs repair, speed, cost per reel
- ⬜ Lock one main model and one backup; check today's prices for voice (Sarvam `bulbul:v4-flash`), timing (Groq `whisper-large-v3`) and pictures (Cloudflare `flux-2-klein-9b`)
- ⬜ Cost per reel against income per credit; enter the prices in Admin → API usage → Prices
- ⏸ **Image regeneration cap:** decided after the models (per reel / per user per day / overall per day)

## C. Studio

- ✅ **Look previews on Preferences:** 3 real stills per look (flow, cards, story scene) in `dashboard/public/looks/`, dots to switch, tick on the chosen card; also in the Create reel preference bar; made by `scripts/make-look-previews.ts`
- 🟡 **Voice choice:** 6 Hinglish and 5 English Sarvam voices with a Play sample button; saved in Preferences and changeable per reel (Voice step → Change voice remakes the voice). **Samples not made yet:** the Sarvam account has no credits (402). After a top-up run `npx tsx scripts/make-voice-samples.ts` (ffmpeg on PATH), listen, and keep the best 3–4 per language
- ✅ **Speed choice:** Calm 1.0 · Normal 1.15 · Fast 1.3; saved in Preferences, changeable per reel
- ✅ **Ready to post:** "Post it in 3 steps" (save the reel, copy the caption, open Instagram; Direct publishing soon) after the render and on the Library reel page; responsive
- ✅ **Onboarding:** first visit with no reels → "Make your first reel" with 3 steps and example topics per genre that open Create reel filled in
- 🟡 **iPhone: studio dashboard header gets stuck:** fixed in code (at 900 px and below the page scrolls as a normal page and the top bar is sticky); still to check on a real iPhone in Safari and Chrome
- ⏸ Pronunciation list for normal users: later
- ✅ Caption tab: not needed as its own tab (replaced by Ready to post)

## D. Language

- ✅ **Hinglish (now) + English** as a choice in Preferences and per reel: the English script prompt (all genres), English voices, spoken amounts in English, edits saved as typed, English headings and closing lines from the visual planner. Scripts tested with Groq: no Devanagari, 12 scenes, caption written
- ⬜ Test every look and genre in English (text fit, timing, captions): needs Sarvam credits for the voice; part of the G test set
- ⏸ Pure Hindi (Devanagari on screen): later, if users ask

## E. Safety and monitoring

- ✅ **Topic and script moderation:** topics, pasted scripts and edited script, scene and caption text are checked before anything is charged (clear cases by rule, the rest by a short Groq check; neutral education on hard subjects is allowed; if the check is down the text is allowed). Live test: 8 of 8 right. `MODERATION=off` turns it off
- ✅ **Sentry:** API, render worker and website errors, sent only when `SENTRY_DSN` (Render) / `VITE_SENTRY_DSN` (Vercel) is set; no request bodies, cookies or headers. **Owner:** create a free Sentry project and add both DSNs
- ✅ **Daily API-cost alert:** every hour the API adds up today's priced API cost; the first time a day it passes `COST_ALERT_INR` (default ₹500) it goes to Sentry (email from Sentry's alert rule) and shows on Admin → Overview. Works only once real prices are entered (B)

## F. Brand and landing page

- ⏸ New logo: a light "ink, paper and marigold" redesign with a new reel-tile logo was built on 17 Dec, but the owner preferred the earlier page and asked to revert it; the earlier logo stays for now
- ⏸ Landing page redesign: reverted at the owner's request (17 Dec); the earlier dark page stays
- ✅ **Accurate iPhone mockup** (`dashboard/src/components/IPhone.jsx`, `dashboard/src/styles/iphone.css`): iPhone 15 Pro proportions (393×852 pt screen, 22 pt border, Dynamic Island, side buttons), the reel at 9:16 with status bar, caption, actions and tab bar as a reels app shows it. Used in the hero, the demos and the sign-in pages
- ⬜ Brand colours applied to the landing page (studio later); light/dark/system themes stay deferred

## G. Lock the video style (after B)

1. ⬜ **Test set:** 20 fixed topics, 4 per genre, spread over all 4 looks (and English once D is done)
2. ⬜ **Render and check** against a written list: no text overflow, words in time with the voice, no blank or filler scenes, right icons, watermark placed right, length within 60–90 s
3. ⬜ **Fix and freeze:** fix what fails, then save "golden" stills and add an automatic test that compares new stills against them (see below)
4. ⬜ **QA gate:** any change to looks or scenes must pass the test set before it is merged

**What "golden stills" means.** Once a reel looks right, we save a few frames of it (for example the first frame of each scene) as reference pictures, the "golden" ones, in the repo. The test renders the same reel from a saved plan (no AI and no voice calls, so the input never changes) and compares the new frames with the golden ones pixel by pixel. If a code change moves a heading, changes a colour, overflows text or breaks a scene, the pictures differ and the test fails, showing a picture of the difference. When a change is meant (a new look), we look at the difference and accept it as the new golden picture. This way a change in one place cannot quietly break the style somewhere else.

Rendering needs about 2 GB of memory, so the test set runs on a PC, not on the live server.

---

## Log

| Date | What |
|---|---|
| 17 Dec 2026 | Branch `feat/studio-upgrades` made from `final/dycstudio`; this checklist written |
| 17 Dec 2026 | Render voice settings deleted; old local database dropped; Cloudinary emptied (671 files, 3 folders) |
| 17 Dec 2026 | `043201c` look previews, voice/speed/language choices, Ready to post · `0e5cb12` first-reel guide, iPhone scroll fix · `c3cc61b` moderation, Sentry, cost alert · `432766d` English reels. 115 tests pass |
| 17 Dec 2026 | New iPhone mockup on the landing and sign-in pages; a full light redesign was tried and reverted at the owner's request |
| 17 Dec 2026 | Landing, pricing and sign-in wording corrected: Instagram publishing "coming soon" (download and post today), languages Hinglish and English |
| 17 Dec 2026 | Found: **Sarvam has no credits** (402 on every call; the live key is the same account), so making the voice fails on the live site until it is topped up |
