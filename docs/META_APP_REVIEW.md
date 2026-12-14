# Meta App Review: Instagram publishing for every user

Meta app **SocialStudio** (App ID 1876222380499634), use case *Manage messaging & content on Instagram*, login through *Facebook Login for Business* configuration **2193482645385956** ("Instagram API (Unified Login)").

Until App Review approves the permissions below, only people with a role on the Meta app (admins, developers, testers) can connect Instagram. Everyone else needs **Advanced Access**.

## Done (13 Dec 2026)

| Setting | Value |
|---|---|
| App domains | `social-studio-olive.vercel.app` |
| Privacy policy URL | https://social-studio-olive.vercel.app/privacy |
| Terms of Service URL | https://social-studio-olive.vercel.app/terms |
| Data deletion instructions URL | https://social-studio-olive.vercel.app/data-deletion |
| Category | Business and pages |
| App icon | DYC Studio logo (play-button mark), 1024×1024 |
| Website platform | https://social-studio-olive.vercel.app/ |
| Use case permissions | `instagram_basic`, `instagram_content_publish` (+ automatic `public_profile`). Removed the template's `ads_management`, `ads_read`, `instagram_manage_comments`, `instagram_manage_messages`. |
| Login configuration | Assets: Instagram accounts only (Ad accounts removed). Permissions: `instagram_basic`, `instagram_content_publish`. Same configuration ID, so `INSTAGRAM_CONFIG_ID` is unchanged. |

The real domain is **dycstudio.in** (bought 14 Dec). When the site is live there, replace `social-studio-olive.vercel.app` everywhere above, and rename the Meta app (and the portfolio, if wanted) from SocialStudio to **DYC Studio** so the name on the Instagram login screen matches the site.

## Still to do, in order

1. **Deploy the full app** (API + studio) on HTTPS at the real domain. Reviewers must be able to sign in and publish; the Vercel site is only the public pages.
2. **Register the production redirect URI** on the Unified login settings: `https://<domain>/api/instagram/callback`. Set `INSTAGRAM_REDIRECT_URI`, `INSTAGRAM_APP_SECRET` and `INSTAGRAM_TOKEN_KEY` on the server.
3. **Callback URLs** (Facebook Login for Business → Settings): Deauthorize `https://<domain>/api/instagram/deauthorize`, Data deletion request `https://<domain>/api/instagram/data-deletion`.
4. **Business verification** of portfolio "Social Studio" (id 1502453176284293). Meta requires it for Advanced Access. It needs a legal business document in the portfolio's name (e.g. Udyam, GST or shop registration) and a matching website/email.
5. **Reviewer test account**: a studio login with credits, plus an Instagram professional account the reviewer can use, or instructions to use their own.
6. **Screencast** (see script below), then **submit App Review** for `instagram_basic` and `instagram_content_publish` (Advanced Access).
7. After approval: **Publish** the app (Publish page already says "All required app settings are complete").

## Permission write-ups (paste into App Review)

**instagram_content_publish**
DYC Studio is a web tool that turns a topic or script into a short vertical video (an Instagram reel). After a reel is rendered, the user can publish it to the Instagram professional account they connected, either immediately or at a time they choose (up to 10 days ahead). We use instagram_content_publish only to create the reel container with the user's video and caption and publish it to that account, when the user clicks Approve in the Publish dialog. We never post without the user's explicit action, and we do not edit or delete existing posts.

**instagram_basic**
After the user connects Instagram, we read the connected account's id, username and profile picture to show which account reels will be published to (on the Instagram page and in the Publish dialog), and to check the account is a professional account before publishing. We don't read the user's media, followers or messages.

## Reviewer test steps

1. Open https://&lt;domain&gt;/ and click **Sign in**; use the test login provided.
2. In the left menu, open **Account → Instagram** and click **Connect Instagram**. Choose **Continue with Instagram**, sign in with the test Instagram professional account, select it, and allow access.
3. The Instagram page shows the connected account (username and picture: instagram_basic).
4. Open **Library**, pick the finished reel, click **Publish → Now**. Check the caption and click **Approve**.
5. Within about a minute the reel appears on the Instagram account (instagram_content_publish). The post also shows as Published on the Instagram page.
6. Optional: **Publish → Schedule** a reel for a later time; it appears on the Instagram page's queue and posts at that time.
7. Disconnect from the Instagram page to remove the connection; data deletion is described at /data-deletion.

## Screencast script (about 2 minutes, English UI)

1. Landing page → Sign in (show the URL bar with the domain).
2. Account → Instagram → Connect Instagram → Meta login dialog → Continue with Instagram → select account → permissions screen → back to DYC Studio showing "Connected" with username/picture.
3. Library → a finished reel → Publish → Now → caption visible → Approve → "Published".
4. Switch to the Instagram app/web profile and show the new reel.
5. Back in DYC Studio: Instagram page lists the post; show Schedule briefly; show Disconnect.
