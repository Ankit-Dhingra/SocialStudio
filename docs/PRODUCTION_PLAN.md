# DYC Studio — Production Plan

*Updated 18 Dec 2026 · live branch `final/dycstudio` · both Render and Vercel deploy from it.*

**The two source-of-truth files.** This file says **how the product runs and the plan from here**: hosting, settings, deploys, and the step-by-step guides for the work still ahead. [PROJECT_STATUS.md](PROJECT_STATUS.md) says **what is done and what is left**, as checklists. There are no other planning docs. Update both in the same commit as the work they describe.

---

## 1. The product

DYC Studio ("Design Your Content", dycstudio.in) turns a topic or a Hinglish script into a 1080×1920 Instagram reel:
- an AI script;
- a Hindi voice with word timing;
- an animated scene plan with story pictures;
- captions, rendered with Remotion.

Users buy one-time credit packs through Cashfree (1 credit = 1 reel). They can publish straight to their Instagram professional account. The owner runs everything from an admin panel at `/admin`.

**What "production ready" means:**
1. A stranger can sign up, pay, and make a reel with no help.
2. Every reel's cost is covered by what the user pays.
3. It runs 24×7 on a server, not on a laptop.
4. When something breaks, the owner hears about it before the users do.

---

## 2. How it runs today (live since 14 Dec 2026)

The site is live but **not announced**. It runs on free services until the Oracle server exists.

```
visitor ──► https://dycstudio.in   Vercel: landing page, legal pages, studio (built from dashboard/)
              │
              ├─ /api/*  /admin  /admin/*  /health ──► https://dycstudio-api.onrender.com   Render: the API
              │                                          ├─ MongoDB Atlas M0   (database dycstudio_production)
              │                                          ├─ Cloudflare R2      (bucket social-media, folder user-videos)
              │                                          └─ Cashfree (live) · Clerk · Instagram · Groq · Sarvam
              └─ every other path ──► dashboard/dist/index.html
```

| Piece | Service | Plan | Configured in |
|---|---|---|---|
| Website + studio | Vercel, existing project `social-studio`, Root Directory `dashboard` | Hobby (free) | `dashboard/vercel.json` (build, rewrites to Render, headers) |
| API + admin panel | Render web service `dycstudio-api`, Singapore, branch `final/dycstudio`, Blueprint `dycstudio` | Free (512 MB) | `render.yaml` |
| Database | MongoDB Atlas project and cluster `dycstudio`, **AWS Mumbai (ap-south-1)**, user `dycstudio_app`, network `0.0.0.0/0` | M0 (free) | by hand |
| Files (videos, voice, pictures) | Cloudflare R2, private bucket `social-media`, folder `user-videos`, 15-minute links | Free tier; the app's guard stops new uploads at 9.5 GB, 900K uploads or 9M reads a month | `R2_*` settings |
| Domain + DNS | GoDaddy: `A @ → 216.198.79.1`, `CNAME www → 98e362a816ff9f08.vercel-dns-017.com.`; `www` redirects to the apex; SSL from Vercel | — | by hand |
| Keep-awake | UptimeRobot checks `https://dycstudio-api.onrender.com/health` every 5 minutes and emails on failure | Free | by hand |
| Payments | Cashfree **production** (`CASHFREE_MODE=live`); `https://dycstudio.in` whitelisted (Approved) | — | Render settings + Admin → Payments |
| Sign-in | Clerk **production** instance for `dycstudio.in` (since 15 Dec; `pk_live_`/`sk_live_` keys, DNS verified at GoDaddy) | Free | Render settings |

