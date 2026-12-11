# SocialStudio — Production Plan

*Written 5 Dec 2026. Progress is tracked in [PROJECT_STATUS.md](PROJECT_STATUS.md).*

## Where we start

The reel engine works and makes good reels on your own PC. To sell it as a product, it needs 7 more phases: full automation, accounts and credits, payments, a public website, a server, safety, and a launch check.

**What already works (branch `engine/v2`):**

- Script by Groq, or pasted from ChatGPT.
- Hindi voice by Sarvam, word timing by Whisper, pronunciation fixes.
- Visual Story: story image, dark tech scenes, real company logos.
- Stills preview and final MP4 render with Remotion.
- Clerk login, MongoDB, Cloudinary storage and per-user work limits are already started.

**What "production ready" means here:**

1. A new user can sign up, pay, and make a reel with **no copy-paste** and no help from you.
2. Every reel's cost is covered by what the user pays.
3. It runs on a server 24×7, not on your laptop.
4. If something breaks, you find out before the user complains.

**Rule for the whole plan:** do one phase at a time, test it, then move on. Keep manual ChatGPT mode as a hidden "pro" option for yourself.

## Build order (decided 10 Dec 2026)

This order replaces the phase order below; the phases stay as the full checklist.

**Final day only:** switch Groq → OpenAI by changing `.env` (no code), then deploy and set up auto-deploy. Everything else is built and tested locally first. Do early anyway: Razorpay KYC, buy the domain, a short OpenAI quality test, try creating the Oracle server.

### Part A — Reel quality, themes and genres (2–3 weeks)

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

### Part B — User flow (about 2 weeks)

- **Overview page** after login: clickable Library, Drafts and Credits boxes, recently rendered reels, one "Create reel" button.
- **Preferences** per user (genre, look, channel name), selected for every new reel; Create reel shows them on top with Change (this reel) and Save as my default.
- **Create reel**, step by step: Topic + Script → Voice → Visuals → Render. Script and scenes are read and edited in Hinglish; each scene can be played, edited and voiced again.
- Render runs in a **job queue stored in MongoDB** (no Redis) with a separate worker; status Queued → Rendering → Done.
- Advanced tools (paste script, JSON plan, pronunciations, logos, manual prompts) only for the admin account.
- **Credits:** 1 credit per reel, taken at start; extra regenerations and re-renders use part of a credit; a failure caused by us puts the credit back (not a money refund).

### Part C — Plans, payments and credits (about 1 week)

- **Plan master** (MongoDB `plans`, done 12 Dec): name, price, MRP, credits, features, popular tag, active, sort order. One-time credit packs that never expire; plans differ only in credits. Landing pricing reads it; a small admin page to edit it is still to do.
- **Purchase:** pick plan → server creates a `subscriptions` row (status created) and a Razorpay order → Razorpay checkout → our server checks the checkout signature and confirms the payment with Razorpay (and the **webhook** does the same if the tab was closed), marks the order paid and adds credits once (repeats ignored). The browser never sets the price or the credits.
- **Credits (done 12 Dec):** balance in `users.credits`; every change is one `credit_ledger` line (unique key, balance after) written in the same MongoDB transaction; `completePurchase` adds a pack's credits and marks the subscription paid in one transaction. History on the Preferences page.
- **No refunds:** shown clearly before payment and on the required "Refund and Cancellation Policy" page.

## Roadmap

| Phase | What | Time |
|---|---|---|
| 1 | Full automation with OpenAI | Week 1 |
| 2 | Accounts, credits and limits | Week 2 |
| 3 | Payments with Razorpay | Weeks 2–3 |
| 4 | Website and UI | Weeks 3–4 |
| 5 | Server, storage and deploy | Week 5 |
| 6 | Safety, legal pages and monitoring | Week 6 |
| 7 | Launch | Weeks 7–8 |

Each phase builds on the one before. Only the Razorpay paperwork should start in week 1, alongside Phase 1.

---

## Phase 1 — Full automation with OpenAI (about 1 week)

**Goal:** one click from topic to finished reel, with quality close to your manual ChatGPT reels.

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

## Phase 3 — Payments with Razorpay (about 1 week)

**Goal:** users buy a monthly plan or extra credits, and credits are added automatically.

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

