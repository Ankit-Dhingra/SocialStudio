# DYC Studio — QA Log

*Branch: `Ankit/finalPipeline` · Plan: [PIPELINE_TESTING.md](../PIPELINE_TESTING.md)*

Record every QA setup step, run, failure, fix, and result here (date, step, what was run, result, cost). Never write API keys or secrets.

| Date | Step | What was run | Result | Cost |
|---|---|---|---|---|
| 18 Dec 2026 | Prep | OpenAI project `dycstudio-test` created ($5 prepaid planned, $6 monthly hard limit enforced, auto-reload OFF); Sarvam topped up; `OPENAI_API_KEY` added to git-ignored `.env`, `env.dev`, and `env.live` | Ready (no OpenAI call made yet) | ₹0 |
| 18 Dec 2026 | Prep | Cleaned `GEMINI_API_KEY`/`GEMINI_MODEL` and switched `REEL_DIRECTOR_PROVIDER=openai` in `.env` and `env.dev` (`env.live` left untouched until deploy); owner confirmed Cloudflare **free tier only** for initial picture testing (~5–8 Flux pics/day; keys currently commented out in `.env`/`env.dev`) | Done | ₹0 |
| 18 Dec 2026 | §3.1 | Created `docs/qa/` (`LOG.md`, `BUDGET.md`, `topics.md`, `moderation-set.md`) and `scripts/qa/ping.ts` (not run yet) | Done | ₹0 |
| 18 Dec 2026 | §3.2 | Uncommented `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` in `.env` and `env.dev`; ran `scripts/qa/ping.ts` | Sarvam OK (`bulbul:v4-flash`), GroqWhisper OK (`whisper-large-v3`), Cloudflare CONFIGURED (`flux-2-klein-9b`), OpenAI caught real bug: `gpt-6-luna` rejects `reasoning.effort: "minimal"` (supports `none`, `low`, `medium`, `high`, `xhigh`, `max`). Fixed everywhere (`moderation.ts` → `low`, `ping.ts` → `none`, `director.ts` + `openai-provider.ts` types updated). Re-tested OpenAI `gpt-6-luna` with `none`: HTTP 200 `OK` (18 in / 5 out tokens, 0 reasoning tokens). Note: pass `language` hint to Whisper (`Namaste` without hint came back as Cyrillic). | < ₹0.05 |
| 18 Dec 2026 | §5.2 | Built OpenAI strict JSON schemas (`src/modules/ai-script/schemas.ts`, `src/modules/kit/schemas.ts`) and wired into `MasterScriptService`, `director.ts`, and `moderation.ts` with `stripNulls()`; Groq untouched; added `tests/schemas.test.ts` | `tsc` 0 errors, `128/128` tests pass (all 17 strict schemas valid, depth <= 10, `whatsapp-offline` beats match) | ₹0 |
| 18 Dec 2026 | §5.3–5.4 | Added free `omni-moderation-latest` 3rd-line fallback in `moderation.ts` and reordered `beatSystem()` in `director.ts` for OpenAI prefix caching (same exact wording) | Verified by `tsc` and unit tests | ₹0 |
| 18 Dec 2026 | Review | Fixed `director.ts` fallback rule (only real outages switch the reel to Groq; 422 cut-off/refusal retries on OpenAI with fix note), switched OpenAI moderation to `none` (200 tokens), raised Groq moderation fallback to 500 tokens, restored single-quote formatting in `moderation.ts`, added `ping.ts --schemas` (not run yet), added 422 regression test | `tsc` 0 errors, `131/131` tests pass | ₹0 |
| 18 Dec 2026 | §5.2 check | Ran `scripts/qa/ping.ts --schemas` against OpenAI (`gpt-6-luna`, `effort: 'none'`) | **17/17 accepted** (`OK` on every schema: tech 8-key, 9-key, caption, moderation, outline, and all 12 beat kinds; zero 400s, zero cut-offs) | < ₹0.50 |
