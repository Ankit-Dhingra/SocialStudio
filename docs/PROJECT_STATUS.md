# SocialStudio — Project Status

*Last updated: 12 Dec 2026 · Branch: `partb/user-flow` (from `phase1/automation`) · Full plan: [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md)*

## Summary

The reel engine is finished and makes reels you're happy to post. Of the production plan, only part of Phase 4 (landing page and sign-in) is done. **Next:** fix three engine problems, then Phase 1 (one-click automation with OpenAI). Start the Razorpay paperwork in parallel.

| Phase | Status |
|---|---|
| 0. Reel engine | ✅ Done |
| 1. Full automation with OpenAI | ⬜ Not started |
| 2. Accounts, credits and limits | 🟡 Partly ready |
| 3. Payments with Razorpay | 🟡 Built and tested in test mode; live keys after KYC |
| 4. Website and UI | 🟡 About 40% |
| 5. Server, storage and deploy | ⬜ Not started |
| 6. Safety, legal and monitoring | ⬜ Not started |
| 7. Launch | ⬜ Not started |

## Next steps (in order)

Build order is Part A → B → C (see [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md#build-order-decided-10-dec-2026)). OpenAI switch and deploy happen on the final day.

1. [x] Fix the three engine problems (Whisper invented words, rupee amounts, narration join).
2. [ ] **Part A:** reel quality, 4 themes (Dark, Light, Cartoon, Whiteboard), 5 genres (Tech, Finance, Science, Facts, History).
    - [x] Theme system: Dark, Light, Cartoon (Baloo 2 font), Whiteboard (Kalam font); saved per reel; used by stills, render and image prompts (`src/modules/kit/themes.ts`)
    - [x] Theme picker in the dashboard (Create reel step 1, 12 Dec)
    - [x] A1 motion comic (decided 11 Dec: no AI video, too costly): character sheets + poses drawn from them (Flux 2 Klein, now the default), pose cuts on spoken words, camera moves, breathing drift, steam/rain/snow/dust/sparkle/fireflies (`story-fx.tsx`); director guide teaches it. Reference study in `references/README.md`
    - [x] A1 rest (11 Dec): captions 62px, 3 words, lower (top 1520) with a pop on the spoken word; story images stay visible to the bottom; record timeline and note placed below the card's real height; Hinglish captions spelled the everyday way (Rahul, sirf, lakh, purana)
    - [x] Automatic director checked on all 5 genres, stills in all 4 themes; it now repairs invented icon names, beat numbers, cues past the end, Devanagari screen text, missing shot cuts, a missing payoff, echoed CTA lines, and puts unused pose images into the hook; tech template headings are no longer passed to it
    - [ ] Known: the AI still writes odd content sometimes ("amber" as title text, vague compare values); History stills not rendered (Groq free limit)
    - [ ] Image test with the hand-drawn storybook set (12 Dec, after the Cloudflare quota resets)
    - [ ] Cloudflare Workers Paid ($5/month): the free quota covers only ~8 images a day
    - [ ] Optional later: AI-animated hook clip as a paid extra
    - [x] A3 genres: Tech, Finance, Science, Facts, History (`src/modules/kit/genres.ts`); director picks scenes, icons and box looks per genre; saved per reel (`PUT /api/pipeline/kit/:id/genre`)
    - [x] New scenes: chart (line/bar), compare (A vs B), stat (one big number), timeline, diagram (`src/modules/video/kit/scenes-data.tsx`)
    - [x] Any Lucide icon by name (old and new names); store box looks: cylinder, jar, beaker, piggy, wallet, bank, vault, book, globe, box
    - [x] Genre picker in the dashboard (Create reel step 1, 12 Dec)
    - [ ] Later (moved 12 Dec): calculator, zoom-in, top-N list, map and old-photo scenes
    - [ ] Test the automatic director end to end on one topic per genre (only hand-written Finance plan rendered so far)
3. [ ] **Part B:** overview page, step-by-step Create reel, MongoDB job queue, credits per reel.
    - [x] Script prompt per genre (12 Dec): Tech keeps the V4 master prompt as it is; Finance, Science, Facts and History share one base with their own audience, story shape, honesty rules and CTA (`src/modules/ai-script/script-prompts.ts`). No forced angle: an empty angle lets the AI pick a real-life story. The ChatGPT prompt copy and source pack follow the reel's genre
    - [x] User preferences per account (collection `user_preferences`: genre, look, channel name; `GET/PUT /api/account/preferences`), picked for every new reel; sidebar **Preferences** page; the owner's channel defaults to Behind The Tech
    - [x] Credits (final design, 12 Dec): balance in `users.credits`; passbook `credit_ledger` (change, reason, unique key, reel, subscription, balance after); purchases in `subscriptions` (plan copy, Razorpay order and payment ids, status). Every change runs in a MongoDB transaction (local MongoDB is now a one-node replica set `rs0`; Atlas already is one). 2 free credits for every user; 1 credit per reel; a new plan, a redrawn picture or an extra render 0.25; our failures put the credit back; packs never expire and old credits add up. The admin (owner) account is charged like every user, from a one-time grant of 50,000 credits (`ADMIN_CREDITS`), so its use shows in the passbook. Passbook shown on the Credits page (Credit history tab)
    - [x] Plan master (collection `plans`, seeded once: Starter ₹599/15, Creator ₹1,199/40, Pro ₹2,499/100, one-time packs that differ only in credits); landing pricing reads `GET /api/plans`
    - [x] Overview redesigned: Library, Drafts and Credits boxes are clickable, one Create reel button, Recently rendered with thumbnails; Output Aspect box and the three hub cards removed
    - [x] Simple Create reel flow (`dashboard/src/pages/CreateReel.jsx`): breadcrumb Studio / Create reel; preference bar with Change (this reel only) and Save as my default; topic + optional angle → script; Script → Voice → Visuals → Render with one button shape
    - [x] Script and voice shown in Roman Hinglish, edited in Hinglish; the voice still reads the Hindi-script text. Unchanged text needs no call; an edited block or scene is converted back with Sarvam transliteration (one call), keeping English words as written (`src/modules/ai-script/hinglish-edit.ts`, `src/modules/pipeline/reel.routes.ts`)
    - [x] Voice step: play each scene, edit it, and make only that scene again; no model or voice names shown
    - [x] Visuals step: Generate scenes → preview stills → Generate reel; render page with queue place, progress and download
    - [x] Admin only (`ankitdhingra1909@gmail.com`): Advanced studio (paste script, chat refine, pronunciation list, logos) and the copy prompt / paste plan path in Visuals
    - [x] Render job queue in MongoDB (`src/modules/render/render-queue.ts`): Queued → Rendering → Done with queue position; worker inside the API by default, `npm run worker` + `RENDER_WORKER=off` for separate render machines (they need Cloudinary reel storage); heartbeat, retry once if a worker stops, credit refunded on failure
    - [ ] Check the new flow in the browser with a normal (non-admin) account and with the admin account
    - [ ] Pronunciation for normal users: today they fix a word by spelling it as it sounds in the scene; the saved pronunciation list is admin only
    - [ ] Trial watermark on reels made with free credits
4. [x] **Part C (test mode, 12 Dec):** plan master, Razorpay order, signature check, webhook, credit ledger, Buy credits and success pages.
5. [ ] **You, early:** Razorpay sign-up and KYC, buy the domain.

---

## Phase 0 — Reel engine ✅

How a reel is made today:

1. **Script:** Groq, or paste from ChatGPT (dashboard "Paste Script" tab + "Copy ChatGPT script prompt").
2. **Voice:** Sarvam (pace 1.15) + Groq Whisper word timing; pronunciation list in `media/pronunciations.json`; re-voice single scenes.
3. **Visual Story:** a scene-kit JSON plan, made Automatic (Groq/Gemini) or Manual (ChatGPT, with repair prompt); story image from Cloudflare or ChatGPT with click-to-focus.
4. **Company logos:** your uploads → Simple Icons library (3,400+) → icon fallback; Logos panel in the dashboard.
5. **Stills preview → final 1080×1920 MP4** with Remotion.

- [x] Scene kit (story, phone, cards, flow, record, window, cta)
- [x] Validation with full error list + auto-fixes (headers, asset ids, extra story chips)
- [x] Pronunciation system
- [x] Real company logos
- [x] Heading/box overlap fixes
- [x] Old pipeline, Postgres/Redis worker and unused code removed

ChatGPT projects used for manual mode: **Behind The Tech — Script (Kit)** and **Behind The Tech — Visuals & Images (Kit)** (source pack in `output/chatgpt-pack/`). Keep the two older projects untouched.

## Phase 1 — Full automation with OpenAI ⬜

- [ ] OpenAI account, spend limit, API key
- [ ] OpenAI provider: script (`gpt-5-mini`)
- [ ] OpenAI provider: visual plan (`gpt-5-mini`, retry with `gpt-5`)
- [ ] OpenAI provider: story image (`gpt-image-1-mini`)
- [ ] One-click "Make reel" with progress
- [ ] Cost log per reel in MongoDB
- [ ] 20-topic test, 8/10 good without edits, under ₹20 a reel

## Phase 2 — Accounts, credits and limits 🟡

- [x] Clerk login (Google + email)
- [x] Each user sees only their own reels
- [x] Basic work limit: 2 heavy jobs at once, 1 per user (in memory)
- [x] Credits balance per user
- [x] Charge credits per action; refund on our errors
- [ ] Daily limits and image-regeneration limits
- [ ] Free trial: 2 credits (done), watermark (to do)
- [ ] Admin page

## Phase 3 — Payments with Razorpay 🟡

Packs are one-time credit packs from the plan master (no renewals). Code: `src/modules/payments/`, `dashboard/src/pages/credits/` (Credits page: Buy credits, Credit history and Payments tabs), `PaymentSuccess.jsx`, `lib/checkout.js`.

- [ ] Paperwork: seller, PAN, bank account, GST if needed, KYC; then swap in live keys
- [x] Credits page (Studio / Credits), balance on top of every tab: **Buy credits** (packs from the plan master, Pay opens Razorpay checkout), **Credit history** (passbook with reel titles linked to the reel, 50 at a time with Load more), **Payments** (every pack bought or tried: paid, failed with reason, cancelled, not completed; payment id). Preferences keeps one Credits line with View history / Buy credits
- [x] Server prices the order itself (`POST /api/payments/order`); `POST /verify` checks the checkout signature, fetches the payment from Razorpay, checks order and amount, captures if only authorised, then adds credits and marks the purchase paid in one transaction
- [x] Webhook `POST /api/payments/webhook` with signature check (`RAZORPAY_WEBHOOK_SECRET`) for tabs closed mid-payment; credits are added once whichever path arrives first
- [x] Checkout closed or failed → purchase marked failed with the reason; "No money was taken" message
- [x] Success page: credits added, new balance, order and payment ids; Create a reel / Go to dashboard; back to the dashboard after 8 s
- [x] Entry points: Overview credits card, sidebar credits chip and Buy credits item, Preferences, out-of-credits message on Create reel
- [x] Landing: Buy <pack> → sign up / sign in → Buy credits opens with that pack selected (kept for an hour in localStorage)
- [x] Test mode (12 Dec): success (Starter, Netbanking), cancel, repeat confirmation adds nothing, pack picked before sign-in
- [ ] Webhook set up in the Razorpay dashboard (needs a public URL), and its secret in `.env`
- [ ] GST invoices (Razorpay receipts for now); Terms, Privacy and Refund pages
- [ ] Normal-user check of the whole flow; failure with a test card

## Phase 4 — Website and UI 🟡

- [x] Landing page at `/`: hero with demo reel, topic strip, demos, how it works, features, pricing, FAQ, final CTA, footer (`dashboard/src/pages/Landing.jsx`, `styles/landing.css`)
- [x] "Sign in" and "Start free trial" buttons → Clerk; signed-in users go to the dashboard
- [x] Redesigned sign-in and sign-up pages (split screen, styled Clerk card)
- [x] Demo reels: WhatsApp, FASTag, SIP finance (`dashboard/public/demos/`)
- [x] Paste Script tab works after a script exists
- [ ] Footer links: Terms, Privacy, Refund policy, contact email
- [ ] Onboarding: "Make your first reel" with example topics
- [x] Credits left in the sidebar and on Overview
- [x] Simple Create reel flow (topic → script → voice → visuals → render → download)
- [x] Advanced tools only for the admin account
- [ ] Billing and account pages
- [ ] Mobile check of the dashboard, error and loading states

## Phase 5 — Server, storage and deploy ⬜

Decided so far: start on **Oracle Always Free ARM in Mumbai** (2 CPU / 12 GB, account created, Free Tier, home region Mumbai, no server yet). Add a Hetzner or Oracle Pay-As-You-Go 4-CPU render worker when users grow. Remotion supports Linux ARM64.

- [ ] Domain + Cloudflare
- [ ] Oracle server created (Ubuntu, Ampere A1)
- [ ] Docker setup with Remotion dependencies
- [ ] Check the bundled ffmpeg/ffprobe run on the Linux server (voice, narration join, render check); only tested on Windows so far
- [x] Job queue (MongoDB) and separate render worker (`npm run worker`)
- [ ] HTTPS with Caddy/Nginx
- [ ] MongoDB moved off the laptop
- [ ] Keys in server `.env`
- [ ] Auto-clean and backups
- [ ] Deploy script

## Phase 6 — Safety, legal and monitoring ⬜

- [ ] Spend limits on every API dashboard
- [ ] Daily cost alert
- [ ] Moderation check on topics and scripts
- [ ] Terms, Privacy, Refund, Contact pages
- [ ] Remotion licence check
- [ ] Sentry, UptimeRobot, monitoring dashboard and alerts

## Phase 7 — Launch ⬜

See the checklist in [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md#phase-7--launch-checklist).

## Before public launch — Variety ⬜

- [ ] Brand kit per user
- [ ] 3–4 visual themes
- [ ] Image style and voice choice
- [ ] Niche packs: Tech (ready), Finance, Business case studies

---

## Known issues

| Issue | Effect | Fix |
|---|---|---|
| Work limit is in memory | Lost on restart; can't span several servers | Renders now go through the MongoDB queue; script, voice and visual steps still use the in-memory limit |
| Free Cloudflare image quota is small | About 4 images a day | OpenAI images in Phase 1, or ChatGPT manually |

## Recent work

| Date | Commit | What |
|---|---|---|
| 12 Dec 2026 | (branch `partb/user-flow`) | New user flow: preferences page, clean Overview, simple Create reel with Hinglish editing and per-scene voice, admin-only advanced studio; credits with transactions (users.credits, credit_ledger, subscriptions); plan master and landing pricing from MongoDB |
| 12 Dec 2026 | (branch `partb/user-flow`) | Genre script prompts, credits ledger, MongoDB render queue |
| 11 Dec 2026 | (branch `phase1/automation`) | Motion comic story scenes: character sheets, poses on spoken words, camera moves, moving effects; Klein as default image model |
| 10 Dec 2026 | (branch `phase1/automation`) | Genres: 5 genre packs for the director, 5 new scenes (chart, compare, stat, timeline, diagram), Lucide icons, jar/beaker/bank box looks; SIP reel re-rendered as Finance |
| 10 Dec 2026 | (branch `phase1/automation`) | Themes: Dark, Light, Cartoon, Whiteboard across every scene, captions and image prompts |
| 10 Dec 2026 | (branch `phase1/automation`) | Engine fixes: Whisper re-checks transcripts that don't match and retries without the prompt; ₹/Rs amounts with commas, lakh and crore are spoken correctly; narration join and voice use Remotion's bundled ffmpeg (Linux ARM included) |
| 7 Dec 2026 | `36f945d` | Landing page, new sign-in/sign-up pages, 3 demo reels, paste-script tab fix, story chip limit fix |
| 5 Dec 2026 | `3cf140f` | Real company logos for any brand in a plan |
| 5 Dec 2026 | `cf7c013` | Removed the old visual pipeline; scene kit is the only path |
| 5 Dec 2026 | `a111e62` | Scene-kit visual story flow, pronunciation list, faster voice |

## Running it locally

```powershell
# MongoDB (local, port 27029, replica set rs0 — needed for credit transactions) — started from backups/saas-tooling with --replSet rs0
npm run api            # API (port from .env, currently 4017)
npm run dev:dashboard  # dashboard at http://127.0.0.1:5179
```
