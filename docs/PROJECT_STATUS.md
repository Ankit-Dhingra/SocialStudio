# DYC Studio — Project Status

*Last updated: 14 Dec 2026 · Branch: `cashfree` (made from `admin`, which includes all earlier work: `claude/master`, `partb/user-flow`, `phase1/automation`) · Full plan: [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md)*

## Summary

**Interim hosting (14 Dec):** going live quietly on **Vercel** (site, `dycstudio.in`) + **Render free** (API, `dycstudio-api.onrender.com`, kept awake by a 10-minute ping) + **MongoDB Atlas M0** (database `dycstudio_production`), until the Oracle server is ready. Reel rendering is off there (512 MB is too small). Cashfree is live. Steps: [DEPLOY.md](DEPLOY.md).

**Brand:** the product is now **DYC Studio** ("Design Your Content"); SocialStudio was taken as a business name. Domain **dycstudio.in** bought on 14 Dec. Renamed everywhere in the app: pages, titles, legal pages, messages, logo (play button with "Design Your Content" below), favicon, and the internal names (browser keys, Instagram token key, package names). The local database is now `dycstudio_development` (`.env` points there); the old `socialstudio_development` is kept as a backup. Only the GitHub repo and folder (`SocialStudio`) and outside services still carry the old name.


The product is built and tested locally from end to end:
- the reel engine, with themes and genres;
- the user studio and credits;
- Cashfree checkout in test mode (branch `cashfree`; Razorpay rejected the account);
- Instagram publishing;
- the public website and the admin panel.

**Next:** merge `cashfree` into `admin`, the OpenAI provider, then merge `admin` into `main`. In parallel, the owner's accounts: domain, Oracle server, Cashfree production activation, Meta business verification. After that come the deploy, live payments and Meta App Review.

| Phase | Status |
|---|---|
| 0. Reel engine | ✅ Done |
| A. Reel quality, themes, genres | ✅ Done |
| B. User flow | ✅ Done |
| C. Plans, payments, credits | ✅ Done in test mode (Cashfree since 13 Dec) |
| D. Instagram publishing | ✅ Built; public use after Meta App Review |
| E. Admin panel | ✅ Done |
| 1. Full automation with OpenAI | 🟡 Studio flow on Groq done; OpenAI provider left |
| 2. Accounts, credits and limits | 🟡 Trial watermark and daily caps left |
| 3. Payments with Cashfree | 🟡 Sandbox payment passed 13 Dec; waiting for production activation |
| 4. Website and UI | ✅ Done; phone-size check left |
| 5. Server, storage and deploy | 🟡 Storage on Cloudflare R2 done (14 Dec); server waits for Oracle and a domain |
| 6. Safety, legal and monitoring | 🟡 Legal pages done |
| 7. Launch | ⬜ Not started |

## Next steps (in order)

**Code**
1. [ ] OpenAI provider behind a `.env` switch, plus a quality check against Groq.
2. [ ] Merge `cashfree` → `admin`, then pull request `admin` → `main`.
3. [x] Cashfree before going live: `PUBLIC_APP_URL=https://dycstudio.in` is set in `render.yaml`, so every order carries the webhook URL; the real ₹1 payment is in [DEPLOY.md](DEPLOY.md) step 8.
4. [ ] Phone-size check of the studio and landing page.
5. [ ] Server setup once the Oracle server exists:
   - Docker and Caddy;
   - daily backups;
   - deploy on push.
6. [ ] Safety:
   - moderation;
   - Sentry and an uptime check;
   - a daily cost alert.
7. [ ] Clean-ups:
   - remove the ₹50 "new year" test offer on Creator;
   - update the `vercel-temp` policy pages from Razorpay to Cashfree;
   - enter real API prices in Admin → API usage.

**Decisions:** trial watermark; GST invoice or receipt; per-user daily cap.

