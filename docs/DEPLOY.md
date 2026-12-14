# DYC Studio — Going live (Vercel + Render + Atlas, until Oracle)

*Updated 14 Dec 2026 · branch `cashfree` · agent prompt: [DEPLOY_AGENT_PROMPT.md](DEPLOY_AGENT_PROMPT.md)*

Go live quietly (no announcement) on free services, so Clerk production, the Cashfree webhook and Meta review can proceed before the Oracle server is ready.

---

## 0. The picture

```
visitor ──► https://dycstudio.in  (Vercel: website + studio, from dashboard/)
              │
              ├─ /api/*  /admin  /health ──► https://dycstudio-api.onrender.com  (Render free: the API)
              │                                    ├─ MongoDB Atlas M0  (database dycstudio_production)
              │                                    ├─ Cloudflare R2     (bucket social-media, folder user-videos)
              │                                    └─ Cashfree live, Instagram, Groq/Sarvam
              └─ every other path ──► the built site (dashboard/dist)
```

| Piece | Service | Plan | Set up by |
|---|---|---|---|
| Website + studio | Vercel (existing project, now from branch `cashfree`, folder `dashboard`) | Hobby (free) | `dashboard/vercel.json` |
| API | Render web service `dycstudio-api`, Singapore | Free | `render.yaml` |
| Database | MongoDB Atlas, cluster `dycstudio`, AWS Singapore | M0 (free) | by hand (step 2) |
| Files | Cloudflare R2 (already working) | Free tier | nothing to do |
| Keep-awake | cron-job.org, every 10 minutes | Free | by hand (step 7) |

**Known limits, accepted:**
- **No reel rendering on Render** (`RENDER_WORKER=off`): it needs ~2 GB and a full CPU; the free instance has 512 MB. Scripts, voice, plans, payments, admin and Instagram publishing work. Render jobs wait in the queue.
- Render free sleeps after 15 minutes without traffic; the ping in step 7 keeps it awake.
- Vercel Hobby is non-commercial; move to Vercel Pro or Oracle when sales start in earnest.
- Clerk still uses **development keys** for now (`CLERK_TEST_KEYS_IN_PRODUCTION=yes`); the sign-in box shows a small "Development mode" badge.

**Secrets rule:** keys, passwords and connection strings are never written in chat, in a commit, or in this file. They live only in `.env` (local, git-ignored), Render's Environment tab, and your password manager.

---

## Step 1 — Instagram token key (2 min)

The live server encrypts saved Instagram logins with its own 32-byte key.

1. In a terminal in the project folder:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
2. Save the output in your password manager as **DYC Studio – INSTAGRAM_TOKEN_KEY**.
3. Never change it later: saved Instagram logins would stop opening.

**Done when:** the key is saved in the password manager.

---

## Step 2 — MongoDB Atlas (10 min)

1. Go to **https://cloud.mongodb.com** and sign up / sign in (Google sign-in is fine).
2. **Create** a cluster:
   - Plan: **M0 Free**
   - Provider: **AWS**
   - Region: **Singapore (ap-southeast-1)** — if not offered, **Mumbai (ap-south-1)**
   - Name: `dycstudio`
   - Untick "Preload sample dataset" → **Create Deployment**
3. Atlas asks for a database user (or: **Security → Database Access → Add New Database User**):
   - Method: **Password**
   - Username: `dycstudio_app`
   - Password: **Autogenerate Secure Password** → copy it into the password manager as **DYC Studio – Atlas password**
   - Built-in role: **Read and write to any database** → **Add User**
4. **Security → Network Access → Add IP Address → Allow Access from Anywhere** (`0.0.0.0/0`) → Confirm. Render's free servers have no fixed address; the strong password protects the database.
5. **Database → Connect → Drivers** (Node.js). Copy the address. It looks like:
   `mongodb+srv://dycstudio_app:<db_password>@dycstudio.abc123.mongodb.net/?retryWrites=true&w=majority&appName=dycstudio`
