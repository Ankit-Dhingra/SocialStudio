# DYC Studio — Going live (Vercel + Render, until Oracle)

*Written 14 Dec 2026 · branch `cashfree`*

## How it fits together

```
visitor ──► dycstudio.in (Vercel: the website and studio)
              ├─ /api/*, /admin, /health ──► dycstudio-api.onrender.com (Render free: the API)
              │                                  ├─ MongoDB Atlas (free M0): accounts, credits, payments
              │                                  ├─ Cloudflare R2: videos, voice, pictures
              │                                  └─ Cashfree (live), Instagram, AI providers
              └─ everything else ──► the built site (dashboard/dist)
```

- One address for visitors: `dycstudio.in`. Vercel forwards `/api`, `/admin` and `/health` to Render (`dashboard/vercel.json`), so sign-in, payments and Instagram all see one origin.
- **Reel rendering is off** on Render (`RENDER_WORKER=off`): a render needs ~2 GB and a full CPU, the free instance has 512 MB. Scripts, voice, plans, payments, admin and Instagram publishing work. Render jobs wait in the queue; to render one, run `npm run worker` on your laptop with `MONGODB_URI` pointing at Atlas.
- The API used ~160–180 MB on a test run with rendering off, so it fits in 512 MB.
- Files: `render.yaml` (Render), `dashboard/vercel.json` (Vercel), `scripts/deploy/copy-db-to-cloud.ts` (data copy).
- Vercel's Hobby plan is for non-commercial use; move the site to Vercel Pro or to Oracle (the API can serve it too) when sales begin in earnest.

---

## 1. Make the Instagram token key (1 minute)

The live server encrypts Instagram logins with its own key. In a terminal, from the project folder:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Keep the output safe (password manager). It goes into Render as `INSTAGRAM_TOKEN_KEY` and, for step 3 only, into `.env` as `TARGET_INSTAGRAM_TOKEN_KEY`. Never change it later, or saved Instagram logins stop working.

## 2. MongoDB Atlas (10 minutes)

