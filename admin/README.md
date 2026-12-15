# DYC Studio Admin

Everything admin lives in this folder:

- `server/`: the admin API (`/api/admin/*`). It is not a separate server: `src/app.ts` plugs it into the main API,
  so it uses the same database, models and credit rules from `src/modules`.
- `web/`: the admin screens, a small React app of its own, served at `/admin`.
- `tests/`: admin tests (part of `npm test`).

## Who can open it

Only the owner account (`OWNER_CLERK_USER_ID` + `OWNER_EMAIL` in `env.dev`, or Render's settings), and only in a session that signed in with
two-factor authentication (Clerk's second factor). Anyone else gets "not found" from the API; the owner without 2FA gets
a page explaining how to sign in again with it. Every change made from admin is saved in the `admin_audit` collection.

## Run it locally

```
npm --prefix admin/web install   # once
npm run dev:admin                # admin dev server on 5180 (ADMIN_DEV_PORT)
```

Open it through the dashboard address: `FRONTEND_URL` + `/admin` (e.g. http://127.0.0.1:5179/admin). The dashboard dev
server forwards `/admin` to the admin dev server, so sign-in runs on the same origin as in production.

## Production

`npm run build:admin` writes `admin/web/dist`; the API serves it at `/admin` (the Dockerfile builds it).

## Sections

| Section | State |
|---|---|
| Overview | Done: users, money, reels, credits, contact messages (your own account left out) |
| Users | Done: search, filters, user page (credits, history, payments, reels, Instagram), give or remove credits, manual sale, block |
| Plans | Done: edit packs (name, credits, price, lines, order, show/hide, most popular), add packs, offer price with label, on/off switch and end date |
| Payments | Done: Cashfree test/live switch, Cashfree + manual payments (test payments left out of totals), date / status / source filters, search, totals, CSV export (India time) |
| Contact us | Done: inbox with New / Answered / All, topic filter, search, reply by email, mark answered or new, open the sender's account |
| Banner | Done: one announcement (offer or notice) on landing, studio or both, optional button, end date, show-again timing (1/4/12/24 h or can't be closed); any save shows it again |
| API usage | Done: every paid AI call recorded (src/modules/usage/api-meter.ts) with its reel and user; cost from prices entered in admin; per day, service, reel and user; average cost per reel vs each pack's price per reel; calls list. Not counted: server, rendering, storage |
