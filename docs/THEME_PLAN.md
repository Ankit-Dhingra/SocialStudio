# Theme plan: System, Light and Dark

**Status:** parked (decided 13 Dec 2026). Start only after the major launch work is done: domain, deploy, Razorpay live keys, Meta App Review.

**Goal:** every part of SocialStudio (landing, public pages, studio, admin) can show in Light or Dark, with **System** (follow the computer or phone setting) as the default.

**Estimate:** about 5–6 working days, including testing every screen in both modes.

---

## Where the code stands today

The whole project was built dark-only. Part of it already uses shared colour variables. The rest has colours typed straight into the CSS or the JSX.

| Area | Uses colour variables | Colours written directly | Effort |
|---|---|---|---|
| Admin (`admin/web/src/admin.css`) | ~150 uses | ~60 in CSS, 8 in JSX | Small: mostly variables already |
| Studio (`dashboard/src/styles/app.css`, `app/Studio.jsx`, pages) | ~670 uses across the site | ~270 in `app.css`, ~70 in `Studio.jsx` | The biggest part |
| Landing and public pages (`landing.css`, `public-pages.css`) | some | ~200 in `landing.css`, including 36 see-through white overlays | Medium, plus design work |
| Banner, Instagram, create-reel, sign-in | some | ~100 together | Small |

Counts were measured on 13 Dec 2026. Re-measure before starting.

---

## Plan, in three steps

### Step 1: named colours, with no visible change (about 2 days)
- Define one set of named colours, each with a dark value and a light value:
  - background, surface, raised surface;
  - text, dim text, faint text;
  - border, strong border, hover, pressed;
  - accent;
  - good, warning, bad;
  - shadow.
- Replace every directly written colour in the CSS and JSX with a named one.
- Turn the see-through white overlays (for example `rgba(255,255,255,.06)` for borders and hovers) into named colours. In light mode they become faint black.
- **Check:** the site looks exactly as it does today. This step takes out most of the risk.

### Step 2: light mode for the studio and admin (about 2 days)
- Fill in the light values.
- Add the **System / Light / Dark** switch:
  - a short script in `index.html` sets the theme before the page appears, so it never flashes the wrong mode;
  - it follows the system setting live, by listening for the computer or phone switching modes;
  - it sets `color-scheme`, so form controls and scrollbars match.
- Where the switch lives: **Preferences** in the studio, a small toggle in the admin sidebar, and later a toggle in the landing nav.
- Saving the choice:
  - on this device (simplest), in the browser's local storage;
  - optionally synced to the account through Preferences.
- Third-party parts:
  - Clerk sign-in boxes: the `appearance` object in `AuthShell.jsx` is dark-only today, so add a light version;
  - the Razorpay checkout colour.

### Step 3: the landing page (1–1½ days, decide first)
- The landing page relies on black: glows, spotlight cards, gradients and glass effects. A light version needs real design choices, because inverting the colours looks cheap.
- **Option A:** keep the landing and public pages dark-only. Many SaaS products do this. Light mode then lives only inside the app.
- **Option B:** design a proper light landing page: soft shadows in place of glows, lighter gradients, and a check of the demo reel frames on white.

### Testing (about 1 day)
- Every screen in Light and Dark, on desktop and phone sizes.
- Text contrast checks: normal text at least 4.5:1.
- Switch the system mode while the app is open and check it follows.

---

## Things that must **not** change colour
- Reel previews, thumbnails and the video player.
- The reel looks and themes: they are part of the video itself.
- Banner styles (Offer, Sale, Notice) and their gradients.
- Brand colours and the logo.

Only the interface around these changes. Exclude each one on purpose.

---

## Main challenges
1. **See-through white overlays.** They vanish on white and need light-mode versions.
2. **The landing page design** was made for black (see Step 3).
3. **Status colours** (amber/rose low credits, green Paid, red errors, the green Instagram capsule) are tuned for black. They need darker shades on white to stay readable.
4. **Shadows work the other way round.** On black, glows do the work. In light mode, cards need real shadows.
5. **Logos and icons**, such as the white logo tile with a black bolt, and images with dark backgrounds.
6. **Ongoing cost.** Every future screen has to be built and checked in both modes, and new colours must always use the named set.

---

## Rules once themes exist
- Never type a colour directly into CSS or JSX. Always use a named colour.
- Check every new screen in both modes before committing.
- Content colours (reels, banner styles, brand) are allowed to stay fixed. Mark them with a comment saying so.
