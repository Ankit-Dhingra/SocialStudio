# SocialStudio — Project Status

*Last updated: 10 Dec 2026 · Branch: `phase1/automation` · Full plan: [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md)*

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

Build order is Part A → B → C (see [PRODUCTION_PLAN.md](PRODUCTION_PLAN.md#build-order-decided-10-dec-2026)). OpenAI switch and deploy happen on the final day.

1. [x] Fix the three engine problems (Whisper invented words, rupee amounts, narration join).
2. [ ] **Part A:** reel quality, 4 themes (Dark, Light, Cartoon, Whiteboard), 5 genres (Tech, Finance, Science, Facts, History).
    - [x] Theme system: Dark, Light, Cartoon (Baloo 2 font), Whiteboard (Kalam font); saved per reel; used by stills, render and image prompts (`src/modules/kit/themes.ts`)
    - [ ] Theme picker in the dashboard (comes with Part B's Create reel flow; API ready: `PUT /api/pipeline/kit/:id/theme`)
    - [x] A1 motion comic (decided 11 Dec: no AI video, too costly): character sheets + poses drawn from them (Flux 2 Klein, now the default), pose cuts on spoken words, camera moves, breathing drift, steam/rain/snow/dust/sparkle/fireflies (`story-fx.tsx`); director guide teaches it. Samples: `samples/story-images`, `samples/motion-comic`, reference study in `samples/reference-study`
    - [x] A1 rest (11 Dec): captions 62px, 3 words, lower (top 1520) with a pop on the spoken word; story images stay visible to the bottom; record timeline and note placed below the card's real height; Hinglish captions spelled the everyday way (Rahul, sirf, lakh, purana)
    - [x] Automatic director checked on all 5 genres, stills in all 4 themes (`samples/part-a`); it now repairs invented icon names, beat numbers, cues past the end, Devanagari screen text, missing shot cuts, a missing payoff, echoed CTA lines, and puts unused pose images into the hook; tech template headings are no longer passed to it
    - [ ] Known: the AI still writes odd content sometimes ("amber" as title text, vague compare values); History stills not rendered (Groq free limit)
    - [ ] Image test with the hand-drawn storybook set (12 Dec, after the Cloudflare quota resets)
    - [ ] Cloudflare Workers Paid ($5/month): the free quota covers only ~8 images a day
    - [ ] Optional later: AI-animated hook clip as a paid extra
    - [x] A3 genres: Tech, Finance, Science, Facts, History (`src/modules/kit/genres.ts`); director picks scenes, icons and box looks per genre; saved per reel (`PUT /api/pipeline/kit/:id/genre`)
    - [x] New scenes: chart (line/bar), compare (A vs B), stat (one big number), timeline, diagram (`src/modules/video/kit/scenes-data.tsx`)
    - [x] Any Lucide icon by name (old and new names); store box looks: cylinder, jar, beaker, piggy, wallet, bank, vault, book, globe, box
    - [ ] Genre picker in the dashboard (with the theme picker in Part B)
    - [ ] Test the automatic director end to end on one topic per genre (only hand-written Finance plan rendered so far)
3. [ ] **Part B:** overview page, step-by-step Create reel, MongoDB job queue, credits per reel.
4. [ ] **Part C:** plan master, Razorpay order + webhook, credit ledger.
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
- [ ] Check the bundled ffmpeg/ffprobe run on the Linux server (voice, narration join, render check); only tested on Windows so far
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
| Work limit is in memory | Lost on restart; can't span several servers | Replaced by the job queue in Phase 5 |
| Free Cloudflare image quota is small | About 4 images a day | OpenAI images in Phase 1, or ChatGPT manually |

## Recent work

| Date | Commit | What |
|---|---|---|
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
# MongoDB (local, port 27029) — started from backups/saas-tooling
npm run api            # API (port from .env, currently 4017)
npm run dev:dashboard  # dashboard at http://127.0.0.1:5179
```
