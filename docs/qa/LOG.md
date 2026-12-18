# DYC Studio — QA Log

*Branch: `Ankit/finalPipeline` · Plan: [PIPELINE_TESTING.md](../PIPELINE_TESTING.md)*

Record every QA setup step, run, failure, fix, and result here (date, step, what was run, result, cost). Never write API keys or secrets.

| Date | Step | What was run | Result | Cost |
|---|---|---|---|---|
| 18 Dec 2026 | Prep | OpenAI project `dycstudio-test` created ($5 prepaid planned, $6 monthly hard limit enforced, auto-reload OFF); Sarvam topped up; `OPENAI_API_KEY` added to git-ignored `.env`, `env.dev`, and `env.live` | Ready (no OpenAI call made yet) | ₹0 |
| 18 Dec 2026 | Prep | Cleaned `GEMINI_API_KEY`/`GEMINI_MODEL` and switched `REEL_DIRECTOR_PROVIDER=openai` in `.env` and `env.dev` (`env.live` left untouched until deploy); owner confirmed Cloudflare **free tier only** for initial picture testing (~5–8 Flux pics/day; keys currently commented out in `.env`/`env.dev`) | Done | ₹0 |
| 18 Dec 2026 | §3.1 | Created `docs/qa/` (`LOG.md`, `BUDGET.md`, `topics.md`, `moderation-set.md`) and `scripts/qa/ping.ts` (not run yet) | Waiting for owner OK to run `ping.ts` | ₹0 |