1. Sign up at cloud.mongodb.com → **Create a cluster** → **M0 (Free)** → provider **AWS**, region **Singapore (ap-southeast-1)** (same region as Render; Mumbai if Singapore isn't offered) → name `dycstudio` → Create.
2. **Database Access** → Add new database user → password authentication → *Autogenerate secure password* → role **Read and write to any database** → Add. Save the password.
3. **Network Access** → Add IP address → **Allow access from anywhere (0.0.0.0/0)**. Render's free servers have no fixed address; the strong password protects the database.
4. **Connect** → Drivers → copy the `mongodb+srv://…` address, put your password in it, and add the database name before the `?`:
   `mongodb+srv://USER:PASSWORD@dycstudio.xxxxx.mongodb.net/dycstudio_production?retryWrites=true&w=majority`

## 3. Copy your data to Atlas (5 minutes)

1. Add two temporary lines to `.env`:
   ```
   TARGET_MONGODB_URI=<the Atlas address from step 2.4>
   TARGET_INSTAGRAM_TOKEN_KEY=<the key from step 1>
   ```
2. With the local MongoDB running (`npm run all` starts it):
   ```powershell
   npx tsx scripts/deploy/copy-db-to-cloud.ts
   ```
   ```powershell
   npx tsx scripts/deploy/copy-db-to-cloud.ts --apply
   ```
   The first is a dry run (counts only). The second copies every collection with its indexes and re-encrypts the Instagram login for the live key. It stops if the Atlas database already has data.
3. Delete the two `TARGET_` lines from `.env`.

From here on, local (`dycstudio_development`) and live (`dycstudio_production`) data are separate.

## 4. Render (15 minutes, mostly waiting)

1. render.com → sign in with GitHub → **New → Blueprint** → pick the repository `Ankit-Dhingra/SocialStudio`, branch `cashfree`. Render reads `render.yaml` and proposes the service **dycstudio-api** (free, Singapore).
2. It asks for every value marked *sync: false*. Copy each from your local `.env`, except:
   | Setting | Value |
   |---|---|
   | `MONGODB_URI` | the Atlas address from step 2.4 |
   | `INSTAGRAM_TOKEN_KEY` | the key from step 1 |
   | `CASHFREE_TEST_*` | optional (only for switching back to test in admin) |
   | anything you don't use (e.g. `ELEVENLABS_*`, `GEMINI_*`) | leave empty |

   The rest is already filled by `render.yaml`: `NODE_ENV=production`, `FRONTEND_URL` and `PUBLIC_APP_URL` = `https://dycstudio.in`, `TRUST_PROXY=2`, `RENDER_WORKER=off`, `CASHFREE_MODE=live`, `CLERK_TEST_KEYS_IN_PRODUCTION=yes`, R2 bucket and folder, Instagram redirect.
3. **Apply**. The first build takes 5–10 minutes. Then open `https://dycstudio-api.onrender.com/health`; it should say `"service":"DYC Studio API"`.
4. If Render gave the service a different address (the name was taken), tell Claude the address: `dashboard/vercel.json` must point to it.

## 5. Vercel (10 minutes)

In the existing Vercel project (the one serving `social-studio-olive.vercel.app`):
1. **Settings → Git → Production Branch:** `cashfree`.
2. **Settings → Build and Deployment → Root Directory:** `dashboard`. Leave the build settings on default; `dashboard/vercel.json` sets them.
3. **Settings → Domains:** add `dycstudio.in` and `www.dycstudio.in` (set `www` to redirect to `dycstudio.in`). Vercel shows the DNS records to add.
4. **Deployments → Redeploy** the latest `cashfree` deployment.

## 6. DNS at your domain registrar (5 minutes, then up to an hour to spread)

Add exactly the records Vercel shows in step 5.3. Usually:

| Type | Name | Value |
|---|---|---|
| A | `@` | `76.76.21.21` |
| CNAME | `www` | `cname.vercel-dns.com` |

Remove any old A/CNAME records for `@` or `www` that point elsewhere (registrar parking pages). Vercel issues the https certificate by itself once DNS resolves.

## 7. Keep Render awake (3 minutes)

Free Render services sleep after 15 minutes without traffic and take ~1 minute to wake. At cron-job.org (or UptimeRobot) create a free job:
- URL: `https://dycstudio-api.onrender.com/health`
- Every **10 minutes** (5 also works).

One always-on service fits in Render's 750 free hours a month.

## 8. Cashfree live checkout

1. Cashfree dashboard → **Developers → Whitelisting**: add `dycstudio.in` (live checkout is refused from domains not on the list).
2. The webhook needs nothing: every order carries `https://dycstudio.in/api/payments/webhook` (from `PUBLIC_APP_URL`).
3. Test with real money: in **Admin → Plans** make a temporary ₹1 plan, buy it on dycstudio.in, check the credits arrive and **Admin → Payments** shows it, then delete the plan. (Admin → Payments shows which mode is active; `CASHFREE_MODE=live` makes live the default.)

## 9. Check on the live site

- [ ] `dycstudio.in` loads with the DYC Studio logo; Terms, Privacy, Refunds pages open
- [ ] Sign up and sign in (Clerk, still development keys: a small "Development mode" badge is expected)
- [ ] `dycstudio.in/admin` opens for the owner account
- [ ] Studio: write a script and generate the voice
- [ ] ₹1 live payment (step 8.3)
- [ ] Contact form sends; the message appears in Admin → Contact us

## After going live (your list)

1. **Meta:** add `https://dycstudio.in/api/instagram/callback` as the redirect URI, set the policy and data-deletion URLs to `dycstudio.in`, rename the app to DYC Studio, then App Review: [META_APP_REVIEW.md](META_APP_REVIEW.md). Instagram connect on the live site works once the redirect URI is saved in Meta.
2. **Clerk production:** create the production instance for `dycstudio.in`, add its DNS records, set up Google sign-in credentials, then in Render replace `CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` with the `pk_live_` / `sk_live_` keys, delete `CLERK_TEST_KEYS_IN_PRODUCTION`, and update `OWNER_CLERK_USER_ID` to your new production user id (Clerk users don't carry over).
3. **Paid AI keys** and the **Oracle** server: the move is the same `.env` on the new server, `RENDER_WORKER` back on, and DNS pointed there.
