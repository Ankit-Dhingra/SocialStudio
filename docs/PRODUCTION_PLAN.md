# DYC Studio — Production Plan

*Written 5 Dec 2026 · Updated 14 Dec 2026 (branch `cashfree`, made from `admin`). Related: [META_APP_REVIEW.md](META_APP_REVIEW.md), [THEME_PLAN.md](THEME_PLAN.md), [PROJECT_STATUS.md](PROJECT_STATUS.md) (its 12 Dec summary is out of date; this file is current).*

## Where we are (14 Dec 2026)

The product is built and tested locally, end to end: reel engine with themes and genres, the user studio, credits, Cashfree checkout (sandbox-tested), Instagram publishing, the public website and the admin panel. What is left is mostly **accounts, paperwork and the server** (domain, hosting, Cashfree production activation, Meta App Review), plus a few pieces of code.

| Phase | Status |
|---|---|
| 0. Reel engine | ✅ Done |
| A. Reel quality, themes, genres | ✅ Done (a few extra scene types moved to later) |
| B. User flow | ✅ Done |
| C. Plans, payments, credits | ✅ Done with Cashfree in **test mode** (sandbox payment passed 13 Dec); live waits for Cashfree activation |
| D. Instagram publishing | ✅ Built and live-tested; public use waits for Meta App Review |
| E. Admin panel | ✅ Done |
| 1. Automation with OpenAI | 🟡 Studio flow done on Groq; **OpenAI provider not written yet** |
| 2. Accounts, credits, limits | 🟡 Done except trial watermark and per-user daily caps |
| 3. Payments | 🟡 Cashfree built and sandbox-tested (branch `cashfree`); waiting for production activation |
| 4. Website and UI | ✅ Done; phone-size check left |
| 5. Server and deploy | 🟡 Storage on Cloudflare R2 done (14 Dec); server waits for Oracle and a domain |
| 6. Safety, legal, monitoring | 🟡 Legal pages done; moderation and monitoring not started |
| 7. Launch | ⬜ Not started |

### What is built
- **Reel engine:** Groq script, Sarvam Hindi voice, Whisper word timing, Remotion stills and MP4. 4 looks (Dark, Light, Cartoon, Whiteboard), 5 genres (Tech, Finance, Science, Facts, History), motion-comic story scenes, and data scenes (chart, compare, stat, timeline, diagram).
- **Pipeline fixes after QA (12 Dec, all 9 steps):**
  - layouts fit any item count, and icons come from a fixed list;
  - failed scenes are retried instead of being filled with filler;
  - captions are written from the script's own Roman version;
  - scenes are planned in a MongoDB job queue, with time limits and a per-reel lock;
  - the newest 3 versions of each reel are kept;
  - when pictures fail: background retry, refund after about a day, and free "upload your own";
  - studio polish: app dialogs, a reel page in Library, real draft stages.
- **Studio for users:**
  - Overview; step-by-step Create reel (Topic + Script → Voice → Visuals → Render), read and edited in Hinglish;
  - Preferences (genre, look, channel name); Drafts and Library;
  - a render queue in MongoDB with a separate worker option;
  - an admin-only Advanced studio.
- **Credits:**
  - 2 free on sign-up; 1 per reel; 0.25 for a new plan, picture or render;
  - our failures put the credit back;
  - every change is one passbook line, written in a MongoDB transaction;
  - Credits page with Buy, Credit history and Payments tabs; amber/rose for low or empty balances.
- **Payments (Cashfree, test mode; branch `cashfree`, 13 Dec):**
  - Razorpay rejected the account (an unregistered individual selling reel software), so payments moved to **Cashfree**;
  - plan master in MongoDB: Starter ₹599/15, Creator ₹1,199/40, Pro ₹2,499/100, as one-time packs that never expire;
  - the server sets the price and opens a Cashfree order; Cashfree's checkout pop-up takes UPI, cards, net banking and wallets;
  - when the pop-up closes, the server asks Cashfree for the order's payments and adds the credits once; a signed webhook does the same if the tab was closed;
  - Cashfree needs a mobile number: accounts without one are asked once before the pop-up;
  - **test/live switch:** test and live keys both sit in `.env`, `CASHFREE_MODE` sets the default, and Admin → Payments can switch (logged); test payments get a Test badge and stay out of revenue;
  - a ₹50 sandbox payment passed end to end on 13 Dec (40 credits added, Test badge in Credits → Payments);
  - success page; landing "Buy pack" → sign-up → pack preselected.
- **Instagram:**
  - an English caption is written with every script;
  - connect through Meta's Unified login ("Continue with Instagram");
  - publish now or schedule up to 10 days ahead; one live post to @behindthetech.ai (12 Dec);
  - Meta app settings and permissions trimmed for App Review (13 Dec).