**Owner's accounts**
1. [x] Buy the domain: **dycstudio.in** (14 Dec). Still to do for the new name:
   - [x] rename the app itself (code, database, logo): `9205598`, `3b4acf8`;
   - [ ] Clerk: rename the application to DYC Studio (its name shows on the sign-in box and in verification emails);
   - [ ] Cashfree: business name and website (dycstudio.in), shown on checkout;
   - [ ] Meta: rename the app and the business portfolio (the name on the "Continue with Instagram" screen); Instagram profile;
   - [ ] support email on `@dycstudio.in`, then update it in `dashboard/src/lib/business.js`;
   - [ ] grab `@dycstudio` on Instagram, YouTube and X;
   - [ ] IP India trademark search, then file "DYC Studio" in class 42 (and 9);
   - [ ] optional: `dyc.studio` as a short address that redirects to dycstudio.in.
2. [ ] Go live on Vercel + Render + Atlas meanwhile: follow [DEPLOY.md](DEPLOY.md) (Atlas, copy data, Render, Vercel, DNS, ping, ₹1 live payment test).
3. [ ] Oracle Pay As You Go upgrade (support request 17000304). Then create the free Arm server, and stop the old E3 instance.
4. [ ] Payment gateway:
   - [x] Razorpay: rejected on 13 Dec (ticket #22354257), dropped;
   - [x] Cashfree onboarding (Digital Goods → Software Applications), test and live keys in `.env`;
   - [x] Cashfree production activation (active by 14 Dec); next: whitelist dycstudio.in in Cashfree and run the ₹1 live test ([DEPLOY.md](DEPLOY.md) step 8).
5. [ ] Clerk production instance (after going live; steps at the end of [DEPLOY.md](DEPLOY.md)).
6. [ ] Paid Groq or an OpenAI key; Cloudflare Workers Paid (Flux is off for now, and the R2 card is on that account: decide first).
7. [ ] Cloudflare: a $1 budget alert (Billing → Budget alerts); delete the old Cloudinary files after checking reels.
8. [ ] Meta:
   - business verification;
   - after the deploy: the steps in [META_APP_REVIEW.md](META_APP_REVIEW.md).
9. [ ] Vercel production branch: switch from `vercel-temp` to `cashfree` ([DEPLOY.md](DEPLOY.md) step 5).

**After launch:** System / Light / Dark themes, see [THEME_PLAN.md](THEME_PLAN.md).

## Parts A–E checklist

**Part A:** reel quality, 4 themes (Dark, Light, Cartoon, Whiteboard), 5 genres (Tech, Finance, Science, Facts, History).

- [x] Theme system: Dark, Light, Cartoon (Baloo 2 font), Whiteboard (Kalam font); saved per reel; used by stills, render and image prompts (`src/modules/kit/themes.ts`)
- [x] Theme picker in the dashboard (Create reel step 1, 12 Dec)
- [x] A1 motion comic (decided 11 Dec: no AI video, too costly): character sheets + poses drawn from them (Flux 2 Klein, now the default), pose cuts on spoken words, camera moves, breathing drift, steam/rain/snow/dust/sparkle/fireflies (`story-fx.tsx`); director guide teaches it. Reference study in `references/README.md`
- [x] A1 rest (11 Dec): captions 62px, 3 words, lower (top 1520) with a pop on the spoken word; story images stay visible to the bottom; record timeline and note placed below the card's real height; Hinglish captions spelled the everyday way (Rahul, sirf, lakh, purana)
- [x] Automatic director checked on all 5 genres, stills in all 4 themes; it now repairs invented icon names, beat numbers, cues past the end, Devanagari screen text, missing shot cuts, a missing payoff, echoed CTA lines, and puts unused pose images into the hook; tech template headings are no longer passed to it
- [ ] Known: the AI still writes odd content sometimes ("amber" as title text, vague compare values); History stills not rendered (Groq free limit)
- [ ] Image test with the hand-drawn storybook set (12 Dec, after the Cloudflare quota resets)
- [ ] Cloudflare Workers Paid ($5/month): the free quota covers only ~8 images a day. On hold: Flux keys commented out in `.env` since 14 Dec
- [ ] Optional later: AI-animated hook clip as a paid extra
- [x] A3 genres: Tech, Finance, Science, Facts, History (`src/modules/kit/genres.ts`); director picks scenes, icons and box looks per genre; saved per reel (`PUT /api/pipeline/kit/:id/genre`)
- [x] New scenes: chart (line/bar), compare (A vs B), stat (one big number), timeline, diagram (`src/modules/video/kit/scenes-data.tsx`)
- [x] Any Lucide icon by name (old and new names); store box looks: cylinder, jar, beaker, piggy, wallet, bank, vault, book, globe, box
- [x] Genre picker in the dashboard (Create reel step 1, 12 Dec)
- [ ] Later (moved 12 Dec): calculator, zoom-in, top-N list, map and old-photo scenes
- [x] Test the automatic director end to end on one topic per genre (pipeline QA on 12 Dec: all 5 genres pass)

**Part B:** overview page, step-by-step Create reel, MongoDB job queue, credits per reel.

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
- [x] Check the new flow in the browser with a normal (non-admin) account and with the admin account (12 Dec QA: P1–P6 pass as a test user)
- [ ] Pronunciation for normal users: today they fix a word by spelling it as it sounds in the scene; the saved pronunciation list is admin only
- [ ] Trial watermark on reels made with free credits

**Part C (test mode, 12 Dec):** plan master, Razorpay order, signature check, webhook, credit ledger, Buy credits and success pages.

**After QA (12 Dec): all 9 fix steps done**
- [x] Layouts fit any item count, in all 4 looks (`38f7f9e`)
- [x] Fixed icon list, default icons per box type, label rules (`560fcbb`)
- [x] No generic filler scenes: retry, then fail with a refund (`73f7244`)
- [x] "Follow <channel>" closing line; one-word Devanagari headings rejected (`5219488`)
- [x] Captions written from the script's own Roman version (`e5620cd`)
- [x] Scene planning in a MongoDB job queue, with time limits, a per-reel lock and "Waiting in line" (`4905346`)
- [x] The newest 3 versions of each reel are kept (`5bac868`)
- [x] Pictures that fail: the reel is kept, pictures retry in the background, refund after about 24 h, free "Upload your own" (`1c13633`, `980921d`)
- [x] Studio polish: app dialogs, a reel page in Library, real draft stages (`414eeed`)

**Part D: Instagram publishing (12–13 Dec)**
- [x] English caption and hashtags with every script (`f762871`)
- [x] Connect via Meta's Unified login ("Continue with Instagram"); publish now or schedule up to 10 days ahead (`d8620e3`…`cbb57bc`)
- [x] Live post to @behindthetech.ai (12 Dec)
- [x] Meta app: policy URLs, category, permissions trimmed to `instagram_basic` and `instagram_content_publish`, icon (13 Dec; checklist in [META_APP_REVIEW.md](META_APP_REVIEW.md))
- [ ] Business verification, production URLs, reviewer account, screencast, App Review, publish

**Part E: Admin panel at `/admin` (12–13 Dec): owner only, with two-factor sign-in, and actions logged in `admin_audit`**
- [x] Overview: money, users, reels (`fc2ac21`)
- [x] Users: search, filters, sort by reels or spent, Instagram capsule linking to the profile, credits, manual sale, block (`47b621a`, `d7ce8c3`, `e2b662e`)
- [x] Plans with offer prices (`152c9d7`)
- [x] Payments with filters, totals and CSV (`9155ed9`); Cashfree test/live switch, Test badge, test payments left out of totals (branch `cashfree`)
- [x] Contact us inbox with reply by email (`c7144bf`)
- [x] Banner: Offer, Sale or Notice style, choice of icon (including Gift and Snowman), button, when it shows again, end date (`712dd39`, `09176bd`, `eeee6ca`, `f369292`, `05cd8e7`)
- [x] API usage: cost per reel, service, day and user (`7f8b063`)
- [ ] Enter real API prices

**Public site for Razorpay (13 Dec)**
- [x] Branch `vercel-temp`: the website without sign-in, live at https://social-studio-olive.vercel.app (Vercel production branch switched to it)
- [x] Razorpay category-change ticket #22354257 raised (KYC had been rejected for the "Social networking" category)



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

## Phase 1 — Full automation with OpenAI 🟡

- [ ] OpenAI account, spend limit, API key
- [ ] OpenAI provider: script (`gpt-5-mini`)
- [ ] OpenAI provider: visual plan (`gpt-5-mini`, retry with `gpt-5`)
- [ ] OpenAI provider: story image (`gpt-image-1-mini`)
- [x] Guided step-by-step flow with progress, on Groq (chosen instead of one button)
- [x] Cost log for every AI call in MongoDB (Admin → API usage)
- [ ] 20-topic test, 8/10 good without edits, under ₹20 a reel

## Phase 2 — Accounts, credits and limits 🟡

- [x] Clerk login (Google + email)
- [x] Each user sees only their own reels
- [x] Basic work limit: 2 heavy jobs at once, 1 per user (in memory)
- [x] Credits balance per user
- [x] Charge credits per action; refund on our errors
- [x] One paid step at a time per reel; at most `STUDIO_MAX_ACTIVE_OPERATIONS` (6) across all users
- [ ] Per-user daily cap and image-regeneration cap
- [ ] Free trial: 2 credits (done), watermark (to do)
- [x] Admin panel (Part E)

## Phase 3 — Payments with Cashfree 🟡

Razorpay rejected the account on 13 Dec (an unregistered individual selling reel software), so the gateway is now **Cashfree** (branch `cashfree`, `c9f1231`). The Razorpay lines below are the 12 Dec test-mode work, replaced by Cashfree.

**Cashfree (13 Dec):**
- [x] `src/modules/payments/cashfree.ts`: orders, payments, webhook signature (base64 HMAC of timestamp + body), mobile-number cleaning
- [x] Two key sets in `.env` (`CASHFREE_TEST_*`, `CASHFREE_LIVE_*`); `CASHFREE_MODE` is the default; Admin → Payments switches test/live (saved in `payment_settings`, logged in the admin log, "Follow .env" to reset)
- [x] `POST /order` (server price, Cashfree order), `POST /verify` (reads the order's payments, checks the amount, adds credits once), signed `POST /webhook` for closed tabs
- [x] Checkout pop-up in Buy credits; asks for a mobile number when the account has none; a return from Cashfree's page (`/?cf_order=`) finishes the order
- [x] Test payments: `mode: 'test'`, Test badge for users and admin, left out of revenue, totals and "spent"
- [x] Policy, checkout and payments texts name Cashfree
- [x] Sandbox test (13 Dec): ₹50 Creator pack by sandbox net banking → 40 credits added, Paid · Test in Credits → Payments; admin switch checked against the database
- [ ] Webhook hit by Cashfree for real (needs a public https URL; tested with simulated signatures only)
- [ ] Production activation, then one real small payment
- [ ] Merge `cashfree` into `admin`

**Razorpay (12 Dec, replaced):**

Packs are one-time credit packs from the plan master (no renewals). Code: `src/modules/payments/`, `dashboard/src/pages/credits/` (Credits page: Buy credits, Credit history and Payments tabs), `PaymentSuccess.jsx`, `lib/checkout.js`.

- [x] Paperwork: KYC rejected on 13 Dec, first for the "Social networking" category, then on ticket #22354257 (unregistered individual, reel SaaS); Razorpay dropped
- [x] Credits page (Studio / Credits), balance on top of every tab: **Buy credits** (packs from the plan master, Pay opens Razorpay checkout), **Credit history** (passbook with reel titles linked to the reel, 50 at a time with Load more), **Payments** (every pack bought or tried: paid, failed with reason, cancelled, not completed; payment id). Preferences keeps one Credits line with View history / Buy credits
- [x] Server prices the order itself (`POST /api/payments/order`); `POST /verify` checks the checkout signature, fetches the payment from Razorpay, checks order and amount, captures if only authorised, then adds credits and marks the purchase paid in one transaction
- [x] Webhook `POST /api/payments/webhook` with signature check (`RAZORPAY_WEBHOOK_SECRET`) for tabs closed mid-payment; credits are added once whichever path arrives first
- [x] Checkout closed or failed → purchase marked failed with the reason; "No money was taken" message
- [x] Success page: credits added, new balance, order and payment ids; Create a reel / Go to dashboard; back to the dashboard after 8 s
- [x] Entry points: Overview credits card, sidebar credits chip and Buy credits item, Preferences, out-of-credits message on Create reel
- [x] Landing: Buy <pack> → sign up / sign in → Buy credits opens with that pack selected (kept for an hour in localStorage)
- [x] Test mode (12 Dec): success (Starter, Netbanking), cancel, repeat confirmation adds nothing, pack picked before sign-in
- [x] ~~Webhook set up in the Razorpay dashboard~~ (not needed: Razorpay dropped)
- [x] Terms, Privacy and Refund pages
- [ ] GST invoices (Cashfree receipts for now)
- [ ] Failure with a test card

## Phase 4 — Website and UI ✅

- [x] Landing page at `/`: hero with demo reel, topic strip, demos, how it works, features, pricing, FAQ, final CTA, footer (`dashboard/src/pages/Landing.jsx`, `styles/landing.css`)
- [x] "Sign in" and "Start free trial" buttons → Clerk; signed-in users go to the dashboard
- [x] Redesigned sign-in and sign-up pages (split screen, styled Clerk card)
- [x] Demo reels: WhatsApp, FASTag, SIP finance (`dashboard/public/demos/`)
- [x] Paste Script tab works after a script exists
- [x] Footer links: Terms, Privacy, Refund, Shipping, Data deletion, Contact (with a form)
- [x] Instagram section, menu on narrow screens, announcement banner
- [ ] Onboarding: "Make your first reel" with example topics
- [x] Credits left in the sidebar and on Overview
- [x] Simple Create reel flow (topic → script → voice → visuals → render → download)
- [x] Advanced tools only for the admin account
- [x] Credits page (named Credits, not Billing) and Preferences
- [ ] Phone-size check of the studio and landing page

## Phase 5 — Server, storage and deploy ⬜

Decided so far: start on **Oracle Always Free ARM in Mumbai** (2 CPU / 12 GB, account created, Free Tier, home region Mumbai, no server yet). The Pay As You Go upgrade is stuck on a billing-address mismatch (support request 17000304). Railway (`railway-master`) is parked as a fallback. The public pages are on Vercel for now (`vercel-temp`). Add a Hetzner or Oracle Pay-As-You-Go 4-CPU render worker when users grow. Remotion supports Linux ARM64.

- [x] Reel storage on Cloudflare R2 (14 Dec): private bucket `social-media`, folder `user-videos`, 15-minute links; 365 files (196 MB) copied from Cloudinary, all 12 reels play; Cloudinary code and keys removed
- [x] R2 usage guard: storage, uploads and reads counted in MongoDB (`r2_objects`, `r2_usage`); new uploads stop at 9.5 GB / 900K / 9M a month (free tier 10 GB / 1M / 10M)
- [x] Admin → Cloudflare: R2 against the free tier, estimated bill, past months, Flux pictures per day (optional `R2_ANALYTICS_TOKEN` for Cloudflare's own figures, not set)
- [ ] Domain + Cloudflare
- [ ] Oracle server created (Ubuntu, Ampere A1)
- [ ] Docker setup with Remotion dependencies (a `Dockerfile` exists)
- [ ] Check the bundled ffmpeg/ffprobe run on the Linux server (voice, narration join, render check); only tested on Windows so far
- [x] Job queue (MongoDB) for renders and scene planning, and a separate render worker (`npm run worker`)
- [ ] HTTPS with Caddy/Nginx
- [ ] MongoDB moved off the laptop
- [ ] Keys in server `.env`
- [ ] Auto-clean and backups
- [ ] Deploy script

## Phase 6 — Safety, legal and monitoring 🟡

- [ ] Spend limits on every API dashboard
- [ ] Daily cost alert (the costs are already logged)
- [ ] Moderation check on topics and scripts
- [x] Terms, Privacy, Refund, Shipping, Data deletion, Contact pages
- [ ] Remotion licence check
- [ ] Sentry, UptimeRobot, monitoring dashboard and alerts

## Phase 7 — Launch ⬜

See the checklist in [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md#phase-7--launch-checklist).

## Before public launch — Variety 🟡

- [ ] Brand kit per user
- [x] 4 visual themes (Dark, Light, Cartoon, Whiteboard)
- [ ] Image style and voice choice
- [x] Genre packs: Tech, Finance, Science, Facts, History

---

## Known issues

| Issue | Effect | Fix |
|---|---|---|
| Work limit is in memory | Lost on restart; can't span several servers | Renders and scene planning go through the MongoDB queue; script and voice steps still use the in-memory limit |
| Free Cloudflare image quota is small | About 8 images a day | Cloudflare Workers Paid ($5/month); users can upload their own pictures free |
| Groq free tier | Slow or refused when busy; scenes planned one at a time | Paid Groq or OpenAI; then raise `PLAN_PARALLEL_SCENES` |
| Instagram for everyone | Only people with a role on the Meta app can connect | Meta App Review (Advanced Access) |

## Recent work

| Date | Commit | What |
|---|---|---|
| 14 Dec 2026 | branch `cashfree` | Deploy: Vercel site forwarding /api and /admin to Render (`dashboard/vercel.json`, `render.yaml`), copy-to-Atlas script, TRUST_PROXY and a temporary Clerk test-key switch for production, API answers never cached; guide in docs/DEPLOY.md |
| 14 Dec 2026 | `3b4acf8` (branch `cashfree`) | Brand: internal names moved to dycstudio; database copied to `dycstudio_development`, Instagram login re-encrypted (still linked); 93/93 tests pass |
| 14 Dec 2026 | `9205598` (branch `cashfree`) | Brand: SocialStudio renamed to DYC Studio in every page, title, legal page and message; play-button logo with "Design Your Content", favicon |
| 14 Dec 2026 | `0a15cd9`, `2093ae4` (branch `cashfree`) | Storage: Cloudflare R2 instead of Cloudinary, usage guard, Admin → Cloudflare page; files copied; Cloudinary and the driver switch removed |
| 14 Dec 2026 | branch `cashfree` | Payments: "online payment" wording instead of gateway names in code and admin; old purchase records renamed to source `online` with a `gateway` field |
| 13 Dec 2026 | `c9f1231` (branch `cashfree`) | Payments: Cashfree instead of Razorpay, test/live switch in admin, test payments out of revenue; sandbox payment passed |
| 13 Dec 2026 | branch `story-shots` (not merged) | Tried 2 story pictures + camera cuts in the hook; admin's pipeline kept |
| 13 Dec 2026 | `1421c2f`, `3680780` | Docs: production plan brought up to date; theme plan (parked until after launch) |
| 13 Dec 2026 | `d7ce8c3`, `e2b662e` | Admin users: sort by reels or spent, spaced columns, ₹0, Instagram capsules linking to the profile |
| 13 Dec 2026 | `9dc7ba6` | Landing: plan cards could stay invisible when the plans loaded last |
| 13 Dec 2026 | `09176bd`…`05cd8e7` | Banner: Sale style, choice of icon (Gift, Snowman…), exact alignment, bigger bar |
| 13 Dec 2026 | `b65b520`, `bec80c2` | Meta App Review checklist; app settings and permissions trimmed |
| 13 Dec 2026 | branch `vercel-temp` | Public site without sign-in on Vercel for the Razorpay category change (ticket #22354257) |
| 12 Dec 2026 | `fc2ac21`…`74f9952` | Admin panel: Overview, Users, Plans, Payments, Contact us, Banner, API usage |
| 12 Dec 2026 | `0752e28`…`4f3d4ea` | Landing: Instagram section, legal pages, contact form, new WhatsApp demo, business details, nav menu on narrow screens |
| 12 Dec 2026 | `f762871`…`cbb57bc` | Instagram: caption, Unified login, publish and schedule; live post |
| 12 Dec 2026 | `38f7f9e`…`980921d` | Pipeline QA and the 9 fix steps |
| 12 Dec 2026 | `fb1dedf`…`81a7af7` | Razorpay checkout (test mode), Credits page, low and empty balance colours |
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
npm run all            # MongoDB (rs0, port 27029) + API (4017) + studio (5179) + admin; Ctrl+C stops everything
npm test               # all tests
```

Studio and landing: http://127.0.0.1:5179 · Admin: http://127.0.0.1:5179/admin. Each part can also be started on its own (`npm run api`, `npm run dev:dashboard`, `npm run dev:admin`); see the README.
