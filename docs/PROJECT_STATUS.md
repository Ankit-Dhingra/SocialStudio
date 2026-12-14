# DYC Studio — Project Status

*Updated 14 Dec 2026 · working branch `cashfree` (made from `admin`, which holds all earlier work) · the plan, hosting and step-by-step guides: [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md)*

This file and PRODUCTION_PLAN.md are the only source of truth. This one is **what is done and what is left**; tick items here in the same commit as the work.

## Where we are

- **Live:** **https://dycstudio.in** has been live since 14 Dec 2026, unannounced. Vercel serves the site, Render (free) runs the API, and MongoDB Atlas M0 (Mumbai) holds the data.
- **What works there:** sign-in, the studio up to stills, Cashfree in **live** mode, and the admin panel.
- **What doesn't yet:**
  - Rendering is off until the Oracle server exists (the free host has 512 MB, and Remotion needs ~2 GB).
  - Clerk still uses development keys.
  - Instagram Connect waits for Meta's production redirect URI.
- **Built and tested:** the product is finished end to end:
  - the reel engine (4 looks, 5 genres);
  - the user studio and credits;
  - Cashfree payments;
  - Instagram publishing;
  - the public website and the admin panel.
- **What's left:**
  - mostly owner tasks: Meta, Clerk production, paid AI keys, and the Oracle server;
  - plus a few pieces of code: the OpenAI provider, limits, safety.

| Area | Status |
|---|---|
| Reel engine, looks, genres | ✅ Done |
| User studio (Create reel, Drafts, Library, Preferences) | ✅ Done |
| Credits and plan packs | ✅ Done |
| Payments (Cashfree) | ✅ Live mode on; ₹1 real payment not yet run |
| Instagram publishing | ✅ Built and live-tested locally; on dycstudio.in after the Meta URIs; for everyone after App Review |
| Admin panel | ✅ Done; real API prices not entered |
| Website and legal pages | ✅ Live on dycstudio.in; phone-size check left |
| Hosting | 🟡 Live on free services without rendering; Oracle blocked on the PAYG upgrade |
| Automation with OpenAI | 🟡 Runs on Groq; OpenAI provider not written |
| Limits and safety | 🟡 Credits and concurrency limits done; daily caps, watermark, moderation, Sentry left |
| Launch | ⬜ Not started |

---

## What is left

Ordered. The PRODUCTION_PLAN section with the steps is given in brackets.

### 1. Finish the quiet go-live (plan §3.1)
- [ ] ₹1 real Cashfree payment with a normal account, then set the test pack inactive (§4.1)
- [ ] Studio on dycstudio.in: write a script and make the voice (rendering stays queued, as expected)
- [ ] Contact form: send a message and see it in Admin → Contact us
- [ ] Vercel → Settings → Git → Production Branch = `cashfree` (the 14 Dec builds were promoted by hand)

### 2. Owner: outside accounts on the new domain (plan §3.2)
- [ ] **Meta, part 1:** production redirect, deauthorize and data-deletion URLs; policy URLs and app domain to dycstudio.in; rename the app to DYC Studio; test Connect (§4.2)
- [ ] **Meta, part 2:** business verification (needs Udyam/GST/shop registration), reviewer account, screencast, App Review, publish (§4.2)
- [ ] **Clerk production instance** for dycstudio.in; `pk_live_`/`sk_live_` in Render; remove `CLERK_TEST_KEYS_IN_PRODUCTION`; new `OWNER_CLERK_USER_ID`; rename to DYC Studio (§4.3)
- [ ] **Cashfree:** business name and website → DYC Studio / dycstudio.in
- [ ] Support email on `@dycstudio.in`, then update `dashboard/src/lib/business.js`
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
- [ ] OpenAI provider behind a `.env` switch, then the 20-topic quality test
- [ ] Merge `cashfree` → `admin` → `main` (pull request); then point Render and Vercel at `main`
- [ ] Phone-size check of the studio and landing page
- [ ] Per-user daily reel cap and image-regeneration cap
- [ ] Trial watermark on reels made with free credits (decision first)
- [ ] Moderation of topics and scripts; Sentry; daily API-cost alert
- [ ] Oracle server setup: backups script, deploy on push
- [ ] Pronunciation list for normal users (today they respell the word in the scene; the saved list is admin only)
- [ ] Onboarding: "Make your first reel" with example topics (optional)
- [ ] Later scenes: calculator, zoom-in, top-N list, map, old-photo frame

