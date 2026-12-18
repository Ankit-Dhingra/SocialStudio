# DYC Studio — QA Budget Tracker

*USD rate assumed: $1 = ₹90 (adjust after checking real billing).*

## Limits & Decisions
- **OpenAI:** $5 budget (project `dycstudio-test`, $6 monthly hard limit enforced, auto-reload OFF). **Hard stop: $4.50 (₹405)** — keep $0.50 for final lock check.
- **Sarvam:** ₹100 (50,000 chars). **Hard stop: ₹85 (42,500 chars)**.
- **Cloudflare Workers AI (pictures):** **Free tier only** for initial testing (10,000 neurons/day; resets 00:00 UTC; roughly 5–8 `flux-2-klein-9b` pictures/day at 1088×1920 depending on reference inputs). Owner must approve before paying anything.
- **Gemini pictures:** Not used (requires separate $5 minimum prepay).

## Spend Log

| Date | Step | OpenAI ₹ | Sarvam chars | Cloudflare pictures | OpenAI pictures | Running OpenAI ₹ | Running Sarvam chars |
|---|---|---|---|---|---|---|---|
| 18 Dec 2026 | Setup & `docs/qa/` | 0 | 0 | 0 | 0 | 0 | 0 |
| 18 Dec 2026 | §3.2 `ping.ts` + OpenAI re-check | < 0.01 | 7 | 0 | 0 | < 0.01 | 7 |
| 18 Dec 2026 | §5.2 `ping.ts --schemas` (17 calls) | < 0.50 | 0 | 0 | 0 | < 0.51 | 7 |