- **Public website:**
  - landing page: demos, how it works, Instagram, pricing from the plan master, FAQ, and a menu on narrow screens;
  - Terms, Privacy, Refund, Shipping, Data deletion and Contact (with a form);
  - announcement banner.
- **Admin panel (`/admin`, owner only, with two-factor sign-in):**
  - Overview;
  - Users: search, filters, sort by reels or spent, Instagram link, give or remove credits, manual sale, block;
  - Plans, with offer prices; Payments, with the Cashfree test/live switch and CSV; Contact inbox;
  - Banner: Offer, Sale or Notice style, choice of icon, when it shows again, end date;
  - API usage: cost per reel, service, day and user;
  - Cloudflare (14 Dec): R2 storage against the free tier with warning and stop lines, estimated bill, past months, and Flux pictures per day.
- **Reel storage on Cloudflare R2 (14 Dec):**
  - Cloudinary is removed; videos, voice and pictures go to the private R2 bucket `social-media` (folder `user-videos`), played through links that expire after 15 minutes;
  - all 365 earlier files (196 MB, 12 reels) were copied from Cloudinary and play from R2;
  - the four `R2_*` values in `.env` decide storage (all set = R2, all empty = local disk; the old `PRIVATE_MEDIA_DRIVER` switch is gone);
  - **usage guard:** Cloudflare can't hard-stop R2 spending, so the app counts storage, uploads and reads in MongoDB and stops new uploads at 9.5 GB, 900K uploads or 9M reads a month, inside the free tier (10 GB, 1M, 10M), so the bill stays $0;
  - R2 shares the Cloudflare account Flux uses (the card is on it); Workers AI stays on the free plan, where pictures fail rather than being billed. Don't upgrade that account to Workers Paid without deciding this again.
- **Flux pictures are switched off for now (14 Dec):** the `CLOUDFLARE_*` keys are commented out in `.env`; reels need uploaded pictures until they are turned back on.
- **Temporary public site (made for Razorpay):**
  - branch `vercel-temp` builds the website without sign-in ("Opening soon");
  - live at https://social-studio-olive.vercel.app, used for the Razorpay category change and Meta's policy links;
  - its policy pages still name Razorpay: update them to Cashfree (Cashfree may check them).

### What is left

**Code (can be done any time):**
1. **OpenAI provider** behind a `.env` switch, so launch day really is config only, plus a side-by-side quality check against Groq.
2. **Merge `cashfree` → `admin`** once you're happy with it, then **`admin` → `main`** (pull request); `main` is far behind.
3. **Cashfree before going live:** set `PUBLIC_APP_URL` (https) so orders carry the webhook and return URLs, or add the webhook in the Cashfree dashboard; then one real small payment. The webhook has only been tested with simulated signatures so far.
4. **Phone-size check** of the studio and landing page.
5. **Server setup** once the Oracle server exists:
   - Docker (a `Dockerfile` exists) and Caddy for HTTPS;
   - daily MongoDB backups;
   - deploy on push (no CI file yet).
6. **Safety:**
   - topic and script moderation;
   - error tracking (Sentry) and an uptime check;
   - an alert when the daily API cost passes a limit.
7. Small clean-ups:
   - remove the ₹50 "new year" test offer on Creator;
   - update the `vercel-temp` policy pages from Razorpay to Cashfree;
   - enter real API prices in Admin → API usage → Prices;
   - set a $1 budget alert on the Cloudflare account (Billing → Budget alerts) for an email if R2 ever costs money;
   - delete the old files in Cloudinary once the reels are checked in the studio (all copied to R2);
   - drop the old local database `socialstudio_development` once `dycstudio_development` has been used for a while (kept as a backup after the rename);
   - optional: rename the GitHub repo and folder from SocialStudio;
   - brand colours: the ink-and-coral look (logo preview of 14 Dec) is not applied yet; the site is still black and white.

**Decisions:**
- trial watermark on reels made with free credits;
- GST invoice, or a plain receipt for now;
- per-user daily reel cap.

