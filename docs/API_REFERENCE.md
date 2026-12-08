# API Reference

All routes are served by the Hono server entrypoint (`src/server/index.ts`). Player routes under `/api/*` accept and emit JSON; Devvit lifecycle hooks live under `/internal/*`.

---

## 1. Public / Player Endpoints (`/api`)

Source: `src/server/routes/api.ts`

### `GET /api/daily`
Loads the active UTC puzzle (`fragments` + `PublicPuzzleMeta`), player hint state, prior completion (if solved), leaderboard top 20, player stats, and 36-tile Daily Canvas state.

- **Auth:** Optional (`userId` missing → guest mode with `authenticated: false`, `username: "guest"`).
- **Requires:** Devvit `context.postId` (returns `400` if called outside post context).
- **Responses:**
  - `200 OK` → `DailyInitResponse` (`revealed` is `null` if unsolved)
  - `400 Bad Request` → `{ status: "error", message: "postId is required in Devvit context." }`
  - `500 Internal Server Error` → `{ status: "error", message: "Failed to load daily challenge." }`

---

### `POST /api/hint`
Computes directional hint cues (`left/right/aligned`, `up/down/aligned`, degree deltas with `3.5°` deadband) for the player's current pose and persists hint penalty flags in Redis for authenticated unsolved players.

- **Request Body (`HintRequest`):**
  ```json
  {
    "dateKey": "2026-12-08",
    "hintLevel": 1,
    "yawDeg": -40.5,
    "pitchDeg": 12.0
  }
  ```
- **Validation:**
  - `dateKey` must match current server UTC `formatUtcDateKey()`.
  - `hintLevel` must be `1` (Orbit, `-75`), `2` (Tilt, `-100`), or `3` (Ghost Boost, `-150`).
  - `yawDeg` and `pitchDeg` must be finite numbers.
- **Responses:**
  - `200 OK` → `HintResponse` (`hints`, `cue`, `ghostBoostAuthorized`)
  - `400 Bad Request` → `{ status: "error", message: "..." }` (`postId` missing, malformed JSON, wrong `dateKey`, invalid `hintLevel`, or non-finite coordinates)
  - `500 Internal Server Error` → `{ status: "error", message: "Failed to process hint request." }`

---

### `POST /api/submit`
Independently re-projects today's puzzle geometry at `(yawDeg, pitchDeg)` on the server, checks `evaluateAlignment`, computes `calculateScore` from server-recorded hints, enforces one-completion-per-day idempotency, and updates streaks, leaderboard, and THE DAILY CANVAS.

- **Request Body (`SubmitRequest`):**
  ```json
  {
    "dateKey": "2026-12-08",
    "yawDeg": 36.1,
    "pitchDeg": 17.8,
    "adjustmentCount": 14,
    "elapsedSeconds": 42
  }
  ```
- **Responses:**
  - `200 OK` → `SubmitSuccessResponse` (`status: "solved"`, `alreadyCompleted`, `completion`, `revealed`, `rank`, `totalPlayers`, `stats`, `leaderboard`, `dailyCanvas`)
  - `422 Unprocessable Entity` → `SubmitRejectedResponse`:
    ```json
    {
      "status": "not_aligned",
      "alignmentScore": 0.412,
      "rmsError": 0.378,
      "maxError": 0.612
    }
    ```
  - `400 Bad Request` → `{ status: "error", message: "..." }` (`postId` missing, malformed JSON, stale `dateKey`, non-finite telemetry, or concurrent duplicate lock wait timeout)
  - `500 Internal Server Error` → `{ status: "error", message: "Failed to verify submission." }`

---

### `POST /api/share-comment`
Posts a verified, spoiler-free Reddit comment on the active post thread on behalf of the authenticated Redditor (`runAs: 'USER'`).

- **Request Body (`ShareCommentRequest`):**
  ```json
  {
    "dateKey": "2026-12-08",
    "note": "Optional spoiler-free note (max 280 chars rendered)"
  }
  ```
- **Preconditions:**
  - Must have both `context.postId` and `context.userId` (`401 Unauthorized` otherwise).
  - `dateKey` must match current UTC date (`400 Bad Request` otherwise).
  - Completion key `parallax:v1:completion:${dateKey}:${userId}` must already exist in Redis (`403 Forbidden` otherwise).
- **Responses:**
  - `200 OK` → `{ status: "posted", commentUrl?: string }`
  - `401` / `400` / `403` / `500` → `{ status: "error", message: "..." }`

---

## 2. Internal Devvit Lifecycle Endpoints (`/internal`)

Registered in `devvit.json` and mounted in `src/server/index.ts`.

| Method & Path | Trigger / Source | Behavior & Response |
| :--- | :--- | :--- |
| `POST /internal/menu/post-create` | Subreddit moderator menu (`"Create PARALLAX Daily Post"`) | Calls `createDailyPost()`. Returns `200` `{ navigateTo }` or `400` `{ showToast }`. |
| `POST /internal/triggers/on-app-install` | Devvit `onAppInstall` trigger | Calls `createDailyPost()` using `OnAppInstallRequest`. Returns `200` or `400` `TriggerResponse`. |
| `POST /internal/scheduler/daily-post` | Cron schedule `0 0 * * *` (`daily-puzzle-post`) | Acquires `SET parallax:v1:daily_post_created:${dateKey} 1 NX`. If already set, returns `200` `{ status: "skipped", dateKey }`; otherwise creates post and returns `200` `{ status: "ok", dateKey, subreddit, postId }` or `500`. |