### 6. Decisions
- [ ] Trial watermark: yes or no
- [ ] GST invoices, or Cashfree receipts for now
- [ ] Per-user daily reel cap: how many

### 7. Clean-ups
- [ ] Enter real API prices in Admin → API usage → Prices
- [ ] Delete the old files in Cloudinary (everything is on R2)
- [ ] Drop the old local database `socialstudio_development` (backup from the rename)
- [x] Old test purchases copied to the live database: the 2 paid Razorpay ones (₹599 each, Razorpay was only ever in test mode) had no test mark and counted as revenue; the API now marks them test at start-up. Deleting all 4 old test purchases in Atlas is optional
- [ ] Optional: delete the `vercel-temp` branch (the Vercel project now builds `cashfree`); rename the GitHub repo and folder from SocialStudio; tidy the many old branches
- [ ] Brand colours (coral from the 14 Dec logo preview) not applied; then the themes (plan §6)

---

## What is done

**Reel engine**
- Script on Groq (or pasted from ChatGPT, admin only).
- Sarvam Hindi voice (pace 1.15) with Groq Whisper word timing; a pronunciation list; re-voice one scene.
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
- The server sets the price; checkout is a pop-up (UPI, cards, net banking, wallets); a mobile number is asked once.
- Verify after the pop-up, plus a signed webhook; credits are added once.
- Amount and currency are checked; the return from Cashfree's page (`/?cf_order=`) is handled.
- Test/live switch in Admin → Payments; test payments carry a badge and stay out of revenue.
- Sandbox payment passed on 13 Dec. Live mode is on at dycstudio.in, and dycstudio.in is whitelisted in Cashfree.
- 14 Dec, production hardening:
  - the API warns at start-up when live payments can't work (missing keys, test mode, no https `PUBLIC_APP_URL`);
  - amount mismatches are logged;
  - order ids start `dyc_`.

**Instagram**
- An English caption and hashtags come with every script.
- Connect through Meta's Unified login ("Continue with Instagram"); publish now, or schedule up to 10 days ahead.
- Live post to @behindthetech.ai on 12 Dec.
- Meta app permissions trimmed to `instagram_basic` + `instagram_content_publish`; policy URLs set (on the old Vercel address).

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

---

## Known issues

| Issue | Effect | Fix |
|---|---|---|
| No rendering on the live site | Reels can be planned but not rendered | Oracle server (plan §4.4) |
| Clerk development keys in production | "Development mode" badge; development limits | Clerk production (plan §4.3) |
| Render free sleeps | First request after a sleep is slow if the ping misses | UptimeRobot every 5 min; Oracle later |
| Free Cloudflare picture quota | About 8 Flux pictures a day; Flux is off for now | Workers Paid; users can upload their own pictures free |
| Groq free tier | Slow or refused when busy; scenes planned one at a time | Paid Groq or OpenAI; then raise `PLAN_PARALLEL_SCENES` |
| Instagram for everyone | Only people with a role on the Meta app can connect | Meta App Review |
| Work limit for script and voice is in memory | Lost on restart; can't span servers | Renders and planning already use the MongoDB queue |
| Bundled ffmpeg tested only on Windows | Unknown on Linux Arm | Check on the Oracle server |

---

## Recent work

| Date | Commit | What |
|---|---|---|
| 14 Dec 2026 | branch `cashfree` | Clean-up: one-off scripts (DB copy, migrations), reference videos, landing-demo source, old PRD and extra docs removed (restore any of them from `bfb1072`); docs merged into these two files; Cashfree start-up checks and `dyc_` order ids |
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
- Developer tools are in `scripts/`:
  - `reel:render` renders a spec;
  - `scripts/kit/test-flow.ts` tests the visual flow;
  - `scripts/qa/` has the scene gallery and the genre reels.