**Accounts and paperwork (owner):**
1. **Domain:** **dycstudio.in** bought on 14 Dec, for the new name DYC Studio ("Design Your Content"; SocialStudio was taken). Clerk production, Meta and Cashfree's webhook will use it. The app is renamed (code, logo, favicon, internal names, local database `dycstudio_development`: commits `9205598`, `3b4acf8`). Still to rename outside the app: the Clerk application, the Cashfree business name and website, the Meta app and portfolio, the Instagram profile. Also grab `@dycstudio` handles, set up a support email on dycstudio.in, and do the IP India trademark search and file in class 42 (and 9).
2. **Oracle:** Pay As You Go upgrade (support request 17000304). Then create the free Arm server, and stop the old paid E3 instance.
3. **Payment gateway:**
   - Razorpay: rejected on 13 Dec (ticket #22354257) for an unregistered individual selling reel software; dropped;
   - **Cashfree:** onboarding done on 13 Dec under Digital Goods → Software Applications (Excluding Games); test and live keys are in `.env`;
   - Cashfree's production side still said "Product is not activated" on 13 Dec: wait for activation (or ask their support), then switch to Live in Admin → Payments.
4. **Clerk production instance:** needs the domain.
5. **Paid services:** paid Groq or an OpenAI key; for more pictures, Cloudflare Workers Paid (the free quota is about 8 images a day). Flux is off for now (14 Dec), and the R2 card is on that same account, so decide before upgrading.
6. **Meta:**
   - business verification (Udyam, GST or shop registration);
   - after the deploy: production redirect and callback URLs, reviewer account, screencast, App Review, then publish.

   Steps are in [META_APP_REVIEW.md](META_APP_REVIEW.md).
7. **Vercel:** switch the production branch back from `vercel-temp` when the full app is deployed.

**Meanwhile (14 Dec):** the app goes live quietly on Vercel (site) + Render free (API) + MongoDB Atlas M0, without reel rendering, so Clerk production, the Cashfree webhook and Meta review can proceed before Oracle. Steps: [DEPLOY.md](DEPLOY.md).

**The order everything depends on:** domain → Oracle server → deploy → Clerk production → Cashfree live (activation + webhook) → Meta App Review → soft launch. Start business verification and the Cashfree activation follow-up now; both involve waiting.

**After launch:** System / Light / Dark themes, see [THEME_PLAN.md](THEME_PLAN.md).

## Where we started (5 Dec)

The reel engine works and makes good reels on your own PC. To sell it as a product, it needs 7 more phases: full automation, accounts and credits, payments, a public website, a server, safety, and a launch check.

**What already works (branch `engine/v2`):**

- Script by Groq, or pasted from ChatGPT.
- Hindi voice by Sarvam, word timing by Whisper, pronunciation fixes.
- Visual Story: story image, dark tech scenes, real company logos.
- Stills preview and final MP4 render with Remotion.
- Clerk login, MongoDB, private reel storage (Cloudinary then, Cloudflare R2 since 14 Dec) and per-user work limits are already started.

**What "production ready" means here:**

1. A new user can sign up, pay, and make a reel with **no copy-paste** and no help from you.
2. Every reel's cost is covered by what the user pays.
3. It runs on a server 24×7, not on your laptop.
4. If something breaks, you find out before the user complains.

**Rule for the whole plan:** do one phase at a time, test it, then move on. Keep manual ChatGPT mode as a hidden "pro" option for yourself.

## Build order (decided 10 Dec 2026)

This order replaces the phase order below; the phases stay as the full checklist.

**Final day only:** switch Groq → OpenAI by changing `.env` (no code), then deploy and set up auto-deploy. Everything else is built and tested locally first. Do early anyway: payment gateway activation (now Cashfree), buy the domain, a short OpenAI quality test, try creating the Oracle server.

### Part A — Reel quality, themes and genres ✅ (done 11–12 Dec)

*Done: motion-comic story scenes (character sheets and poses, cuts on spoken words, camera moves, weather and sparkle effects), bigger 3-word captions, 4 looks, 5 genres, data scenes, and director repairs. Moved to later: calculator, zoom-in, top-N list, map and old-photo scenes.*

**A1. Reel quality** (target: the Manali reference reel)
- Story image fills the screen with a light fade; headings get their own space.
- 2–3 poses of the same story scene (pose 1 generated, poses 2–3 edited from it so characters stay the same), switched on the spoken word.
- Movement on the image: zoom/pan, light effects, cards that pop in on the spoken word (like "Paying ₹180").
- The story's numbers and characters carry into the explanation.
- Bigger captions with the key word highlighted; a strong hook in the first 2 seconds.

**A2. Theme builder.** One set of theme settings (colours, font, line style, scene look, image style) used by every scene.

| Theme | Scenes | Story image style |
|---|---|---|
| Dark | Current glowing tech look | Cinematic illustration, night |
| Light | Clean white cards, soft shadows | Flat, bright illustration |
| Cartoon | Bold outlines, bright colours, bouncy motion | 2D comic (Manali style) |
| Whiteboard | White board, self-drawing marker lines, hand-written font | Pencil/marker sketch |

**A3. Genres.** Each has its own script style, hooks and scene choices. Any genre works in any theme.

| Genre | New scenes | Built (10 Dec) | Still to build |
|---|---|---|---|
| Tech | Ready | — | — |
| Finance | Growth chart, money comparison, calculator | chart, compare, jar/bank/wallet boxes | calculator |
| Science | Labelled diagram, step-by-step process, zoom-in | diagram, beaker box (process uses flow) | zoom-in |
| Facts | Big number, A-vs-B comparison, top-N list | stat, compare | top-N list |
| History | Timeline, map with a moving marker, old-photo frame | timeline | map, old-photo frame |

The new scenes are shared: any genre can use chart, compare, stat, timeline and diagram. Icons are any Lucide icon by name.

**Done when:** 5 genres × 4 themes each give a good reel (sample grid reviewed).

### Part B — User flow ✅ (done 12 Dec)

*Everything below is built. Still open: trial watermark; saved pronunciations for normal users (today they respell the word in the scene).*

- **Overview page** after login: clickable Library, Drafts and Credits boxes, recently rendered reels, one "Create reel" button.
- **Preferences** per user (genre, look, channel name), selected for every new reel; Create reel shows them on top with Change (this reel) and Save as my default.
- **Create reel**, step by step: Topic + Script → Voice → Visuals → Render. Script and scenes are read and edited in Hinglish; each scene can be played, edited and voiced again.
- Render runs in a **job queue stored in MongoDB** (no Redis) with a separate worker; status Queued → Rendering → Done.
- Advanced tools (paste script, JSON plan, pronunciations, logos, manual prompts) only for the admin account.
- **Credits:** 1 credit per reel, taken at start; extra regenerations and re-renders use part of a credit; a failure caused by us puts the credit back (not a money refund).

### Part C — Plans, payments and credits ✅ in test mode (done 12 Dec; Cashfree since 13 Dec)

*First built on Razorpay test mode (12 Dec). Razorpay rejected the account on 13 Dec, so the gateway was switched to Cashfree (branch `cashfree`): a sandbox payment passed end to end, and Admin → Payments has a test/live switch. The admin page for plans is done (Admin → Plans, with offer prices). Live payments wait for Cashfree's production activation and a public webhook URL.*

- **Plan master** (MongoDB `plans`, done 12 Dec): name, price, MRP, credits, features, popular tag, active, sort order. One-time credit packs that never expire; plans differ only in credits. Landing pricing reads it; edited in Admin → Plans (with offer price, label and end date).
- **Purchase:** pick plan → server creates a `subscriptions` row (status created) and a Cashfree order → Cashfree checkout pop-up → our server reads the order's payments from Cashfree and checks the amount (and the signed **webhook** does the same if the tab was closed), marks the order paid and adds credits once (repeats ignored). The browser never sets the price or the credits.
- **Credits (done 12 Dec):** balance in `users.credits`; every change is one `credit_ledger` line (unique key, balance after) written in the same MongoDB transaction; `completePurchase` adds a pack's credits and marks the subscription paid in one transaction. History on the Credits page (Credit history tab).
- **No refunds:** shown clearly before payment and on the required "Refund and Cancellation Policy" page.

### Part D — Instagram publishing ✅ (built 12 Dec, App Review prep 13 Dec)

- An English caption and hashtags are written with every script, and the user can edit them.
- Connect with Meta's Unified login ("Continue with Instagram"). Publishing is free.
- Publish a finished reel now, or schedule it up to 10 days ahead. The Instagram page shows the queue and published posts.
- Live test: one reel posted to @behindthetech.ai on 12 Dec.
- **Left:** public use needs Meta **Advanced Access** through App Review. Until then only people with a role on the app can connect. Checklist: [META_APP_REVIEW.md](META_APP_REVIEW.md).

### Part E — Admin panel ✅ (built 12–13 Dec)

Lives in `admin/` and is served at `/admin`. Only the owner's account gets in, and only when signed in with two-factor; everyone else gets a 404. Every action is recorded in the `admin_audit` collection.

| Section | What it does |
|---|---|
| Overview | Money (today, this month, all time, paying users), users (new, blocked) and reels (created, finished, failed or refunded) |
| Users | Search; filter All, Paying or Blocked; sort by reels or spent; Instagram link. The user's page: give or remove credits, record a manual sale, block |
| Plans | Edit packs; offer price with label, on/off switch and end date |
| Payments | Cashfree test/live switch; Cashfree and manual sales, filters, totals (test payments left out), CSV export |
| Contact us | Inbox, reply by email, mark answered |
| Banner | One announcement on the landing pages and/or studio: Offer, Sale or Notice style, icon, button, when it shows again, end date |
| API usage | Every paid AI call; cost per day, service, reel and user; margin per pack (needs real prices entered) |

## Roadmap

| Phase | What | Time | Status (13 Dec) |
|---|---|---|---|
| 1 | Full automation with OpenAI | Week 1 | 🟡 Studio flow done on Groq; OpenAI provider left |
| 2 | Accounts, credits and limits | Week 2 | 🟡 Watermark and daily caps left |
| 3 | Payments (Cashfree; Razorpay rejected) | Weeks 2–3 | 🟡 Sandbox-tested; waiting for Cashfree activation |
| 4 | Website and UI | Weeks 3–4 | ✅ Phone check left |
| 5 | Server, storage and deploy | Week 5 | ⬜ Waiting for server and domain |
| 6 | Safety, legal pages and monitoring | Week 6 | 🟡 Legal pages done |
| 7 | Launch | Weeks 7–8 | ⬜ |

Each phase builds on the one before. Only the payment gateway paperwork should start in week 1, alongside Phase 1.

---

## Phase 1 — Full automation with OpenAI (about 1 week)

**Goal:** one click from topic to finished reel, with quality close to your manual ChatGPT reels.

> **Status 13 Dec:**
> - *Done differently:* a guided step-by-step flow (script → voice → visuals → render) instead of one button, so users can check each step. It runs on Groq; pictures come from Flux 2 Klein on Cloudflare.
> - *Done:* the cost of every AI call is logged and shown in Admin → API usage.
> - *Done:* QA passed on all 5 genres.
> - *Left:* the OpenAI provider (steps 1–2), and the 20-topic quality test with the final model.

1. **Create an OpenAI account for the business.** Add a card, set a monthly spend limit (start with $20), and create one API key. Put it in `.env` as `OPENAI_API_KEY`. Never share it or commit it.
2. **Add OpenAI as a provider** in three places:
    - Script → `gpt-5-mini`.
    - Visual plan (director) → `gpt-5-mini` first; if it fails the checks twice, retry once with `gpt-5`.
    - Story image → `gpt-image-1-mini`, portrait size, medium quality.
3. **Keep Sarvam for voice** and **Groq Whisper for timing.** They are cheaper and better for Hindi.
4. **Add a "Make reel" one-click button.** It runs script → voice → plan → image → stills → render in a row and shows progress. The user only reviews and downloads.
5. **Log the cost of every reel.** Save tokens used, images made and voice characters per reel in MongoDB. You need this to price plans correctly.
6. **Test with 20 real topics** (payments, delivery, rides, social apps, banking). Compare with your manual reels. Fix the guide or prompts until 8 out of 10 reels are good without edits.

**Done when:** 20 test reels are made with one click, and the average cost per reel is under ₹20.

## Phase 2 — Accounts, credits and limits (about 1 week)

**Goal:** every user has a credit balance, and nobody can spend more than they paid for.

> **Status 13 Dec:**
> - *Done:* Clerk login; credits; partial charges (0.25); automatic refunds on our failures; 2 free credits; the admin page (Part E).
> - *Limits built so far:* one paid step at a time per reel, and at most `STUDIO_MAX_ACTIVE_OPERATIONS` (6) paid steps across all users.
> - *Left:* per-user daily cap, the watermark on trial reels, and a check for one account per person.

1. **Finish Clerk login.** Sign up with Google or email. Each user gets their own reels; nobody can see another user's files.
2. **Add a credits balance** to each user in MongoDB. 1 credit = 1 reel.
3. **Charge credits at the right moments:**
    - Starting a reel uses 1 credit (covers script, voice, plan, 1 image, 1 render).
    - Extra actions use part of a credit: new image 0.25, new plan 0.25, extra render 0.25.
    - If a reel fails because of our error, refund the credit automatically.
4. **Add limits so one user can't burn money:**
    - Max 2 reels running at the same time per user.
    - Max 10 reels a day per user (raise for paying plans).
    - Max 3 image regenerations per reel.
5. **Free trial:** 2 free credits on sign-up, watermark on the video, one account per Google login and phone number.
6. **Admin page for you:** see users, credits, cost per reel, and add or remove credits by hand.

**Done when:** a test user with 0 credits can't start a reel, and every action shows the right credit change.

## Phase 3 — Payments (Cashfree; first planned with Razorpay) (about 1 week)

**Goal:** users buy a monthly plan or extra credits, and credits are added automatically.

> **Status 13 Dec:**
> - *Changed:* plans are **one-time credit packs** that never expire, not monthly subscriptions. There's no renewal and no cancel button, so steps 1 and 4 below no longer apply. The page is called **Credits**, not Billing.
> - *Gateway changed:* Razorpay's KYC was rejected (first for the "Social networking" category, then on ticket #22354257 because it doesn't onboard an unregistered individual selling reel software). Payments now use **Cashfree** (branch `cashfree`). The Razorpay steps below are kept for history.
> - *Done in test mode (Cashfree):* order, checkout pop-up, payment check, signed webhook, mobile-number prompt, return from Cashfree's page, test/live switch in Admin → Payments, test payments kept out of revenue. A ₹50 sandbox payment passed on 13 Dec.
> - *Left:* Cashfree production activation → `PUBLIC_APP_URL` / webhook URL → switch to Live → one real small payment; merge `cashfree` into `admin`; decide on GST invoices.

