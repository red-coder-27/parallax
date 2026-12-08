# Troubleshooting Guide

Documented operational, Devvit CLI, and gameplay issues observed or guarded against in **PARALLAX**.

---

## 1. Devvit CLI OAuth Callback Returns HTTP 401 (`%3Fstate=...`)

**Symptom:** During first-time Reddit developer authentication / app registration, the browser redirects to `localhost:<port>/%3Fstate=...` and renders **HTTP 401**.

**Root Cause (Observed During Setup):** The question mark `?` before `state=` was URL-encoded into `%3F` in the path segment instead of acting as the query delimiter, causing the local CLI callback handler to reject the request even though OAuth/app registration completed.

**Fix / Action:**
1. Verify login state directly using `npx devvit whoami` or re-run `npm run login` if token saving was interrupted.
2. Check if the app was already created (`devvit.json` `"name": "parallax-daily"`) rather than re-registering duplicate apps.

---

## 2. `npx devvit playtest` Exits or Fails Prerelease Auth Check

**Symptom:** Running `npx devvit playtest parallax_daily_dev` reports `You must be logged in to upload a new app version.` or exits when invoked without an interactive TTY (`!process.stdin.isTTY`).

**Workaround (Verified Across `v0.0.1`–`v0.0.5`):** Use the non-interactive upload + install + logs pipeline:
```bash
npm run deploy
npx devvit install parallax_daily_dev parallax-daily@<version>
npx devvit logs parallax_daily_dev --show-timestamps
```

---

## 3. Opening `game.html` Directly Outside Reddit Fails with `400 postId is required`

**Symptom:** Fetching `/api/daily`, `/api/hint`, or `/api/submit` from a standalone local preview outside a Devvit post returns HTTP `400` (`"postId is required in Devvit context."`).

**Cause:** `src/server/routes/api.ts` enforces Devvit `context.postId` so Reddit post isolation and comment sharing (`POST /api/share-comment`) always bind to a real post.

**Action:** Always test interactive API persistence inside an installed Reddit post on `r/parallax_daily_dev`. For local math/service verification without Reddit, use `npm run test:unit` (which injects `createMemoryRedisStore()` and explicit test identities).

---

## 4. Camera Stuck in Dragging State or Unresponsive on Mobile Touch

**Diagnosis Checks in Source (`src/client/game/cameraInput.ts` & `useParallaxController.ts`):**
- Make sure `pointerdown` is hitting the `<canvas>` (check HUD overlays carry `pointer-events-none` on containers and `pointer-events-auto` only on interactive buttons).
- Verify `<canvas style={{ touchAction: 'none' }} />` and `overscroll-behavior-y: contain` in `index.css` are intact so mobile WebView scrolling does not steal vertical `pointermove` events.
- Trigger `blur` / tab switch or click `Reset`: `attachCanvasPointerHandlers` automatically runs `cancelPointerDrag()` on `pointercancel`, `lostpointercapture`, window `blur`, or `visibilitychange`.

---

## 5. `POST /api/submit` Returns `422 not_aligned` or `400 Puzzle date does not match`

- **`422 not_aligned`:** Client alignment tolerance check and server check normally match (`rmsThreshold: 0.036`), unless a puzzle definition changed or a request was handcrafted outside tolerance. Inspect `rmsError` and `maxError` returned in the `422` JSON body.
- **`400 Puzzle date does not match current UTC challenge.`:** Client opened before `00:00:00 UTC` rollover and attempted to submit/hint after UTC midnight. Refresh the post to load the new UTC day via `GET /api/daily`.

---

## 6. No Live `Share` Clipboard Dialog Appears in Iframe

**Cause:** Inside restricted Reddit mobile WebViews, `navigator.clipboard.writeText` may throw. `RevealPanel.tsx` automatically tries Devvit's `showShareSheet` first, falls back to `navigator.clipboard.writeText`, and if restricted displays the full formatted `shareText` string directly via `showToast(shareText)`.
