# Reddit & Devvit Platform Integration

PARALLAX is built exclusively on the **Devvit Web** platform (`@devvit/web/client`, `@devvit/web/server`, `@devvit/web/shared`, `@devvit/start/vite`) version `0.15.4` — using zero legacy `@devvit/public-api` Blocks components.

---

## 1. Devvit Manifest Breakdown (`devvit.json`)

```json
{
  "name": "parallax-daily",
  "permissions": {
    "redis": true,
    "reddit": { "asUser": ["SUBMIT_COMMENT"] }
  },
  "post": {
    "dir": "dist/client",
    "entrypoints": {
      "default": { "inline": true, "entry": "splash.html" },
      "game": { "entry": "game.html" }
    }
  },
  "server": { "dir": "dist/server", "entry": "index.cjs" },
  "menu": { "items": [{ "label": "Create PARALLAX Daily Post", "location": "subreddit", "forUserType": "moderator", "endpoint": "/internal/menu/post-create" }] },
  "triggers": { "onAppInstall": "/internal/triggers/on-app-install" },
  "scheduler": { "tasks": { "daily-puzzle-post": { "cron": "0 0 * * *", "endpoint": "/internal/scheduler/daily-post" } } },
  "dev": { "subreddit": "parallax_daily_dev" }
}
```

---

## 2. Platform Hooks & Interactive Surfaces

### Inline Feed Splash → Expanded Game Mode
- Reddit renders `splash.html` inline directly inside the feed card (`inline: true`).
- Clicking the primary button triggers `requestExpandedMode(e.nativeEvent, 'game')` imported from `@devvit/web/client`, expanding smoothly into `game.html`.

### Daily Post Creation (`src/server/core/post.ts`)
- Submits custom post via `reddit.submitCustomPost({ title: "PARALLAX #N — YYYY-MM-DD (Difficulty)", entry: "default" })` from three entry paths:
  1. **Install Trigger (`/internal/triggers/on-app-install`):** Seeds an initial puzzle post immediately upon installing the app to a subreddit.
  2. **Moderator Menu (`/internal/menu/post-create`):** Allows subreddit moderators to create today's post manually and navigates directly to the new thread (`{ navigateTo }`).
  3. **UTC Midnight Scheduler (`/internal/scheduler/daily-post`):** Runs daily on `0 0 * * *`, guarded by `redis.set("parallax:v1:daily_post_created:" + dateKey, "1", { nx: true })` to prevent duplicate automated posts.

### Native Client Feedback & Sharing
- `showShareSheet` + `showToast` from `@devvit/web/client` power native share actions in `RevealPanel.tsx`, with `navigator.clipboard.writeText` fallback inside standalone previews and `showToast` notification feedback.
- `POST /api/share-comment` invokes `reddit.submitComment({ id: postId, text, runAs: 'USER' })` using the explicit `SUBMIT_COMMENT` `asUser` permission in `devvit.json`, letting solvers post their spoiler-free score card and optional `note` directly under the post.

---

## 3. Private Development Subreddit Status

- **App Name:** `parallax-daily`
- **Development Subreddit (`devvit.json`):** `r/parallax_daily_dev`
- **Uploaded Private Development Version:** `0.0.5` (private dev upload; **not** publicly published via `devvit publish`).
- **Scheduled Cron & Menu Hooks Note:** Unit tests verify `dailyService` (`server.test.ts`), while `menu.ts`, `triggers.ts`, and live UTC `0 0 * * *` scheduler triggering on Reddit remain verified only via TypeScript build/bundle compilation and prior subreddit installation checks (`onAppInstall`/menu). Live automated overnight execution of `daily-post` cron at UTC midnight is **UNVERIFIED**.