**Before coding (paperwork — start early, approval can take 1–2 weeks):**

1. Decide the seller: you as an individual (sole proprietor) or a company. A business current account makes this easier.
2. Get a PAN and a bank account in that name. Get a GST number if you expect over ₹20 lakh a year, or if Razorpay asks for it.
3. Sign up on Razorpay, finish KYC, and get the account activated. Use **test mode** until launch.

**Steps:**

1. **Create plans in Razorpay** (Starter, Creator, Pro) as monthly subscriptions, and one product for extra credits.
2. **Checkout button** on the pricing page opens Razorpay checkout (UPI, cards, net banking).
3. **Webhook** (Razorpay tells your server when a payment succeeds). On success, add credits. On failure or cancel, do nothing. Always verify the webhook signature.
4. **Monthly renewal:** each renewal resets credits to the plan amount. Unused plan credits do not carry over; bought extra credits last 6 months.
5. **Invoices:** send a GST invoice by email after each payment (Razorpay can do this).
6. **Billing page** in the dashboard: current plan, credits left, next renewal date, cancel button, past invoices.
7. **Test everything in test mode:** success, failure, cancel, renewal, refund.

**Done when:** a test-mode payment adds credits within 10 seconds and cancelling stops the next renewal.

## Phase 4 — UI changes (about 1–2 weeks)

