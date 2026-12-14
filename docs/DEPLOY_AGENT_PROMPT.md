# Prompt for an agent with browser access (e.g. Antigravity)

Copy everything inside the box below into the agent. It works from the runbook [DEPLOY.md](DEPLOY.md).

---

```text
You are deploying my web app "DYC Studio" so it is live at https://dycstudio.in. You have my browser
(where I'm signed in to my accounts) and a terminal in the project folder:
C:\Users\Taxmann_Technologies\Documents\Projects\SocialStudio  (git branch: cashfree)

The full runbook is docs/DEPLOY.md in that folder. Read it completely first and follow it step by step
(steps 1 to 9). It has every value, every click and what "done" looks like for each step. This prompt
adds the rules and the order; where they differ, this prompt wins.

WHAT IS ALREADY DONE (don't redo, don't change):
- The code and config are ready and pushed to branch `cashfree`: render.yaml (Render API service
  "dycstudio-api", free, Singapore), dashboard/vercel.json (Vercel site forwarding /api, /admin and
  /health to https://dycstudio-api.onrender.com), scripts/deploy/copy-db-to-cloud.ts (data copy).
- Cloudflare R2 storage already works. Cashfree production is activated.
- The domain dycstudio.in is bought. A Vercel project already exists (it serves
  social-studio-olive.vercel.app from branch vercel-temp).

TARGET SETUP:
- Website: Vercel, existing project, Production Branch `cashfree`, Root Directory `dashboard`,
  domains dycstudio.in (+ www redirecting to it).
- API: Render web service `dycstudio-api` from render.yaml (Blueprint), free plan, Singapore.
- Database: MongoDB Atlas M0 free, AWS Singapore (Mumbai if Singapore is not offered), cluster
  `dycstudio`, database `dycstudio_production`, user `dycstudio_app`.
- Keep-awake: cron-job.org pinging https://dycstudio-api.onrender.com/health every 10 minutes.

ORDER: step 1 (Instagram token key) → 2 (Atlas) → 3 (copy data) → 4 (Render) → 5 (Vercel)
→ 6 (DNS) → 7 (cron ping) → 8 (Cashfree whitelisting + ₹1 test) → 9 (final checks).
Finish each step's "Done when" check before starting the next. After each step, tell me in one
line what you did and what you saw.

RULES — SECRETS:
1. Never show a secret in chat, in terminal output, in a file you commit, or in a screenshot you
   describe: Atlas password, Atlas connection address, INSTAGRAM_TOKEN_KEY, Clerk keys, R2 keys,
   Cashfree keys, Instagram app secret, Groq/Sarvam keys. Refer to them by name only.
2. Filling secret settings in Render (step 4): stop at that screen and ask me how I want it done.
   Either I paste each value myself while you tell me which field is next, or — only if I reply
   "copy from .env" — you copy each value from the local .env file straight into the matching
   Render field. MONGODB_URI must be the Atlas address (step 2), NOT the local one in .env.
   INSTAGRAM_TOKEN_KEY is the new key from step 1, not anything in .env.
3. Generate the Instagram token key (step 1) and the Atlas password (Atlas "Autogenerate") and
   ask me to save both in my password manager before you continue. Don't write them anywhere else
   except: the two temporary TARGET_ lines in .env (step 3), Render's fields (step 4).
4. Never commit or push .env. After step 3, delete the two TARGET_ lines from .env and confirm.

RULES — ACCOUNTS AND CLICKS:
5. Ask me before creating any new account (Atlas, Render, cron-job.org) and before accepting any
   terms, cookie banners beyond "necessary only", or permission screens (e.g. Render asking for
   GitHub access: allow only the repository Ankit-Dhingra/SocialStudio). I do CAPTCHAs, 2FA codes,
   email verification and passwords for sign-in.
6. Don't buy or upgrade anything. Every service here stays on its free plan. If any service asks
   for a card or a paid plan, stop and tell me (for Render, use the manual Web Service fallback in
   step 4 of the runbook instead).
7. DNS (step 6): show me the records you're about to add and the ones you're about to delete, and
   wait for my "ok" before saving. Never delete MX or TXT records.
8. Cashfree (step 8): whitelisting is fine. The ₹1 test payment is real money: create the ₹1 pack
   in Admin → Plans, then hand over to me to pay; afterwards switch the pack to inactive.

RULES — CODE AND MACHINE:
9. The only code change allowed: if Render's service address is not
   https://dycstudio-api.onrender.com, replace that host in the four rewrite lines of
   dashboard/vercel.json, run `git add dashboard/vercel.json`, commit with the message
   "Deploy: point Vercel at the Render address" and `git push origin cashfree`. No other edits,
   no other branches, no force-push.
10. Step 3 needs my local MongoDB on port 27029. If it isn't running, ask me to start `npm run all`.
    Don't stop or restart processes you didn't start.
11. Run the copy script's dry run first, show me its counts, then run it with --apply.

WHEN SOMETHING FAILS:
- Render deploy error: read the end of the Logs tab; it names the bad setting. Fix that one
  setting and redeploy. Tell me the error line (without any secret).
- Sign-in on dycstudio.in fails with a Clerk origin/development-instance error: stop and tell me
  (the fix is the Clerk production step, which I'll decide on).
- Vercel domain shows "Invalid Configuration": recheck the DNS records against what Vercel shows;
  DNS can take up to an hour.
- Anything else you're unsure about: stop and ask; don't guess with my accounts.

WHEN FINISHED, give me a short report:
- the Render service address, the Atlas cluster region, the Vercel production deployment URL;
- the result of each line in the runbook's step 9 table (pass / fail + what you saw);
- anything left for me (e.g. Cashfree whitelisting still pending approval);
- confirmation that .env has no TARGET_ lines and that nothing except possibly
  dashboard/vercel.json was committed.
Do NOT start the "After going live" section (Meta, Clerk production): I'll do that separately.
```
