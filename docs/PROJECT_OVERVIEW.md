# Project Overview

**PARALLAX** (*"Reality is a matter of perspective."*) is a daily 3D spatial perspective puzzle game engineered natively for **Reddit** on the **Devvit Web** interactive post platform (`parallax-daily`).

---

## 1. Executive Summary

Each UTC day, PARALLAX presents every player in a subreddit post with the exact same suspended 3D sculpture of geometric prism fragments (`fragments`). From the puzzle's starting viewpoint, those fragments look scattered and unrelated. By orbiting horizontally and tilting vertically around the sculpture inside the Reddit post iframe, players hunt for the single vantage point where depth foreshortening collapses and all fragments snap together into a hidden impossible object, celestial instrument, origami silhouette, or architectural motif.

Rather than relying on WebGL frameworks or client-trusted timers and scores, PARALLAX runs a deterministic **custom TypeScript 3D projection and alignment engine** (`src/shared/`) on both the Canvas 2D client (`src/client/`) and the Hono serverless backend (`src/server/`). Completing the puzzle unlocks the sculpture's secret identity, posts an optional spoiler-free comment to the Reddit thread, updates streaks and daily rankings, and illuminates a verified tile in **THE DAILY CANVAS** — a 36-facet collaborative community mosaic stored in Devvit Redis.

---

## 2. Problem & Core Insight

### The Problem with Traditional Browser Puzzles in Social Feeds
1. **Slow Heavy Runtimes:** Heavy WebGL engines (Three.js / Unity / Phaser) increase bundle weight inside mobile Reddit WebViews and introduce initialization latency in feed cards.
2. **Client-Side Cheating & Spoiler Leaks:** Games that embed solution titles or validate completion purely in browser JavaScript expose answers in network payloads or allow forged score requests.
3. **3-DOF Mobile Frustration:** Free 3D cameras with zoom/pan/roll create "lost in empty space" disorientation on `375px` touchscreens.

### The PARALLAX Insight
1. **Constrained 2-DOF Spherical Inspection:** Fixing camera radius (`radius = 10`) and constraining rotation to horizontal **Orbit** (`yawDeg`, wrapping `[-180°, 180°)`) and vertical **Tilt** (`pitchDeg`, clamped `[-75°, 75°]`) guarantees the sculpture stays framed and discoverable on single-finger touch and desktop drag alike.
2. **Perspective Ray-Extruded Prisms:** Every fragment is constructed mathematically by unprojecting canonical 2D target polygon vertices at staggered depths (`depthSpan >= 3.5` world units) along the solution camera's viewing rays (`buildFragment3D` in `src/shared/geometry/projection.ts`). When the camera matches the hidden `solutionPose`, side walls shrink to zero projected area and the front faces lock flush into the blueprint silhouette.
3. **Shared Deterministic Engine:** Running identical TypeScript geometry code (`evaluateAlignment`) on the server guarantees that **no client can forge a completion score or reveal hidden metadata without sending a mathematically valid camera pose**.

---

## 3. Target Audience & Reddit Context

| Segment | Why PARALLAX Fits |
| :--- | :--- |
| **Daily Puzzle Habit Players** | One global UTC puzzle per day, zero repeat-clutter, transparent `100–1000` scoring, streaks, and `nextResetAtMs` countdown. |
| **Reddit Community Participants** | Plays directly inside Reddit posts via Devvit Web inline splash + expanded iframe; shares verified summaries directly as Reddit user comments (`POST /api/share-comment`). |
| **Visual / Spatial Thinkers** | Pure geometric discovery without trivia prerequisites, language barriers (except short reveal flavor text), or twitch reflexes. |

---

## 4. Feature Implementation Matrix

Every capability in PARALLAX is categorized strictly against verified source files and test runs:

| Feature / Subsystem | Status | Code Evidence | Notes & Verification |
| :--- | :--- | :--- | :--- |
| **Spherical 2-DOF Camera & Math** | `IMPLEMENTED` | `src/shared/geometry/vec3.ts`, `camera.ts` | Tested in `geometry.test.ts` (7 tests pass). |
| **Ray-Extruded 3D Prism Projection** | `IMPLEMENTED` | `src/shared/geometry/projection.ts` | Tested in `geometry.test.ts` & `validate-puzzles.ts`. |
| **Normalized RMS Alignment Metric** | `IMPLEMENTED` | `src/shared/geometry/alignment.ts` | Verified identical across client and server. |
| **Canvas 2D Renderer, Ghost View & Resonance** | `IMPLEMENTED` | `src/client/rendering/renderer.ts` | Supports painter's sort, filaments, `revealStyle` seam flash, `prefers-reduced-motion`. |
| **Pointer Drag, Inertia, Keyboard & Stepper Controls** | `IMPLEMENTED` | `src/client/game/cameraInput.ts` | Tested in `cameraInput.test.ts` (6 tests pass). Live mobile `v0.0.5` touch QA is **UNVERIFIED**. |
| **7 Handcrafted Daily Puzzles & Validator** | `IMPLEMENTED` | `src/shared/puzzles/catalog.ts`, `validation.ts` | `7/7` puzzles pass `validate-puzzles.ts` with `canonicalRMS=0.000000`, `falsePositives=0`. |
| **UTC Daily Schedule Rotation** | `IMPLEMENTED` | `src/shared/puzzles/schedule.ts` | Cycles `PUZZLE_CATALOG` modulo day index from `DAILY_EPOCH_UTC` (`2026-12-01`). |
| **Progressive 3-Tier Hints (Server-Recorded)** | `IMPLEMENTED` | `src/server/core/dailyService.ts`, `src/client/game.tsx` | Penalties `75 / 100 / 150` persisted in Redis before completion; cue deadband `3.5°`. |
| **Server-Authoritative Completion & Scoring** | `IMPLEMENTED` | `src/server/routes/api.ts`, `dailyService.ts`, `scoring.ts` | Tested in `server.test.ts` (7 tests pass). |
| **Atomic Idempotency & Solve Lock** | `IMPLEMENTED` | `src/server/core/dailyService.ts` | `NX` lock + bounded retry prevents duplicate solves, canvas tiles, or streak inflation. |
| **The Daily Canvas (36-Facet Mosaic)** | `IMPLEMENTED` | `src/server/core/dailyService.ts`, `src/client/components/DailyCanvasPanel.tsx` | Atomic `incrBy` + `hSetNX` claim slots `0–35`; overflow tracked as resonance count. |
| **Daily Leaderboard & Personal Streaks** | `IMPLEMENTED` | `src/server/core/dailyService.ts`, `LeaderboardPanel.tsx`, `StatsPanel.tsx` | Composite score tie-breaker; top 20 entries returned with rank lookup and 7-day history. |
| **Practice Replay Mode** | `IMPLEMENTED` | `src/client/game/useParallaxController.ts`, `src/client/game.tsx` | Client-local practice loop after solving; official score/Redis records never overwritten. |
| **Inline Splash Screen** | `IMPLEMENTED` | `src/client/splash.tsx`, `splash.html` | Fetches live `GET /api/daily` summary; opens expanded `game` entrypoint via `requestExpandedMode`. |
| **Reddit Comment Result Sharing** | `IMPLEMENTED` | `src/server/routes/api.ts`, `src/client/components/RevealPanel.tsx` | `POST /api/share-comment` submits verified spoiler-free Markdown comment via `runAs: 'USER'`. |
| **Auto Post Creation (Menu, Install, Cron)** | `IMPLEMENTED` | `src/server/routes/menu.ts`, `triggers.ts`, `scheduler.ts` | Registered in `devvit.json` (`0 0 * * *` cron). Automated unit coverage for these 3 route wrappers is **UNVERIFIED**. |
| **Guest / Logged-Out Verification** | `PARTIALLY IMPLEMENTED` | `src/server/core/dailyService.ts` | Verifies pose & renders reveal locally, but intentionally withholds leaderboard rank, streaks, canvas slot claiming, and comment posting. |
| **Desktop & Mobile Touch QA (`v0.0.5`)** | `UNVERIFIED` | `r/parallax_daily_dev` private deploy `v0.0.5` | Code changes and unit tests pass locally; live physical smartphone touch and browser visual verification on `v0.0.5` have not yet been executed. |
| **Expanded Puzzle Pack (>7 Puzzles) & Custom Audio** | `PLANNED` | `src/shared/puzzles/catalog.ts` | Currently cycles 7 curated puzzles modulo `PUZZLE_CATALOG.length`; no Web Audio synthesis exists yet. |

---

## 5. Architecture & Codebase Map

```text
PARALLAX/
├── devvit.json                     # Devvit Web manifest, entrypoints, permissions, cron & triggers
├── package.json                    # Scripts, React 19 / Hono / Devvit dependencies, Node >=24
├── tools/
│   ├── validate-puzzles.ts         # CLI mathematical puzzle validator
│   └── tsconfig.*.json             # Composite TypeScript strict build references
└── src/
    ├── shared/                     # Runs identically in browser & serverless Node
    │   ├── api.ts                  # Request/response contract types
    │   ├── geometry/               # vec3, camera, projection, alignment, geometry.test.ts
    │   └── puzzles/                # types, catalog (7 puzzles), schedule, scoring, validation, puzzles.test.ts
    ├── client/                     # Runs inside Reddit post iframe (Vite bundle)
    │   ├── splash.html / splash.tsx
    │   ├── game.html / game.tsx
    │   ├── index.css               # Design tokens & reduced-motion / overscroll rules
    │   ├── game/                   # cameraInput.ts, cameraInput.test.ts, useParallaxController.ts
    │   ├── rendering/              # renderer.ts (Canvas 2D prism engine)
    │   └── components/             # DailyCanvasPanel, HelpModal, LeaderboardPanel, RevealPanel, StatsPanel
    └── server/                     # Serverless Hono app on Devvit Node
        ├── index.ts                # Route mounting (/api, /internal)
        ├── core/                   # storage.ts, post.ts, dailyService.ts
        ├── routes/                 # api.ts, menu.ts, triggers.ts, scheduler.ts
        └── server.test.ts          # Integration tests with in-memory RedisStore
```

For architectural diagrams and deep dives, continue to [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md).