**Goal:** a stranger understands the product in 5 seconds, signs up, and makes a reel without help.

> **Status 13 Dec:**
> - *Done:* the landing page (hero with a demo reel, sample reels, how it works, Instagram section, pricing, FAQ, footer with legal links), a pricing page, sign-in and sign-up, and the simple studio (see Part B).
> - *Also done:* the credits balance in the sidebar, clear "out of credits" states, a contact form, the announcement banner, and a menu on narrow screens.
> - *Left:* a full phone-size check; a "first reel" welcome with example topics (optional); the friend test.

**1. Landing page (public, at your domain)**

- **Hero:** one line, a playing sample reel in a phone frame, a "Start free trial" button and a "Sign in" button.
- **Sample reels:** 3–4 of your best reels (WhatsApp offline, FASTag, SIP, UPI…).
- **How it works:** steps with icons — Enter topic → AI writes, voices and animates → Download and post.
- **Features:** Hindi voice, real company logos, story + tech animation, works on mute with captions.
- **Pricing:** the plans table with a "Start free" button.
- **FAQ:** who owns the video, can I edit the script, which languages, refund policy.
- **Footer:** contact email, Terms, Privacy, Refund policy links.

**2. Pricing:** plan cards side by side, "Most popular" tag on Creator, monthly price, reels per month, what's included. Extra credits pack below.