**Limits we accept until Oracle:**
- **No reel rendering.** `RENDER_WORKER=off`, because Remotion and Chrome need about 2 GB and the free instance has 512 MB. Script, voice, scene plans, stills, payments, admin and Instagram publishing all work. Render jobs wait in the queue.
- Render's free instance sleeps after 15 minutes without traffic. UptimeRobot keeps it awake. The first request after a sleep can still take about 30 seconds.
- Vercel Hobby is for non-commercial use. Move to Oracle (or Vercel Pro) before real sales grow.
- No paid AI keys on live Render yet: Groq and Sarvam are on free/dev limits on live, and Flux pictures are off (`CLOUDFLARE_*` keys commented out on live). Locally on `Ankit/finalPipeline`, OpenAI (`$6` monthly cap), Sarvam (`₹64` balance), and Cloudflare free tier are active for testing; models are locked to `gpt-6.1-terra` (`SCRIPT_MODEL`, `OUTLINE_MODEL`) and `gpt-6-luna` (`BEAT_MODEL`, `BEAT_REASONING_EFFORT=low`). All `19/19` OpenAI strict schemas verified live. The scene kit has **14 generic scene kinds** (including `list` and `calc`), `phone.summary` inside the upgraded **iPhone 15 Pro** Remotion mockup, **all 1,500+ Lucide icons**, `outline.chapters`, centered `minHeight` `Node` wrapping, meaning-first pacing + dead-air guard (`list`/`cards`/`calc` kept ≥2 items per shot), genre-safe anti-clone `quality-examples.ts`, non-forced observable-moment hook cues across all 5 genres, `story` `title` hold (≥2.5–3s), active-only upward `Notes` stacking + safe `flow` left-note routing, `list` `short(34)` labels with font step-down, and `list`/`calc` added to `manualDirectorPrompt` short mode. Verified across all 5 genres + English + all 4 themes with `0` fallbacks and `0` issues; split-director baseline locked & pushed on `origin/Ankit/finalPipeline` prior to single-shot A/B testing (`Luna` vs `Terra`).

### Deploying

- **Push to `final/dycstudio`, and both sides update.** Render redeploys the API (`autoDeploy: true`). Vercel builds the site (Production Branch Tracking = `final/dycstudio`).
- Render runs: build `npm ci --include=dev && npm --prefix admin/web ci --include=dev && npm run build:admin`, start `npm start`, health check `/health`.
- **Roll back:** Render → service → Events → an earlier deploy → Rollback. Vercel → Deployments → an earlier one → Promote to Production.
- **Before every push:** `npx tsc --noEmit -p .`, `npm test`, `npm run build:dashboard`, `npm run build:admin`.
- **After a push:** run the quick checks below.

**Quick checks** (all should pass):

| Check | Expected |
|---|---|
| `curl -s https://dycstudio.in/health` | `"service":"DYC Studio API"` |
| `curl -sI https://dycstudio.in/api/plans` | `200` and `cache-control: no-store` |
| `https://dycstudio.in/` | landing page with the 3 packs and their prices |
| `https://dycstudio.in/admin/` as the owner | admin overview with the live data |
| Render → Logs after a deploy | `DYC Studio API running…` and **no `[Payments]` warning lines** |

The API prints a `[Payments] …` warning at start-up in three cases:
- the live keys are missing;
- the mode is test (sandbox);
- `PUBLIC_APP_URL` is not https.

If any of these lines shows, fix it before anyone pays.

### Settings (environment variables)

