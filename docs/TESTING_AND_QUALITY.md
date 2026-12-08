# Testing & Quality Assurance

PARALLAX combines strict static type checking, linting, unit/integration testing, exhaustive mathematical puzzle validation, and CI automation.

---

## 1. Automated Verification Commands & Results

Executed cleanly in this repository (`Node.js` built-in test runner with `--experimental-strip-types`, zero third-party test frameworks):

| Check | Command | Latest Observed Result | What It Verifies |
| :--- | :--- | :--- | :--- |
| **Type Checking** | `npm run test:types` (`tsc --build`) | **Pass** | Compiles `shared`, `client`, `server`, `vite`, and `tests` project references (`strict: true`, `noUncheckedIndexedAccess: true`). |
| **Linting** | `npm run lint` (`eslint "src/**/*.{ts,tsx}"`) | **Pass** | Enforces `@eslint/js`, `typescript-eslint`, `react-hooks`, `react-refresh`, and `@typescript-eslint/no-floating-promises`. |
| **Unit & Integration** | `npm run test:unit` | **Pass (`35/35`, `7` suites)** | Full geometry, input state machine, puzzle catalog, schedule, scoring, and server security integration tests. |
| **Puzzle Math Gate** | `npm run validate:puzzles` | **Pass (`7/7` puzzles)** | Checks all 7 curated puzzles for `canonicalRMS=0.000000`, `startRMS >= 0.30`, `depthSpan >= 3.5`, and `0` grid false positives. |
| **Production Build** | `npm run build` (`vite build`) | **Pass** | Generates `dist/client/` (`splash.html`, `game.html`) and `dist/server/index.cjs`. |

---

## 2. Unit & Integration Test Inventory (`35` Tests Across `7` Suites)

Verified directly from `npm run test:unit`:

| Test File | Suites Covered | Test Count | Key Verified Assertions |
| :--- | :--- | :-: | :--- |
| `src/client/game/cameraInput.test.ts` | `Camera Input State Machine & Boundaries` | 6 | Horizontal/vertical/diagonal drag signs, `[-75, 75]` clamp & `[-180, 180)` wrap across pointer/key/stepper, multi-touch & secondary button rejection, `25` consecutive drag cycles with zero drift, `pointercancel`/`lostpointercapture` & throwing capture API cleanup, identical angular displacement across mobile/desktop viewports. |
| `src/server/server.test.ts` | `Server Daily Service & Security Boundary` | 7 | Spoiler withholding before solve, rejection of non-aligned poses (`422`), stale UTC dates (`400`), & malformed JSON (`400`), server-side hint persistence & penalty deduction, concurrent atomic lock idempotency (`Promise.all`) & leaderboard tie-breaker ordering, consecutive UTC streak increments & missed-day resets, guest verification without Redis mutation, near-miss rejection & all 3 hint penalties (`-75/-100/-150`). |
| `src/shared/geometry/geometry.test.ts` | Vector Math (`2`) · Camera & Wrapping (`4`) · Projection & Alignment (`3`) | 9 | Safe zero/NaN vector handling, orthogonal cross/dot products, `[-180, 180)` wrap & shortest arc, gimbal-lock prevention at `±75°`, orthonormal basis across extreme poses, crossing `±180°` seam, near-plane clipping guard, canonical unproject/reproject round-trip (`0` error), mobile vs desktop viewport alignment invariance. |
| `src/shared/puzzles/puzzles.test.ts` | Puzzle Catalog Validation (`10`) · Daily Schedule & Scoring (`3`) | 13 | Unique puzzle IDs & sequential numbering, exhaustive mathematical validation of all `7` puzzles individually, opposite-side mirror rejection, reachability & margin visibility across mobile viewports, deterministic UTC daily scheduling across dates, score formula + hint penalties, composite leaderboard encode/decode round-trip. |

---

## 3. Continuous Integration (`.github/workflows/ci.yaml`)

GitHub Actions triggers on `push` and `pull_request` targeting `main` using Node `24.18.0` (`npm ci`) with parallel jobs executing:
1. `npm run test:types`
2. `npm run lint`
3. `npm run test:unit`
4. `npm run build`

---

## 4. Honest Verification Gaps (Marked `UNVERIFIED`)

While all local automated build, type, lint, math, and mock-Redis server integration tests pass:
- **No End-to-End Browser Automation:** Playwright/Puppeteer browser tests are not installed in this repository.
- **v0.0.5 Physical Device & Live Reddit Desktop QA (`UNVERIFIED`):** Private upload `v0.0.5` on `r/parallax_daily_dev` has not yet undergone a live browser & physical mobile touchscreen verification pass after the v0.0.5 responsive/input updates.
- **Internal Webhook Runtime Coverage:** `src/server/routes/menu.ts`, `triggers.ts`, and `scheduler.ts` compile cleanly via Vite/`tsc`, but do not have dedicated unit test files in `src/server/server.test.ts`.