**3. Sign-up and first reel (onboarding):**

- After sign-up, go straight to "Make your first reel" with 3 example topics to click.
- Show credits left in the top bar at all times.

**4. Simpler dashboard for users:**

- **Home:** "New reel" button + list of past reels with thumbnail, status and download.
- **New reel:** one screen — topic, angle (optional), language, voice. One "Make reel" button. Progress bar with steps (Script, Voice, Visuals, Render).
- **Review screen:** watch the reel, edit a script line or a wrong word, "Re-render" (costs 0.25 credit), Download.
- **Hide advanced tools** (JSON plan, pronunciation list, manual ChatGPT prompts, logo uploads) behind an "Advanced" switch. Keep them on for you.
- **Billing page** and **Account page** (from Phase 3).

**5. Basics everywhere:** works on mobile, clear error messages ("Out of credits — buy more"), loading states, and a help/contact button.

**Done when:** a friend who has never seen the app signs up and makes a reel alone in under 10 minutes.

## Phase 5 — Server, storage and deploy (about 1 week)

**Goal:** the app runs 24×7 on a server at your own domain, with HTTPS.

> **Status 13 Dec:**
> - *Decided:* Oracle Always Free Arm, Mumbai (2 CPU / 12 GB). One server runs the website, API, MongoDB and renders.
> - *Changed:* the job queue is in **MongoDB, not Redis**, for both renders and scene planning. Ignore the Redis lines below.
> - *Waiting on:* the Pay As You Go upgrade (support request 17000304); Railway (`railway-master`) is parked as a fallback.
> - *Temporary:* the public pages are on Vercel (branch `vercel-temp`).
> - *Storage done (14 Dec):* reel files are on Cloudflare R2 with the app's usage guard; Cloudinary is removed. The server only needs the four `R2_*` values in its `.env`.
> - *Left:* everything in the steps below, once the server and domain exist.

