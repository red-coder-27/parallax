# Product Specification

This document defines the functional requirements, non-functional requirements, user stories, and platform constraints derived directly from the **PARALLAX** codebase (`src/` and `devvit.json`).

---

## 1. Product Scope

### In Scope (Implemented)
1. **Inline Feed Launch Card (`splash.html` / `splash.tsx`):** Lightweight entry card embedded directly in a subreddit feed showing the current UTC day number, difficulty, daily solver count, solved status pill, and one-tap launch into the expanded puzzle canvas.
2. **Interactive 3D Perspective Discovery (`game.html` / `game.tsx`):** Full-viewport interactive HTML5 Canvas 2D sculpture inspector supporting pointer/touch drag with momentum, keyboard arrows/`WASD` + `Shift` fine trim, and on-screen precision step buttons.
3. **Deterministic Feedback & Progressive Hints:** Real-time Alignment Resonance percentage ring, optional Ghost View wireframe toggle, centroid filament guides above `0.64` alignment, and a 3-tier hint system persisted on the server.
4. **Daily Competition & Collaborative Art:** Server-verified `100–1000` scoring, UTC daily leaderboard (top 20 + user rank), consecutive-day UTC streaks with 7-day history, and **THE DAILY CANVAS** (`36` shared mosaic facets).
5. **Social Thread Integration:** Optional Reddit thread comment submission displaying a spoiler-free summary, daily tile slot, streak, and user note.
6. **Practice Replay:** Unlimited post-completion replays that reset the local canvas pose and let players test hints without altering official server records.

### Out of Scope (Not Implemented)
- Arbitrary user-generated 3D puzzle upload in-game.
- Real-time multiplayer co-op camera sharing.
- Sound effects or background audio synthesis.
- External OAuth or off-Reddit user accounts.

---

## 2. Core User Stories

| ID | As a... | I want to... | So that... | Verified Implementation |
| :--- | :--- | :--- | :--- | :--- |
| **US-01** | Reddit feed reader | See today's puzzle difficulty and solver count right on the post card | I know what challenge is live before expanding | `src/client/splash.tsx` (`GET /api/daily`) |
| **US-02** | Mobile or desktop player | Orbit and tilt a sculptural cluster smoothly with touch or mouse/keyboard | I can explore perspective angles comfortably without zoom confusion | `src/client/game/cameraInput.ts`, `useParallaxController.ts` |
| **US-03** | Stuck player | Unlock directional hints step by step rather than getting spoiled immediately | I keep agency while accepting transparent point deductions (`-75`, `-100`, `-150`) | `POST /api/hint`, `src/client/game.tsx` |
| **US-04** | Competitive player | Have my solve checked independently by the server | Leaderboard ranks and streaks are fair and cheat-resistant | `POST /api/submit`, `src/server/core/dailyService.ts` |
| **US-05** | Community contributor | Unlock a permanent numbered tile in today's mosaic when I solve | My solve contributes visibly to a shared subreddit artifact | `DailyCanvasPanel.tsx`, `keys.canvasTiles` |
| **US-06** | Completed player | Replay today's puzzle for fun or inspect the sculpture from other angles | I can admire the 3D illusion without risking my official score | `replayPuzzle`, `inspectSolvedSculpture` in `useParallaxController.ts` |
| **US-07** | Subreddit moderator / community | Automatically receive a new daily interactive post at UTC midnight and via menu action | Daily engagement continues cleanly every day | `scheduler.ts`, `triggers.ts`, `menu.ts`, `devvit.json` |

---

## 3. Functional Requirements

| Req ID | Requirement | Source Verification |
| :--- | :--- | :--- |
| **FR-01** | Today's puzzle MUST be determined strictly from server UTC date (`formatUtcDateKey()`), never client browser clock. | `src/shared/puzzles/schedule.ts`, `src/server/core/dailyService.ts` |
| **FR-02** | Before verified completion, server payloads MUST withhold `title`, `description`, `discussionPrompt`, and `solutionPose`. | `PublicPuzzleMeta` vs `RevealedPuzzleInfo` in `src/shared/api.ts` |
| **FR-03** | Alignment evaluation MUST compute normalized projection RMS and max-vertex error across all visible fragment landmarks, requiring `visibleRatio === 1`. | `evaluateAlignment` in `src/shared/geometry/alignment.ts` |
| **FR-04** | Submitting an unaligned pose or stale `dateKey` MUST be rejected (`422 not_aligned` or `400`). | `submitCompletion` in `src/server/core/dailyService.ts` |
| **FR-05** | Each authenticated `userId` MUST earn at most one official completion, one leaderboard entry, one streak increment, and one Daily Canvas slot per UTC date. | Atomic `NX` key `parallax:v1:lock:${dateKey}:${userId}` |
| **FR-06** | Official hint penalties MUST be read from Redis state saved by `POST /api/hint`, ignoring client-supplied hint claims. | `loadHints` inside `submitCompletion` (`dailyService.ts:502`) |
| **FR-07** | Every puzzle in `PUZZLE_CATALOG` MUST pass canonical alignment, start-pose mystery (`rmsError >= 0.3`), depth span (`>= 3.5`), reachability within `[-75°, 75°]`, and zero grid false positives. | `validatePuzzleDefinition` in `src/shared/puzzles/validation.ts` |
| **FR-08** | Practice Replay hints and pose resets MUST stay client-local when `officialCompleted` is true and MUST NOT emit `POST /api/hint` or `POST /api/submit`. | `requestHint` & `attemptServerSubmit` in `useParallaxController.ts` |

---

## 4. Non-Functional Requirements

| Category | Requirement & Mechanism |
| :--- | :--- |
| **Frame Responsiveness** | Camera drags update mutable controller state and render on `requestAnimationFrame` only while `dirtyRef` or motion animations are active; React UI HUD sync is throttled to `66 ms` (`~15 Hz`) to prevent React reconciliation overhead during 60 fps drags. |
| **Viewport Neutrality** | Projection uses `scale = min(width, height) * 0.43` centered at `(width/2, height/2)` so alignment tolerances (`rmsThreshold: 0.036`) behave identically on `375x667` mobile portrait and `1280x720` desktop canvases. |
| **Strict Type Safety** | TypeScript 6.0.3 compiles client and shared packages with `strict: true`, `noUncheckedIndexedAccess: true`, and `exactOptionalPropertyTypes: true` (`npm run test:types`); ESLint enforces `@typescript-eslint/no-floating-promises`. |
| **Platform Compliance** | Exclusively imports `@devvit/web/client`, `@devvit/web/server`, `@devvit/web/shared`, and `@devvit/start/vite`. Zero inline `<script>` tags, zero external databases, zero `window.alert`/`window.location`. |
| **Accessibility** | Honors `prefers-reduced-motion: reduce`, exposes `aria-label` on canvas/controls, uses `role="dialog"`, `role="tablist"`, `role="grid"`, and disables limit-reached tilt step buttons (`±75°`). |