6. Build the final address:
   - replace `<db_password>` with the password from 3,
   - add the database name **`dycstudio_production`** right after `.mongodb.net/`:
   `mongodb+srv://dycstudio_app:PASSWORD@dycstudio.abc123.mongodb.net/dycstudio_production?retryWrites=true&w=majority&appName=dycstudio`
7. Save it in the password manager as **DYC Studio – MONGODB_URI (Atlas)**.

**Done when:** the cluster shows "Active" and the full address (with `/dycstudio_production`) is saved.

---

## Step 3 — Copy the data to Atlas (5 min)

Copies all 18 collections (users, credits, payments, plans, reels, Instagram…) with their indexes, and re-encrypts the Instagram login for the live key. It refuses if the Atlas database already has data.

1. Make sure the local MongoDB runs (`npm run all`, or the API's MongoDB from `run-all.mjs`).
2. Add two **temporary** lines at the end of `.env`:
   ```
   TARGET_MONGODB_URI=<Atlas address from step 2.6>
   TARGET_INSTAGRAM_TOKEN_KEY=<key from step 1>
   ```
3. Dry run (prints counts only):
   ```powershell
   npx tsx scripts/deploy/copy-db-to-cloud.ts
   ```
   Expect about `18 collections, 433 documents would be copied`.
4. Copy:
   ```powershell
   npx tsx scripts/deploy/copy-db-to-cloud.ts --apply
   ```
   Expect `… documents copied` and `(logins re-encrypted for production)` on `instagram_accounts`.
5. **Delete the two `TARGET_` lines from `.env`.**

**Done when:** Atlas → Browse Collections shows database `dycstudio_production` with `users`, `plans`, `subscriptions`… and `.env` no longer has `TARGET_` lines.

From now on local (`dycstudio_development`) and live (`dycstudio_production`) data are separate.

---

## Step 4 — Render: the API (15 min, mostly waiting)

1. Go to **https://dashboard.render.com** → sign in **with GitHub** (account `Ankit-Dhingra`). Allow Render to see the repository `SocialStudio`.
2. **New → Blueprint** → repository **`Ankit-Dhingra/SocialStudio`** → branch **`cashfree`** → Blueprint name `dycstudio`. Render reads `render.yaml` and shows one service: **`dycstudio-api`** (web, free, Singapore).
3. Render lists every setting marked *sync: false*. Fill them:

   | Setting | Value |
   |---|---|
   | `MONGODB_URI` | **Atlas address** from step 2.6 (not the local one) |
   | `INSTAGRAM_TOKEN_KEY` | **key from step 1** |
   | `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | from `.env` |
   | `OWNER_EMAIL`, `OWNER_CLERK_USER_ID` | from `.env` |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | from `.env` |
   | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_CONFIG_ID` | from `.env` |
   | `CASHFREE_LIVE_APP_ID`, `CASHFREE_LIVE_SECRET_KEY` | from `.env` |
   | `CASHFREE_TEST_APP_ID`, `CASHFREE_TEST_SECRET_KEY` | from `.env` (lets admin switch back to test) |
   | `GROQ_API_KEY`, `GROQ_API_KEYS`, `GROQ_MODEL` | from `.env` |
   | `TTS_PROVIDER`, `SARVAM_API_KEY`, `SARVAM_SPEAKER`, `SARVAM_MODEL`, `EDGE_TTS_VOICE` | from `.env` (leave empty any that `.env` doesn't have) |
   | `REEL_DIRECTOR_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL` | from `.env` if present, else empty |
   | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL` | from `.env` if present, else empty |

   Already set by `render.yaml` (don't change): `NODE_VERSION=22`, `NODE_ENV=production`, `FRONTEND_URL=https://dycstudio.in`, `PUBLIC_APP_URL=https://dycstudio.in`, `TRUST_PROXY=2`, `RENDER_WORKER=off`, `CASHFREE_MODE=live`, `CLERK_TEST_KEYS_IN_PRODUCTION=yes`, `R2_BUCKET=social-media`, `R2_PREFIX=user-videos`, `INSTAGRAM_REDIRECT_URI=https://dycstudio.in/api/instagram/callback`.
4. **Apply / Deploy Blueprint.** The first build takes 5–10 minutes (Logs tab).
5. Open the service → copy its address (top of the page). Expected: **`https://dycstudio-api.onrender.com`**.
6. Open **`https://dycstudio-api.onrender.com/health`** → expect `{"status":"ok","service":"DYC Studio API",…}`.
7. **If the address is different** (name taken, e.g. `dycstudio-api-x1y2.onrender.com`): replace `dycstudio-api.onrender.com` with it in all four lines of `dashboard/vercel.json`, commit (`Deploy: point Vercel at the Render address`) and push to `cashfree`.

**If Blueprint asks for a card or fails:** **New → Web Service** with the same settings by hand — repo `Ankit-Dhingra/SocialStudio`, branch `cashfree`, runtime **Node**, region **Singapore**, plan **Free**, name `dycstudio-api`, build command `npm ci --include=dev && npm --prefix admin/web ci --include=dev && npm run build:admin`, start command `npm start`, health check path `/health`, and all the settings from the table and the "already set" list above.

**If the deploy log ends in an error:** the error names the missing or wrong setting (for example `Set FRONTEND_URL, CLERK_PUBLISHABLE_KEY…` or `Hosted MongoDB requires TLS`). Fix it in **Environment** → **Save, rebuild and deploy**.

**Done when:** `/health` on the Render address answers `"service":"DYC Studio API"`.

---

## Step 5 — Vercel: the website (10 min)

Use the **existing** project (the one serving `social-studio-olive.vercel.app`).

1. **https://vercel.com** → the project → **Settings → Git → Production Branch** → `cashfree` → Save.
2. **Settings → Build and Deployment → Root Directory** → `dashboard` → Save. Leave Framework / Build / Output on default; `dashboard/vercel.json` sets them (Vite, `npm run build`, `dist`).
3. **Settings → Environment Variables:** delete `VITE_SITE_ONLY` if it exists (that was the temporary "opening soon" site).
4. **Settings → Domains → Add** `dycstudio.in` → choose **"Redirect www.dycstudio.in to dycstudio.in"** (Vercel adds both). Note the DNS records Vercel shows.
5. **Deployments** → the newest `cashfree` deployment → **⋯ → Promote to Production** (or **Redeploy**). Wait for "Ready".

**Done when:** the production deployment is from branch `cashfree`, and `https://<project>.vercel.app/health` returns the Render answer (proof the forwarding works).

---

## Step 6 — DNS at the domain registrar (5 min + up to 1 hour)

At the company where `dycstudio.in` was bought → DNS / Manage DNS:

1. Add **exactly** the records Vercel showed in step 5.4. Usually:

   | Type | Name / Host | Value | TTL |
   |---|---|---|---|
   | A | `@` | `76.76.21.21` | default |
   | CNAME | `www` | `cname.vercel-dns.com` | default |

2. Delete older `A` / `CNAME` records on `@` or `www` that point elsewhere (registrar parking pages). Leave `MX` / `TXT` records alone.
3. Back in Vercel → Domains, wait until both show **Valid Configuration** (Vercel issues the https certificate by itself).

**Done when:** `https://dycstudio.in` opens the DYC Studio site with a padlock, and `https://www.dycstudio.in` redirects to it.

---

## Step 7 — Keep Render awake (3 min)

1. **https://cron-job.org** → sign up (free) → **Create cronjob**:
   - Title: `DYC Studio API keep-awake`
   - URL: `https://dycstudio-api.onrender.com/health`
   - Schedule: **every 10 minutes**
   - Notifications: on failure → your email
2. Save, then **Test run** → expect HTTP 200.

**Done when:** the job history shows 200s every 10 minutes.

---

## Step 8 — Cashfree live checkout (10 min)

1. **https://merchant.cashfree.com** → switch to **Production** → **Developers → Whitelisting** (or Payment Gateway → Settings → Domain whitelisting) → add **`dycstudio.in`** (and `www.dycstudio.in`). Live checkout is refused from domains not on the list. Approval can take a few hours.
2. Webhook: **nothing to set**. Every order carries `https://dycstudio.in/api/payments/webhook` (from `PUBLIC_APP_URL`).
3. Real ₹1 test:
   1. `https://dycstudio.in/admin` → **Plans** → add a pack "Test ₹1", 1 credit, price ₹1, **Active** on.
   2. Sign in on `https://dycstudio.in` with a normal account → buy "Test ₹1" → pay with UPI.
   3. Check: credits +1 on the account, **Admin → Payments** shows the ₹1 payment as live and paid.
   4. **Admin → Plans** → switch "Test ₹1" to inactive (or delete it).
4. **Admin → Payments**: the mode shows **Live** (from `CASHFREE_MODE=live`).

**Done when:** a real ₹1 payment arrived and the test plan is gone.

---

## Step 9 — Final check on the live site

| Check | How | Expected |
|---|---|---|
| Site | open `https://dycstudio.in` | DYC Studio logo, plans with prices, no errors |
| Legal pages | `/terms`, `/privacy`, `/refunds`, `/data-deletion` | open, say "DYC Studio" |
| API through Vercel | `https://dycstudio.in/health` | `"service":"DYC Studio API"` |
| No caching | `curl -I https://dycstudio.in/api/plans` | `cache-control: no-store` |
| Sign up / sign in | "Start free trial" | Clerk box (with "Development mode" badge), lands in the studio |
| Admin | `https://dycstudio.in/admin` as owner | admin opens; Users shows the copied users |
| Studio | write a script, make the voice | works (rendering stays queued: expected) |
| Contact form | send a test message | appears in Admin → Contact us |
| Payment | step 8.3 | credits added |
| Instagram | Studio → Instagram → Connect | works **only after** Meta has the new redirect URI (next section) |

**If sign-in fails on dycstudio.in** with an origin or "development instance" error: do the Clerk production step below now instead of later.

---

## After going live (owner's list)

1. **Meta** ([META_APP_REVIEW.md](META_APP_REVIEW.md)):
   - Instagram → API setup with Instagram login → Business login settings → **OAuth redirect URI** `https://dycstudio.in/api/instagram/callback`; Deauthorize callback `https://dycstudio.in/api/instagram/deauthorize`; Data deletion request `https://dycstudio.in/api/instagram/data-deletion`;
   - App settings → Basic: privacy `https://dycstudio.in/privacy`, terms `https://dycstudio.in/terms`, data deletion `https://dycstudio.in/data-deletion`, app domain `dycstudio.in`, website `https://dycstudio.in/`;
   - rename the app to **DYC Studio**; then business verification and App Review.
2. **Clerk production:** Clerk → create the production instance for `dycstudio.in` → add its DNS records at the registrar → set up Google sign-in with your own Google OAuth credentials → in Render replace `CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` with the `pk_live_` / `sk_live_` keys, delete `CLERK_TEST_KEYS_IN_PRODUCTION`, set `OWNER_CLERK_USER_ID` to your new production user id (Clerk users don't carry over; sign up once on the live site first) → redeploy. Rename the Clerk application to DYC Studio.
3. **Cashfree:** business name and website → DYC Studio / dycstudio.in.
4. **Paid AI keys**, then **Oracle**: same settings on the new server, `RENDER_WORKER` back on, DNS pointed there; Render, Atlas and the ping can then be retired.
