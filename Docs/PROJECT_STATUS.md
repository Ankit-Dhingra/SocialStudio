# SocialStudio — Project Status

*Last updated: 10 Dec 2026 · Branch: `engine/v2` · Full plan: [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md)*

## Summary

The reel engine is finished and makes reels you're happy to post. Of the production plan, only part of Phase 4 (landing page and sign-in) is done. **Next:** fix three engine problems, then Phase 1 (one-click automation with OpenAI). Start the Razorpay paperwork in parallel.

| Phase | Status |
|---|---|
| 0. Reel engine | ✅ Done |
| 1. Full automation with OpenAI | ⬜ Not started |
| 2. Accounts, credits and limits | 🟡 Partly ready |
| 3. Payments with Razorpay | ⬜ Not started |
| 4. Website and UI | 🟡 About 40% |
| 5. Server, storage and deploy | ⬜ Not started |
| 6. Safety, legal and monitoring | ⬜ Not started |
| 7. Launch | ⬜ Not started |

## Next steps (in order)

1. [ ] **You:** start Razorpay sign-up and KYC (approval takes 1–2 weeks).
2. [ ] **You:** create an OpenAI account, set a $20 spend limit, add `OPENAI_API_KEY` to `.env`.
3. [ ] Fix the three engine problems (see "Known issues").
4. [ ] Phase 1: OpenAI provider, one-click "Make reel", cost log, 20-topic test.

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
- [ ] Credits balance per user
- [ ] Charge credits per action; refund on our errors
- [ ] Daily limits and image-regeneration limits
- [ ] Free trial: 2 credits, watermark
- [ ] Admin page

## Phase 3 — Payments with Razorpay ⬜

- [ ] Paperwork: seller, PAN, bank account, GST if needed, KYC
- [ ] Plans and extra-credit product in Razorpay
- [ ] Checkout button
- [ ] Webhook with signature check
- [ ] Renewal, invoices
- [ ] Billing page
- [ ] Test mode: success, failure, cancel, renewal, refund

## Phase 4 — Website and UI 🟡

- [x] Landing page at `/`: hero with demo reel, topic strip, demos, how it works, features, pricing, FAQ, final CTA, footer (`dashboard/src/Landing.jsx`, `landing.css`)
- [x] "Sign in" and "Start free trial" buttons → Clerk; signed-in users go to the dashboard
- [x] Redesigned sign-in and sign-up pages (split screen, styled Clerk card)
- [x] Demo reels: WhatsApp, FASTag, SIP finance (`dashboard/public/demos/`)
- [x] Paste Script tab works after a script exists
- [ ] Footer links: Terms, Privacy, Refund policy, contact email
- [ ] Onboarding: "Make your first reel" with example topics
- [ ] Credits left in the top bar
- [ ] Simple one-screen dashboard (topic → Make reel → progress → review → download)
- [ ] "Advanced" switch hiding JSON plan, pronunciations, manual prompts, logo uploads
- [ ] Billing and account pages
- [ ] Mobile check of the dashboard, error and loading states

## Phase 5 — Server, storage and deploy ⬜

Decided so far: start on **Oracle Always Free ARM in Mumbai** (2 CPU / 12 GB, account created, Free Tier, home region Mumbai, no server yet). Add a Hetzner or Oracle Pay-As-You-Go 4-CPU render worker when users grow. Remotion supports Linux ARM64.

- [ ] Domain + Cloudflare
- [ ] Oracle server created (Ubuntu, Ampere A1)
- [ ] Docker setup with Remotion dependencies
- [ ] Job queue (BullMQ + Redis) and separate render worker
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
| Whisper sometimes invents words when given the script as a prompt | Caption timing for that scene falls back to even spacing | Re-align without the prompt when word counts don't match (done by hand for the finance demo: `output/finance-demo/fix-align.ts`) |
| Amounts like "₹5,000" are read wrongly before speech | Voice says "5 रुपये, 000" | Convert currency amounts properly in speech text; until then write "5000 रुपये" |
| Full-narration join needs a system ffmpeg | The full narration file is empty on machines without ffmpeg | Use Remotion's bundled ffmpeg |
| Work limit is in memory | Lost on restart; can't span several servers | Replaced by the job queue in Phase 5 |
| Free Cloudflare image quota is small | About 4 images a day | OpenAI images in Phase 1, or ChatGPT manually |

## Recent work

| Date | Commit | What |
|---|---|---|
| 7 Dec 2026 | `36f945d` | Landing page, new sign-in/sign-up pages, 3 demo reels, paste-script tab fix, story chip limit fix |
| 5 Dec 2026 | `3cf140f` | Real company logos for any brand in a plan |
| 5 Dec 2026 | `cf7c013` | Removed the old visual pipeline; scene kit is the only path |
| 5 Dec 2026 | `a111e62` | Scene-kit visual story flow, pronunciation list, faster voice |

## Running it locally

```powershell
# MongoDB (local, port 27029) — started from backups/saas-tooling
npm run api            # API (port from .env, currently 4017)
npm run dev:dashboard  # dashboard at http://127.0.0.1:5179
```
