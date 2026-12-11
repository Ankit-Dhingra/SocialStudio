# Deploying on Railway

Branch: `railway-master`. Railway builds the repo's `Dockerfile` (settings in `railway.json`) and redeploys on every push to this branch.

## One-time setup (in the Railway dashboard)

1. **Plan:** Hobby ($5/month minimum, includes $5 usage). The Free plan caps a service at 0.5 GB RAM, which is too small to render a reel.
2. **New project → Deploy from GitHub repo →** `Ankit-Dhingra/SocialStudio`, branch `railway-master`.
3. **Region:** Singapore (closest to India) for the app and the database.
4. **MongoDB:** in the same project, **+ New → Database → MongoDB**. Copy its private connection URL into the app's `MONGODB_URI`.
5. **Volume:** on the app service, **+ Volume**, mount path `/app/media`. Sessions, logos and local reels live there; without it they are lost on every deploy.
6. **Variables** on the app service (paste the values yourself; never commit them):
   - Required: `MONGODB_URI`, `FRONTEND_URL` (the Railway domain from step 7, e.g. `https://<name>.up.railway.app`), `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `OWNER_EMAIL`, `OWNER_CLERK_USER_ID`, `GROQ_API_KEY` (or `GROQ_API_KEYS`), `SARVAM_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`
   - Optional: `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `REMOTION_PRIVATE_LICENSE_KEY`, Cloudinary keys with `PRIVATE_MEDIA_DRIVER=cloudinary`
   - Set: `STUDIO_MAX_ACTIVE_OPERATIONS=1`, `REMOTION_CONCURRENCY=2`
7. **Networking → Generate domain.** Then add that domain to Clerk's allowed origins and redirect URLs.
8. **Usage limit:** Workspace → Usage → set a hard limit (e.g. $20) so a stuck render can't run up a bill.

The deploy is healthy when `/ready` returns `{"ready": true}` (it pings MongoDB).

## Cost guide (Hobby, Dec 2026 prices)

- App idle all month at ~0.5 GB RAM: about $5. MongoDB idle: about $2–4.
- One 45-second reel render (about 3 minutes at 2–4 vCPU, 2–4 GB): under $0.01.
- Video downloads: $0.05 per GB of egress.
- Testing month estimate: **$8–15**, mostly covered by the $5 included usage plus a little extra.

## First-deploy checks

- [ ] Build finishes (Chrome for Remotion is downloaded at build time)
- [ ] `/health` and `/ready` respond
- [ ] Sign in works with the Railway domain
- [ ] One full reel: script → voice (bundled ffmpeg on Linux) → visuals → render
- [ ] Redeploy and confirm the session is still there (volume works)