**Where secrets live.** Keys, passwords and connection strings are kept in only three places:
- `env.dev` (local development, read by the app) and `env.live` (private copy of Render's values, never read by the app) on the owner's laptop, both git-ignored. The old `.env` is only read when there is no `env.dev`, and can be deleted;
- Render → `dycstudio-api` → Environment;
- the owner's password manager (including the Atlas address and `INSTAGRAM_TOKEN_KEY`).

They are never written in chat, in a commit or in these docs. Agents list setting **names** only.

**Fixed values in `render.yaml`** (not secret, change them in the file):

| Setting | Value |
|---|---|
| `NODE_VERSION` | `22` |
| `NODE_ENV` | `production` |
| `FRONTEND_URL`, `PUBLIC_APP_URL` | `https://dycstudio.in` |
| `TRUST_PROXY` | `2` |
| `RENDER_WORKER` | `off` |
| `CASHFREE_MODE` | `live` |
| `R2_BUCKET`, `R2_PREFIX` | `social-media`, `user-videos` |
| `INSTAGRAM_REDIRECT_URI` | `https://dycstudio.in/api/instagram/callback` |

**Secrets, filled in Render** (`sync: false` in `render.yaml`):
- Database and sign-in: `MONGODB_URI` (Atlas, database `dycstudio_production`), `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `OWNER_EMAIL`, `OWNER_CLERK_USER_ID`.
- Storage: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
- Instagram: `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_CONFIG_ID`, `INSTAGRAM_TOKEN_KEY`.
  - The live server's `INSTAGRAM_TOKEN_KEY` is its own key, different from local. Never change it, or saved Instagram logins stop opening.
- Payments: `CASHFREE_LIVE_APP_ID`, `CASHFREE_LIVE_SECRET_KEY`, `CASHFREE_TEST_APP_ID`, `CASHFREE_TEST_SECRET_KEY`.
- AI: `OPENAI_API_KEY`, `SCRIPT_MODEL`, `OUTLINE_MODEL`, `BEAT_MODEL`, `BEAT_REASONING_EFFORT`, `GROQ_API_KEY`, `GROQ_API_KEYS`, `GROQ_MODEL`, `SARVAM_*`, `REEL_DIRECTOR_PROVIDER`, `REEL_KIT_DIRECTOR_PROVIDER`, `REEL_KIT_DIRECTOR_BACKUP_PROVIDER`. Optional: `DAILY_REEL_LIMIT` (default 10).
- Safety and monitoring (from `feat/studio-upgrades`, all optional): `SENTRY_DSN` (Render) and `VITE_SENTRY_DSN` (Vercel) turn on error reports; `COST_ALERT_INR` (default 500) and `COST_ALERT` (`off` turns it off) for the daily API-cost alert; `MODERATION` (`off` turns it off) and `MODERATION_MODEL` (OpenAI, default `gpt-6-luna`; the Groq fallback uses `GROQ_MODEL`). `REEL_KIT_DIRECTOR_MODEL` now sets only the Groq backup director's model.

Every setting is described in `.env.example`.

**Data.** The live database `dycstudio_production` (Atlas) and the local `dycstudio_development` are separate.
- The live data started on 14 Dec as a one-off copy of local: 18 collections, 433 documents, with Instagram logins re-encrypted for the live key.
- The copy script was deleted after use. It is in git history at `bfb1072`: `scripts/deploy/copy-db-to-cloud.ts`.

**If something fails:**

| Problem | What to do |
|---|---|
| The deploy log names a missing setting | Fix it in Render → Environment → Save, rebuild and deploy. |
| Sign-in fails with an origin error | Check the Clerk production instance's domain and DNS records (§4.3), and that Render has the `pk_live_`/`sk_live_` keys. |
| The site works but `/api` calls fail | Check that the Render address in `dashboard/vercel.json` still matches the service. |

---

## 3. The plan from here

In order. Each stage waits on the one before; the code work in 3.5 can happen any time.

### 3.1 Finish the quiet go-live
`final/dycstudio` is live on Render and Vercel since 15 Dec (site, API, admin panel and webhook address checked after the switch). `cashfree` is kept as it was: to go back, set both branches to `cashfree`.

Render's unused voice settings (`TTS_PROVIDER`, `EDGE_TTS_VOICE`, `ELEVENLABS_*`) were deleted on 17 Dec. The old Cloudinary account was emptied the same day (all files and folders; everything is on R2), and the old local database `socialstudio_development` was dropped.

**Sarvam has no credits** (found 17 Dec): every voice call returns 402, on the live site too. Top it up before anyone makes a reel.

**The 17 Dec round (`feat/studio-upgrades`) is pushed but not live.** To put it live, in this order:
1. top up Sarvam; make the voice samples (`npx tsx scripts/make-voice-samples.ts`, ffmpeg on PATH) and test one English reel;
2. ~~create a Sentry project and add `SENTRY_DSN` (Render) and `VITE_SENTRY_DSN` (Vercel)~~ **done 18 Dec:** free Developer org `dyc-studio` (no payment method), projects `dycstudio-api` + `dycstudio-web`, warning email alert rule on `dycstudio-api`, `SENTRY_DSN` in Render (redeploy + `/health` verified), `VITE_SENTRY_DSN` in Vercel Production (activates when Vercel deploys on merge);
3. merge `feat/studio-upgrades` into `final/dycstudio` (the push deploys Render and Vercel), then check `/health`, the landing page, Preferences and Create reel on dycstudio.in;
4. check the studio and landing page on a real iPhone and Android phone.

Step-by-step list of the round: [LIVE_CHECKLIST.md](LIVE_CHECKLIST.md).

The last checks on the live site:
- the ₹1 live payment (§4.1);
- write a script and make the voice in the studio;
- send a contact-form message and see it in Admin → Contact us;
- open the studio on a real phone and make one reel up to the preview.

### 3.2 Move the outside accounts to dycstudio.in (owner)
- **Meta:**
  - production URLs and the rename to DYC Studio (§4.2, part 1): **done 15 Dec**;
  - business verification: **on hold**, because there is no business registration document yet (Udyam MSME, GST or shop registration);
  - then App Review (§4.2, part 2). The draft exists (`1878812626907276`).
  - **Until approved, users see Instagram as "Launching Soon"** (see "Turning Instagram back on" in §4.2). Users download reels and post them from the Instagram app.
- **Clerk:** production instance + Google OAuth (§4.3): **done 15 Dec**.
- **Cashfree:** business name and website on checkout → DYC Studio / dycstudio.in: **done 15 Dec**.
- **Brand:**
  - support email `support@dycstudio.in` (ImprovMX → `dycstudioofficial@gmail.com`, MX + SPF at GoDaddy DNS, `dashboard/src/lib/business.js` updated): **done 15 Dec**;
  - the `@dycstudio` handles;
  - the IP India trademark search and filing (class 42, and 9).

### 3.3 Paid keys
- An OpenAI key (needs the OpenAI provider, 3.5) or paid Groq; spend limits on every AI dashboard.
- Cloudflare Workers Paid for more Flux pictures. The R2 card is on the same Cloudflare account: decide before upgrading.
- A $1 budget alert on Cloudflare (Billing → Budget alerts).

### 3.4 Oracle server: rendering on (§4.4)
Oracle Always Free Arm in Mumbai, 2 CPU / 12 GB.
- **Blocked:** the Pay As You Go upgrade is stuck on a billing-address mismatch (support request 17000304).
- After the move, Render, the UptimeRobot keep-awake and (optionally) Vercel retire.

### 3.5 Code work (any time)
1. **OpenAI provider (`Ankit/finalPipeline`, built & hardened 18 Dec):** Responses API provider (`src/modules/ai-script/openai-provider.ts`) with Groq fallback across script, visual director (`OUTLINE_MODEL`/`BEAT_MODEL`/`BEAT_REASONING_EFFORT`, including immediate outline fallback on provider errors without leaking errors into the backup prompt), and moderation; Gemini removed (`gemini-provider.ts`, `GEMINI_*` in `render.yaml`/`.env.example`, `admin/server/usage.ts`, Privacy Policy). Review fixes on 18 Dec: cut-off answers are errors (never half a JSON), no-credit 429s (`insufficient_quota`) switch to Groq at once, moderation uses `none` effort with 200 tokens (Groq fallback raised to 500 tokens), script calls use strict JSON schema (`8-key` for tech Hinglish, `9-key` with `roman` for other genres/English), outline + all 12 beat kinds use strict schemas derived from `reel-spec.ts` with `stripNulls()` (Groq fallback untouched; 422 cut-offs/refusals retry on OpenAI instead of switching the rest of the reel to Groq), `ping.ts --schemas` verified **17/17 schemas accepted live** by OpenAI `gpt-6-luna` (18 Dec), §5.5 (`STORY_PICTURES=classic|two`, default `classic`) and §5.6 (`IMAGE_PROVIDER=cloudflare|openai`, default `cloudflare`, metered in API usage) built. §5.7 decision: keep `0.25` credit per paid redraw with no cap on paid redraws; revisit 1 free redraw after real metered costs. Script model locked to `gpt-6.1-terra` (19 Dec, ~₹0.39 cached / ₹0.77 cold per script; prompt upgraded across all 5 genres + English with personal hooks, natural spoken Hinglish, once-only hedging, and `240–280` word ~1.5 min balance; original saved as `master-script-prompt.v4-backup.txt`). Visual dry-plan check on Zomato (`two` mode): ₹2.10 total (Terra outline ₹1.17 + 12 Luna beats ₹0.93, 49% cache hit); beat quality checks tightened for generic headings, echo values, vague record values, trailing punctuation, and calm payoff cuts. Still to build/test: QA bench scripts (§5.8) and the QA test rounds. Note: `GEMINI_*` removed, `REEL_DIRECTOR_PROVIDER=openai` set, and `CLOUDFLARE_*` uncommented in local `.env` / `env.dev` (`env.live` untouched until deploy). All 4 services verified via `scripts/qa/ping.ts` (18 Dec: OpenAI `gpt-6-luna` fixed from unsupported `minimal` to `low`/`none` reasoning effort, Sarvam `bulbul:v4-flash`, Groq Whisper, Cloudflare free tier configured).
2. **Merges:** `final/dycstudio` → `admin`, then a pull request `admin` → `main` (`main` has split from `cashfree`: 69 commits behind, with 39 of its own from the old SocialStudio version, so expect conflicts).
   - Change Render and Vercel to `main` once it is merged.
3. **Phone-size check:** the studio is responsive since 15 Dec (small-screen rules are in `dashboard/src/styles/studio-mobile.css`, imported last); the iPhone stuck-header fix is on `feat/studio-upgrades`. Left: one pass on real phones after the merge.
4. **Limits:**
   - per-user daily reel cap (10) and the free-reel watermark: **done 15 Dec**;
   - an image-regeneration cap: decided after the models.
5. **Safety:** **done on `feat/studio-upgrades` (17 Dec)**:
   - moderation of topics and script text before anything is charged (`src/modules/safety/moderation.ts`);
   - Sentry for the API, worker and website (`src/bootstrap/monitoring.ts`, `dashboard/src/lib/monitoring.js`): **setup done 18 Dec** on Sentry's free Developer plan (`dyc-studio` org, no card on file; `dycstudio-api` + `dycstudio-web` projects; warning email alert rule for `#dyc-studio`; `SENTRY_DSN` in Render and `VITE_SENTRY_DSN` in Vercel Production). Activates live once `feat/studio-upgrades` is merged into `final/dycstudio`;
   - the daily API-cost alert (`admin/server/cost-alert.ts`): hourly, once a day, to Sentry and Admin → Overview. It needs real prices in Admin → API usage → Prices.
5a. **Studio upgrades (`feat/studio-upgrades`, 17 Dec): built, not live.** Look previews; voice, speed and language choices (Hinglish, English; `src/modules/tts/voices.ts`); English reels; "Post it in 3 steps"; first-reel guide; iPhone stuck-header fix; the landing demos in an accurate iPhone 15 Pro frame (`dashboard/src/components/IPhone.jsx`); honest wording (Instagram "coming soon", Hinglish and English). The earlier landing page and logo stay (a full redesign was tried and reverted at the owner's request). **Left:** voice samples after the Sarvam top-up, one English reel end to end, the merge (§3.1), a real-phone check.
5b. **Models and costs (text decided 18 Dec):** OpenAI only for text: `gpt-6.1-terra` for the script, caption and outline, `gpt-6-luna` for scene beats and moderation, with an emergency backup on another provider (replaces `gemini-2.5-flash`). Pictures: test `flux-2-klein-9b` against OpenAI `gpt-image-2.6-flare`. To build: OpenAI provider, separate outline model, prompt caching, per-genre picture limit, free moderation fallback, redraw cap; then the 10-topic test and real prices in Admin. About ₹16–20 a reel. Full list: LIVE_CHECKLIST B. Testing and lock, step by step: [PIPELINE_TESTING.md](PIPELINE_TESTING.md) (owner pays $5 OpenAI and ₹100 Sarvam; pictures compared on Flux klein 9B vs OpenAI gpt-image-2.6-flare, no Gemini payment). After the lock: merge into `final/dycstudio`, new settings on Render, one real reel, phone and ₹1 payment tests, then Oracle and the merges to `main`. Owner: an OpenAI key ($5) and ₹100 on Sarvam.
5c. **Lock the video style** after the models are chosen: a 20-topic test set in both languages, render and check, golden stills, and a QA gate (LIVE_CHECKLIST G).
6. **Oracle server files:**
   - Docker with Caddy for HTTPS (a `Dockerfile` exists);
   - daily MongoDB backups;
   - deploy on push.

### 3.6 Launch (§5)
Soft launch to 20–50 people, then public.

**After launch:** System / Light / Dark themes (§6).

---

## 4. Guides for the work ahead

### 4.1 Cashfree: the ₹1 live test
The webhook needs no setup: every order carries `https://dycstudio.in/api/payments/webhook` (from `PUBLIC_APP_URL`). Checked on the live site on 15 Dec: unsigned events are refused (400), events signed with the live and the test key are accepted (200). Each event is one `[Payments] Webhook (live): …` line in Render's logs; look for it after the ₹1 test.
1. `https://dycstudio.in/admin` → **Plans** → add "Test ₹1": 1 credit, price ₹1, Active.
2. Sign in on `https://dycstudio.in` with a **normal** account (not the owner) → Credits → buy "Test ₹1" → pay with UPI.
3. Check:
   - the account has +1 credit;
   - Credits → Payments shows it Paid, with no Test badge;
   - Admin → Payments shows it as live and paid.
4. Admin → Plans → set "Test ₹1" inactive.
5. Optional: refund the ₹1 in the Cashfree dashboard.

**How payments work** (for anyone changing the code: `src/modules/payments/`):
- The server prices the order from the plan in MongoDB. The browser never sends a price.
- If the account has no mobile number (from Clerk or `user_phones`), `POST /api/payments/order` returns `code: 'phone'` and `BuyTab.jsx` opens a modal popup asking once; `src/modules/accounts/phones.ts` validates against dummy/invalid numbers (`saneIndianMobile`) and saves one unique number per user in `user_phones` (returning `409` `phone_in_use` if another account already owns it).
- Each purchase is a `subscriptions` row, and the Cashfree order id is `dyc_<subscription id>` (older orders: `ss_…`).
- When the checkout pop-up closes, `POST /api/payments/verify` reads the order's payments from Cashfree. It checks the amount (in paise) and the currency, then adds the credits.
- `POST /api/payments/webhook` does the same for tabs closed early. It accepts only events signed with the secret of the mode the order was made in.
- Every 10 minutes the server also asks Cashfree about the last day's unpaid orders (`startPaymentCheck`), so a payment still counts if the browser and the webhook were both missed.
- `subscriptions.gatewayOrderId` and `requestId` are unique and must be left out, never saved as null: the null default allowed only one online purchase at a time wherever the unique index existed. Fixed 15 Dec; `preparePurchases` cleans old rows at start-up.
- Credits are added once per purchase, whichever path arrives first (ledger key `purchase:<subscription id>`, in a MongoDB transaction).
- Test-mode purchases carry `mode: 'test'`, show a Test badge, and stay out of revenue.
- Admin → Payments can switch test/live; the choice is saved in `payment_settings` and is currently "follow `.env`", i.e. live.
- Tests: `tests/payments.test.ts`, `tests/purchases.test.ts` (needs local MongoDB).

### 4.2 Meta: production URLs, then App Review
**The app:**
- Meta app **DYC Studio** (renamed from SocialStudio on 15 Dec), App ID `1876222380499634`, use case *Manage messaging & content on Instagram*.
- Facebook Login for Business configuration `2193482645385956` ("Instagram API (Unified Login)").
- Business portfolio "Social Studio" (id `1502453176284293`).
- Permissions: `instagram_basic` and `instagram_content_publish` (other template permissions removed on 13 Dec).

Until App Review approves them, only people with a role on the app can connect Instagram.

**Part 1: production URLs** (done 15 Dec: all of the steps below, and Connect tested with `@behindthetech.ai` on dycstudio.in)
1. Instagram → API setup with Instagram login → Business login settings:
   - OAuth redirect URI `https://dycstudio.in/api/instagram/callback`;
   - Deauthorize callback `https://dycstudio.in/api/instagram/deauthorize`;
   - Data deletion request `https://dycstudio.in/api/instagram/data-deletion`.
2. App settings → Basic:
   - privacy `https://dycstudio.in/privacy`, terms `https://dycstudio.in/terms`, data deletion `https://dycstudio.in/data-deletion`;
   - app domain `dycstudio.in`, website `https://dycstudio.in/`.
3. Rename the app (and the portfolio if wanted) to **DYC Studio**, so the Instagram login screen matches the site.
4. Test: Studio → Instagram → Connect on dycstudio.in with the owner's Instagram.

**Part 2: App Review**
1. **Business verification** of the portfolio. It needs a legal document in its name (Udyam, GST or shop registration) and a matching website and email.
2. **Reviewer test account:** a studio login with credits and a finished reel, plus an Instagram professional account they can use (or instructions to use their own).
   - Rendering needs Oracle, so prepare the finished reel before then, or after the move.
3. **Screencast** (about 2 minutes, English UI):
   1. Landing → Sign in, with the URL bar showing.
   2. Account → Instagram → Connect → Continue with Instagram → choose the account → allow → "Connected" with the username and picture.
   3. Library → a finished reel → Publish → Now → caption → Approve → "Published".
   4. The new reel on the Instagram profile.
   5. Back in DYC Studio: the post listed, Schedule shown briefly, Disconnect.
4. **Submit** both permissions for Advanced Access, with these write-ups:
   - *instagram_content_publish:* "DYC Studio is a web tool that turns a topic or script into a short vertical video (an Instagram reel). After a reel is rendered, the user can publish it to the Instagram professional account they connected, either immediately or at a time they choose (up to 10 days ahead). We use instagram_content_publish only to create the reel container with the user's video and caption and publish it to that account, when the user clicks Approve in the Publish dialog. We never post without the user's explicit action, and we do not edit or delete existing posts."
   - *instagram_basic:* "After the user connects Instagram, we read the connected account's id, username and profile picture to show which account reels will be published to (on the Instagram page and in the Publish dialog), and to check the account is a professional account before publishing. We don't read the user's media, followers or messages."
   - *Reviewer steps:*
     1. Sign in with the test login.
     2. Account → Instagram → Connect Instagram → Continue with Instagram, allow access.
     3. The page shows the username and picture.
     4. Library → the finished reel → Publish → Now → Approve. It appears on Instagram within about a minute.
     5. Optional: Publish → Schedule.
     6. Disconnect from the Instagram page. Data deletion is described at /data-deletion.
5. After approval: **Publish** the app (all required settings are already complete).

**Turning Instagram back on** (after App Review is approved). Since 15 Dec the studio shows Instagram as Launching Soon; only the dashboard changed, and the API still connects and publishes:
1. `dashboard/src/pages/Instagram.jsx`: export the full page (`InstagramPageFull`) as `InstagramPage` again, and delete the Launching Soon card.
2. `dashboard/src/pages/CreateReel.jsx` and `dashboard/src/pages/Library.jsx`: give "Publish to Instagram" back its `onClick={() => setPublishing(true)}`, remove `disabled` and the Launching Soon tag.
3. `dashboard/src/pages/Landing.jsx`: remove the Launching Soon pill from the Instagram section.
4. Remove the unused `ig-soon-*` / `lp-ig-soon-*` styles, build, and test publishing with a non-owner account.

### 4.3 Clerk production instance (done 15 Dec)
Done: the instance for `dycstudio.in`, DNS at GoDaddy, live keys in Render, `CLERK_TEST_KEYS_IN_PRODUCTION` removed from Render and `render.yaml`, the owner signed up again and `OWNER_CLERK_USER_ID` updated, `/admin/` checked with two-factor, and Google OAuth configured with custom credentials (Google Cloud project `dyc-studio`, published to production, enabled for sign-up and sign-in, verified on `dycstudio.in/sign-in`). Kept here as the record of how it was set up.

Production accepts only `pk_live_` / `sk_live_` keys; the temporary `CLERK_TEST_KEYS_IN_PRODUCTION` switch was removed from the code on 15 Dec.

1. Clerk → create the **production** instance for `dycstudio.in`. Add the DNS records it lists at GoDaddy and wait for them to verify.
2. Set up Google sign-in with your own Google OAuth credentials, as Clerk's production instance asks.
3. Rename the application to **DYC Studio** (it shows on the sign-in box and in emails).
4. Sign up once on the live site with the owner's email. Production users are new: development users don't carry over.
5. Render → Environment:
   - set `CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` to the `pk_live_` / `sk_live_` keys;
   - set `OWNER_CLERK_USER_ID` to the new production user id;
   - **delete** `CLERK_TEST_KEYS_IN_PRODUCTION` (also remove it from `render.yaml`);
   - redeploy.
6. Check that sign-in has no "Development mode" badge, and that `/admin` opens for the owner (with two-factor).
7. Existing users in the database were made under development ids. Each one gets a fresh account on first production sign-in; their old credits stay linked to the old id.
   - Only test accounts exist so far, so nothing needs moving.

### 4.4 Moving to the Oracle server
1. After the PAYG upgrade, create the Ampere A1 server in Mumbai (Ubuntu, 2 OCPU / 12 GB) and stop the old paid E3 instance.
2. Install Docker. Build from the repo's `Dockerfile` (it installs Chrome's libraries and ffmpeg and builds the admin panel). Add Caddy for HTTPS.
3. Copy every Render setting (`env.live`) into the server's `.env`, then:
   - **remove** `RENDER_WORKER=off`, so renders run;
   - drop `TRUST_PROXY` or set it to match Caddy (1 hop);
   - keep the same `MONGODB_URI` (Atlas) and `INSTAGRAM_TOKEN_KEY`.
4. Check that the bundled ffmpeg/ffprobe run on Linux Arm (voice, narration join, render check); so far they were tested only on Windows. Render one reel end to end.
5. Point DNS at the server:
   - either the whole domain (serve `dashboard/dist` from the API or Caddy);
   - or only the API, keeping Vercel and changing the address in `dashboard/vercel.json`.
6. Daily backups: Atlas M0 has no automatic backup, so run a scheduled `mongodump` to R2 or the server disk.
7. Turn off Render and the UptimeRobot keep-awake. Point UptimeRobot at the new `/health` as a real uptime alert.

---

## 5. Launch checklist

**Before the soft launch**
- [ ] Cashfree live: a real small payment tested (§4.1)
- [ ] Rendering works on the live site (Oracle, §4.4)
- [x] Clerk production (§4.3)
- [ ] Instagram for every user (Meta App Review, §4.2), or launch with Instagram still "Launching Soon"
- [ ] Paid AI keys, with spend limits on every dashboard
- [ ] Backups, uptime alert and error tracking on
- [x] A support email that is actually checked (`support@dycstudio.in` → `dycstudioofficial@gmail.com` via ImprovMX)
- [ ] The 20-topic quality test passes (§3.5)

**Soft launch (weeks 1–2)**
- [ ] Invite 20–50 people (followers, creator friends, tech page owners); give 5 free credits for feedback
- [ ] Watch Admin daily: failed reels, cost per reel, time per reel
- [ ] Fix the top 3 complaints

**Public launch**
- [ ] A "made with DYC Studio" reel on Behind The Tech, the link in the Instagram bio and YouTube description
- [ ] A launch offer (Admin → Plans offer price, or the Banner)

**Every month after**
- [ ] Money in vs API and server cost; keep API cost under 40% of revenue
- [ ] Adjust pack prices or credits if the cost per reel changes

---

## 6. Later: System / Light / Dark themes

Parked until the launch work is done. The estimate is about 5–6 days.

1. **Named colours, no visible change (~2 days).** Replace the colours written straight into the CSS and JSX with named ones (background, surface, text, border, accent, good/warning/bad, shadow).
   - The see-through white overlays are the main trap.
   - Direct colours counted on 13 Dec (re-count before starting): admin ~60, studio ~340, landing ~200.
2. **Light values and the switch (~2 days).**
   - A script in `index.html` sets the theme before first paint.
   - It follows the system setting live and sets `color-scheme`.
   - The switch lives in Preferences and the admin sidebar.
   - The Clerk `appearance` needs a light version.
3. **Landing page (1–1½ days):** decide first. Either keep it dark-only (common for SaaS), or design a real light version (soft shadows instead of glows).
4. **Test** every screen in both modes, on desktop and phone sizes, with text contrast at least 4.5:1.

Never theme the reels, previews, banner styles, brand colours or the logo. No new brand colours are applied: a light ink/paper/marigold landing redesign was tried on 17 Dec and reverted at the owner's request; the coral preview of 14 Dec was dropped.

---

## 7. Costs and pricing

**Packs** (one-time, never expire, edited in Admin → Plans):

| Pack | Price incl. GST | Credits |
|---|---|---|
| Starter | ₹599 | 15 |
| Creator | ₹1,199 | 40 |
| Pro | ₹2,499 | 100 |

- New accounts get 2 free credits. Until the first paid pack, every reel carries a large moving DYC Studio watermark. Any paid pack removes it for all credits, free ones included; a reel made earlier is rendered again without it at no cost. Gifted credits don't remove it.
- An account can start 10 new reels a day (India time). Reels that failed and were refunded don't count; the owner has no limit.
- A reel costs 1 credit. A new plan, a redrawn picture, an extra render or a rewritten Instagram caption costs 0.25.
- The first of each is included: the caption written with the script, the first plan, the first render. Editing a caption by hand is free.
- Our failures give the credit back.

**Expected API cost per reel with OpenAI** (check the price pages before launch):

| Step | Service | Approx. cost |
|---|---|---|
| Script | gpt-5-mini | ₹0.50 |
| Scene plan | gpt-5-mini | ₹6–10 |
| Story pictures | gpt-image-1-mini | ₹1–4 |
| Voice | Sarvam | ₹2–4 |
| Word timing | Groq Whisper | ₹0.20 |
| **Total** | | **₹12–20** |

**Margin rules:**
- API cost stays under 40% of what the user pays per reel.
- Regenerations use part of a credit.
- Re-check monthly from Admin → API usage; enter the real API prices there first.

**Servers:**
- Now: ₹0 (free tiers).
- Oracle: ₹0.
- Add a ₹800–1,800/month 4-CPU render worker (Hetzner, or Oracle PAYG) when reels wait over 10 minutes. One worker makes about 12–15 reels an hour.
