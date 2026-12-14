# SocialStudio

Turns a topic into a post-ready 9:16 explainer reel: the AI writes a Hinglish script, Sarvam voices it, the scene kit animates it with Remotion, and the user downloads an MP4.

Users sign in with Clerk, pay per reel with credits, and pick a genre (Tech, Finance, Science, Facts, History), a look (Dark, Light, Cartoon, Whiteboard) and their channel name.

## Repository layout

```
src/                      API and render worker (Node, TypeScript, Express)
  server.ts               API entry: connects MongoDB, seeds plans, starts the render worker, listens
  worker.ts               Render-only process for extra machines (RENDER_WORKER=off on the API)
  app.ts                  Express app: middleware and routes
  bootstrap/              Process setup shared by both entries (temp folder, ffmpeg on PATH)
  modules/
    accounts/             Clerk auth, users, credits ledger, plans, preferences, account routes
    ai-script/            Script prompts per genre, script service, Hinglish editing
    pipeline/             Reel routes: script, voice, Hinglish view/edits, media, session ownership
    kit/                  Scene-kit director, reel spec, story images, stills, kit routes
    render/               MongoDB render queue, Remotion render, ffmpeg
    tts/                  Voice providers (Sarvam, Edge, ElevenLabs), pronunciations
    video/                Remotion compositions and scenes
    storage/              Reel storage (local disk or private Cloudflare R2), with a usage guard
    payments/             Cashfree: orders, payment check, webhook, test/live mode
    contracts/ qa/        Storyboard schema, media checks
remotion/                 Remotion entry for the scene kit
dashboard/                React + Vite web app
  src/main.jsx            Entry
  src/app/                Auth shell and the signed-in studio (sidebar, navigation, admin studio)
  src/pages/              Landing, Overview, Create reel, Drafts, Library, Preferences, Credits (buy, history, payments), Payment success
  src/components/         Shared components (visual stage, logos, pronunciation)
  src/lib/                API client and helpers
  src/styles/             CSS
scripts/                  Developer tools (render a reel from a spec, test the visual flow) and one-off migrations
tests/                    Unit tests (node:test)
docs/                     Production plan and project status
references/               Reference reels we study for style (not used by the app)
```

## Running locally

Requirements: Node 20.19+, MongoDB running as a replica set (credit changes use transactions).

First time:

```powershell
npm install
npm --prefix dashboard install
npm --prefix admin/web install
copy .env.example .env      # then fill in the keys
```

Every day, one command starts everything in one terminal; Ctrl+C stops it all:

```powershell
npm run all
```

It starts:
- **MongoDB** as replica set `rs0` on the port in `MONGODB_URI` (27029), using `backups/saas-tooling/mongod.exe`. Its log goes to `backups/saas-tooling/mongodb.log`. A MongoDB that is already running is reused and left running.
- **The API** on `API_PORT` (4017).
- **The studio and landing page** at http://127.0.0.1:5179.
- **The admin app**, opened at http://127.0.0.1:5179/admin (its own dev server runs on 5180).

If one part stops, everything stops, so nothing is left half-running. To run a part on its own, use the scripts below in separate terminals.

## Scripts

| Command | What it does |
|---|---|
| `npm run all` | Start MongoDB, the API, the studio and admin together (`run-all.mjs`) |
| `npm run api` / `npm start` | Start the API (also renders reels unless `RENDER_WORKER=off`) |
| `npm run worker` | Start a render-only worker |
| `npm run dev:dashboard` | Studio and landing dev server |
| `npm run dev:admin` | Admin dev server (open it through the studio at `/admin`) |
| `npm run build:dashboard` | Build the dashboard into `dashboard/dist` (served by the API) |
| `npm run check` | Type-check |
| `npm test` | Unit tests |
| `npm run reel:render` | Render a reel from a spec file (developer tool) |

## Credits

Every account starts with 2 free credits; the admin account gets a one-time 50,000 and is charged like everyone else. A reel costs 1 credit, taken when its script is written. Planning the scenes again, redrawing a picture or rendering again costs 0.25. Balances live on the user, every change is a line in `credit_ledger`, and purchases go in `subscriptions`, all written in MongoDB transactions. Credit packs are bought on the Credits page through online payment (Cashfree checkout); the same page shows the credit history and payments.

More detail: [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) and [docs/PRODUCTION_PLAN.md](docs/PRODUCTION_PLAN.md).
