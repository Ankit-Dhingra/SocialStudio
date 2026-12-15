# SocialStudio (DYC Studio) — Agent Instructions

## Always update status and plan after changes

- `docs/PROJECT_STATUS.md` and `docs/PRODUCTION_PLAN.md` are the only source-of-truth docs for what is done, what is left, and how the product runs.
- After implementing any feature, fix, configuration change, or external setup (such as Clerk, Cashfree, Meta, Cloudflare, Render, Vercel, or Oracle), **always update both `docs/PROJECT_STATUS.md` and `docs/PRODUCTION_PLAN.md`** to reflect what was completed and any remaining steps.
- Never write secrets, API keys, passwords, or connection strings into these docs or commits (reference setting names only).
