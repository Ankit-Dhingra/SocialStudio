# DYC Studio — Live Checklist (branch `feat/studio-upgrades`)

*Started 17 Dec 2026 from `final/dycstudio` (`9d01716`). This is the working checklist for this round of work; tick items in the same commit as the work. When the round is merged, the results move into [PROJECT_STATUS.md](PROJECT_STATUS.md) and [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md), which stay the source of truth.*

Legend: ⬜ not started · 🟡 in progress · ✅ done · ⏸ waiting on a decision

---

## A. Clean-ups

- ⬜ **Render → `dycstudio-api` → Environment:** delete `TTS_PROVIDER`, `EDGE_TTS_VOICE`, `ELEVENLABS_*` (no code reads them; saving redeploys the API, ~2 min)
- ⬜ **Cloudinary:** list what is left, then delete it (every reel file is on R2 since 14 Dec)
- ⬜ **Old local database** `socialstudio_development` (backup from the rename): drop it; the live data is in Atlas and local work uses `dycstudio_development`
- ✅ Decision: Cashfree receipts for now, no GST invoices

## B. Models and costs ⏸ (decide next; then lock)

- ⬜ Run the same 10 topics through 3–4 script models (Groq paid, OpenAI small, Gemini Flash; current: Groq `qwen/qwen3.8-27b`, Gemini `gemini-2.5-flash` as backup)
- ⬜ Score each: script quality, how often the plan needs repair, speed, cost per reel
- ⬜ Lock one main model and one backup; check today's prices for voice (Sarvam `bulbul:v4-flash`), timing (Groq `whisper-large-v3`) and pictures (Cloudflare `flux-2-klein-9b`)
- ⬜ Cost per reel against income per credit; enter the prices in Admin → API usage → Prices
- ⏸ **Image regeneration cap:** decided after the models (per reel / per user per day / overall per day)

## C. Studio

- ⬜ **Look previews on Preferences:** a real still of each look (background, heading text, icon scene) as a card; clear selected state; works on phones
- ⬜ **Voice choice:** 3–4 Sarvam voices with a play-sample button; saved in Preferences, can be changed per reel
- ⬜ **Speed choice:** Calm 1.0 · Normal 1.15 · Fast 1.3; saved in Preferences, can be changed per reel
- ⬜ **Ready to post:** after the render, one block with the reel, Download, Copy caption + hashtags, and Publish (Launching Soon); also on the Library reel page; responsive
- ⬜ **Onboarding:** first visit with no reels → "Make your first reel" with example topics per genre that start Create reel filled in
- ⬜ **iPhone: studio dashboard header gets stuck** on the Overview page → the page scrolls as a normal page and the top bar sticks on its own (check in Safari and Chrome on iPhone)
- ⏸ Pronunciation list for normal users: later
- ✅ Caption tab: not needed as its own tab (replaced by Ready to post)

## D. Language

- ⬜ **Hinglish (now) + English** as a choice in Preferences and per reel; English prompt per genre, English voice, captions and scene text in English
- ⬜ Test every look and genre in English (text fit, timing, captions)
- ⏸ Pure Hindi (Devanagari on screen): later, if users ask

## E. Safety and monitoring

- ⬜ **Topic and script moderation:** refuse hate, adult, violent, self-harm, and attacks on real people before a script is written; nothing charged when refused
- ⬜ **Sentry:** API and studio errors reported when `SENTRY_DSN` / `VITE_SENTRY_DSN` is set (owner: create a free Sentry project and add the DSNs in Render and Vercel)
- ⬜ **Daily API-cost alert:** a daily check of yesterday's metered cost; email the owner when it passes `COST_ALERT_INR`

## F. Brand and landing page

- ⬜ New logo: premium, not like a play button
- ⬜ Landing page redesign: classy, premium, not generic "AI" looking; the studio dashboard stays as it is
- ⬜ An accurate iPhone mockup for the demo reels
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