| Part | Choice | Cost per month |
|---|---|---|
| Server (API + DB + queue) | Oracle Cloud Always Free ARM, Mumbai (2 CPU / 12 GB) | ₹0 |
| Render worker (when users grow) | Hetzner 4 CPU / 8 GB, or Oracle Pay-As-You-Go 4 CPU in Mumbai | ₹800–1,800 |
| Database | MongoDB on the server, or MongoDB Atlas free tier (M0) | ₹0 |
| Job queue | Redis (BullMQ) on the same server | ₹0 |
| Login | Clerk free tier | ₹0 |
| Video and image files | Cloudflare R2 (or Cloudinary free tier at first) | ₹0–200 |
| Domain + HTTPS | Any registrar + Cloudflare / Let's Encrypt | about ₹80 |

**Design:** main server (API + website + database + Redis queue) and separate **render workers**. The API only adds a reel to the queue; a worker renders it and uploads the MP4. Scaling = adding workers. Keep the setup in Docker so it can move to any provider.

1. **Buy a domain** (a short .com or .in) and put it on Cloudflare (free DNS, free HTTPS).
2. **Create the server.** Oracle free ARM in Mumbai (Ubuntu 22.04+; Remotion supports Linux ARM64). If "out of host capacity", retry or upgrade to Pay As You Go (free resources stay free).
3. **Install Docker.** Use the existing `Dockerfile`; add the Linux libraries Remotion needs and run `npx remotion browser ensure`.
4. **Queue (done 12 Dec):** render jobs in MongoDB (no Redis), worker inside the API or `npm run worker` on separate machines, "Queued → Rendering → Done" in the dashboard.
5. **Run the parts:** API, dashboard + landing page (built files), Redis, worker. Put Caddy or Nginx in front for HTTPS.
6. **Move MongoDB** from your laptop. Copy only what you need (users, reels, pronunciations, logos).
7. **Put all keys in the server's `.env`** (OpenAI, Sarvam, Groq, Clerk, Razorpay, storage). Never put keys in Git.
8. **Keep Redis private:** never open it to the internet; use a password and turn on saving to disk.
9. **Auto-clean files:** delete temp render files after each reel, and delete user videos after 30 days (tell users on the site).
10. **Daily backup** of the database and of `media/logos` and `media/pronunciations.json`.
11. **Deploy script:** one command that pulls the latest `main` branch and restarts. Never edit code directly on the server.

**Done when:** you can make a reel from your phone on the live domain, and restarting the server loses nothing.

**Scaling later:** add a render worker when reels wait more than 10 minutes in the queue. For viral spikes, Remotion Lambda (AWS, pay per render) can take overflow jobs.

## Phase 6 — Safety, legal pages and monitoring (about 3–4 days)

**Goal:** protect your money, your users and yourself.

**Money safety**

1. Set a **hard monthly spend limit** on OpenAI, Sarvam, Groq and Cloudflare dashboards.
2. Get an **email alert** when daily API cost crosses ₹500 (from the cost log in Phase 1).
3. **Block abuse:** rate limit sign-ups and API calls, and stop the free trial for throwaway emails.

**Content safety**

4. Run every topic and script through the **OpenAI moderation check** (free). Refuse hate, adult, violent or political-attack content.
5. **Logos rule:** real company logos are used only to explain how a product works (news/education use). Say in the Terms that users are responsible for how they post videos.

**Legal pages (required by Razorpay too)**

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
- [ ] Razorpay live, one real ₹1 payment tested and refunded (Phase 3)
- [ ] Landing page, pricing and the 4 legal pages are live (Phases 4 and 6)
- [ ] Live domain with HTTPS, backups on, alerts on (Phases 5 and 6)
- [ ] Spend limits set on every API dashboard
- [ ] A support email that you actually check

**Soft launch (weeks 1–2)**

- [ ] Invite 20–50 people: your followers, creator friends, tech page owners
- [ ] Give them 5 free credits in return for feedback
- [ ] Watch the admin numbers every day: failed reels, cost per reel, time per reel
- [ ] Fix the top 3 complaints before the public launch

**Public launch**

- [ ] Post a "made with SocialStudio" reel on Behind The Tech with the link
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

**Plans**

| Plan | Price / month (incl. GST) | Reels | Your API cost | Margin after fees and GST |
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

**Time plan:** about 6–8 weeks of work in total. Start the Razorpay paperwork in week 1 because approval takes time.