| Part | Choice | Cost per month |
|---|---|---|
| Server (API + DB + queue) | Oracle Cloud Always Free ARM, Mumbai (2 CPU / 12 GB) | ₹0 |
| Render worker (when users grow) | Hetzner 4 CPU / 8 GB, or Oracle Pay-As-You-Go 4 CPU in Mumbai | ₹800–1,800 |
| Database | MongoDB on the server, or MongoDB Atlas free tier (M0) | ₹0 |
| Job queue | Redis (BullMQ) on the same server | ₹0 |
| Login | Clerk free tier | ₹0 |
| Video and image files | Cloudflare R2 (done 14 Dec; free tier, app guard stops at 9.5 GB) | ₹0 |
| Domain + HTTPS | Any registrar + Cloudflare / Let's Encrypt | about ₹80 |

**Design:** main server (API + website + database + Redis queue) and separate **render workers**. The API only adds a reel to the queue; a worker renders it and uploads the MP4. Scaling = adding workers. Keep the setup in Docker so it can move to any provider.

1. **Buy a domain** (a short .com or .in) and put it on Cloudflare (free DNS, free HTTPS).
2. **Create the server.** Oracle free ARM in Mumbai (Ubuntu 22.04+; Remotion supports Linux ARM64). If "out of host capacity", retry or upgrade to Pay As You Go (free resources stay free).
3. **Install Docker.** Use the existing `Dockerfile`; add the Linux libraries Remotion needs and run `npx remotion browser ensure`.
4. **Queue (done 12 Dec):** render jobs in MongoDB (no Redis), worker inside the API or `npm run worker` on separate machines, "Queued → Rendering → Done" in the dashboard.
5. **Run the parts:** API, dashboard + landing page (built files), Redis, worker. Put Caddy or Nginx in front for HTTPS.
6. **Move MongoDB** from your laptop. Copy only what you need (users, reels, pronunciations, logos).
7. **Put all keys in the server's `.env`** (OpenAI, Sarvam, Groq, Clerk, Cashfree, storage). Never put keys in Git.
8. **Keep Redis private:** never open it to the internet; use a password and turn on saving to disk.
9. **Auto-clean files:** delete temp render files after each reel, and delete user videos after 30 days (tell users on the site).
10. **Daily backup** of the database and of `media/logos` and `media/pronunciations.json`.
11. **Deploy script:** one command that pulls the latest `main` branch and restarts. Never edit code directly on the server.

**Done when:** you can make a reel from your phone on the live domain, and restarting the server loses nothing.

**Scaling later:** add a render worker when reels wait more than 10 minutes in the queue. For viral spikes, Remotion Lambda (AWS, pay per render) can take overflow jobs.

## Phase 6 — Safety, legal pages and monitoring (about 3–4 days)

**Goal:** protect your money, your users and yourself.

> **Status 13 Dec:**
> - *Done:* Terms, Privacy, Refund and Cancellation, Shipping and Delivery, Data deletion, and Contact Us (with a form), all live on the public site.
> - *Done:* API cost tracking (Admin → API usage).
> - *Left:* spend limits on every dashboard (owner), a daily cost alert, moderation, Sentry, the uptime check and sign-up rate limits.

**Money safety**

1. Set a **hard monthly spend limit** on OpenAI, Sarvam and Groq. Cloudflare R2 has no hard limit: the app's usage guard stops uploads inside the free tier, and a $1 budget alert sends an email.
2. Get an **email alert** when daily API cost crosses ₹500 (from the cost log in Phase 1).
3. **Block abuse:** rate limit sign-ups and API calls, and stop the free trial for throwaway emails.

**Content safety**

4. Run every topic and script through the **OpenAI moderation check** (free). Refuse hate, adult, violent or political-attack content.
5. **Logos rule:** real company logos are used only to explain how a product works (news/education use). Say in the Terms that users are responsible for how they post videos.

**Legal pages (required by the payment gateway too)**

6. **Terms of Service**, **Privacy Policy**, **Refund and Cancellation Policy**, **Contact Us** with a real email and address. Start from a template and adjust it; get a lawyer to check once you earn steadily.
7. Tell users which services process their data (OpenAI, Sarvam, Clerk, storage).
8. Check the **Remotion licence**: free for individuals and companies up to 3 people; bigger companies need a company licence.

**Monitoring**

9. **Error tracking:** Sentry free tier.
10. **Uptime check:** UptimeRobot free tier, every 5 minutes, email alert.
11. **Dashboard numbers:** queue wait time, queue length, render time, CPU/RAM/disk, failed reels, errors per API, API cost today, sign-ups and revenue.
12. **Logs:** every line has the reel ID, user ID, step and time taken.

| Alert | When |
|---|---|
| Add a render worker | Queue wait over 10 minutes |
| Server overloaded | CPU over 85% for 15 minutes, RAM over 90% |
| Disk filling | Over 80% full |
| Something broken | More than 5% failed reels in an hour |
| Money burn | API cost above the daily limit |

**Done when:** a test crash shows in Sentry, the uptime alert reaches your email, and all four legal pages are live.

## Phase 7 — Launch checklist

**Goal:** a soft launch to 20–50 people first, then open to everyone.

**Before launch**

- [ ] 20 one-click test reels look good (Phase 1)
- [ ] Credits and limits tested with a fake user (Phase 2)
- [ ] Cashfree live, one real small payment tested and refunded (Phase 3)
- [ ] Landing page, pricing and the legal pages are live at the real domain (Phases 4 and 6). They are live on the temporary Vercel site now
- [ ] Live domain with HTTPS, backups on, alerts on (Phases 5 and 6)
- [ ] Spend limits set on every API dashboard
- [ ] A support email that you actually check

**Soft launch (weeks 1–2)**

- [ ] Invite 20–50 people: your followers, creator friends, tech page owners
- [ ] Give them 5 free credits in return for feedback
- [ ] Watch the admin numbers every day: failed reels, cost per reel, time per reel
- [ ] Fix the top 3 complaints before the public launch

**Public launch**

- [ ] Post a "made with DYC Studio" reel on Behind The Tech with the link
- [ ] Add the link in your Instagram bio and YouTube description
- [ ] Offer a launch discount for the first month (for example 30% off Creator)

**After launch (every month)**

- [ ] Check money in vs API + server cost; keep API cost under 40% of revenue
- [ ] Adjust plan prices or credits if cost per reel changes
- [ ] Add one new scene type or improvement based on user requests

---

## Variety: so reels don't all look the same

Each user's topic, script, voice and image are already unique; the look is what repeats. Before the public launch:

1. **Brand kit per user:** channel name, logo, colours, font, CTA line, intro/outro.
2. **3–4 visual themes:** dark tech (current), clean light, notebook/whiteboard, documentary.
3. **Story image style choice:** illustrated, realistic, 3D, flat.
4. **Voice choice:** several Sarvam voices; more languages later.
5. **Hook variety:** story, shocking fact, question, myth vs fact.
6. **Niche packs** (guide + scene types + theme): launch with Tech, Finance, Business case studies; add others (tax & law, science, history) by demand.

## Costs and pricing

One automatic reel costs about ₹12–20; the server starts at ₹0 (Oracle free) and about ₹1,000–2,000 a month once a paid worker is added. Prices are approximate — check the OpenAI, Sarvam and Groq price pages before setting final plans.

**Cost per reel**

| Step | Service | Approx. cost |
|---|---|---|
| Script | OpenAI gpt-5-mini | ₹0.50 |
| Visual plan (8–10 calls) | OpenAI gpt-5-mini | ₹6–10 |
| Story image (1–2) | OpenAI gpt-image-1-mini | ₹1–4 |
| Voice | Sarvam | ₹2–4 |
| Word timing | Groq Whisper | ₹0.20 |
| Render | Your server | ₹0 extra |
| **Total** | | **₹12–20** |

**Plans** *(13 Dec: these are now one-time packs that never expire, not monthly plans. Prices are edited in Admin → Plans. There's no separate ₹49 extra credit, because users buy another pack.)*

| Plan | Price (incl. GST) | Reels | Your API cost | Margin after fees and GST |
|---|---|---|---|---|
| Free trial | ₹0 | 2, watermarked | ~₹40 | marketing cost |
| Starter | ₹599 | 15 | ~₹300 | ~₹200 |
| Creator | ₹1,199 | 40 | ~₹800 | ~₹200–250 |
| Pro | ₹2,499 | 100 | ~₹2,000 | ~₹100–200 |
| Extra credit | ₹49 per reel | 1 | ~₹20 | ~₹25 |

**Rules that keep it profitable**

- API cost per reel stays under 40% of what the user pays per reel.
- Regenerations (new image, new plan, re-render) use part of a credit.
- Re-check prices every month from the cost log; raise Pro or cut its reels if margins drop.

**Capacity:** one 4-CPU render worker ≈ 12–15 reels an hour ≈ 100–200 paying users. At 1,000 users, about 7–8 workers at peak.

**Time plan:** about 6–8 weeks of work in total. Start the payment gateway paperwork in week 1 because approval takes time.
