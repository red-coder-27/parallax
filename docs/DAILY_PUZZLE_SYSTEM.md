# Daily Puzzle System

PARALLAX rotates one deterministic puzzle globally each UTC calendar day (`src/shared/puzzles/`), ensuring every Reddit user in every post solves the exact same challenge without client-clock drift or unvalidated procedural geometry.

---

## 1. UTC Daily Schedule (`src/shared/puzzles/schedule.ts`)

- **Epoch Anchor:** `DAILY_EPOCH_UTC = '2026-12-01'` represents **Day #1** (`dayNumber = 1`).
- **UTC Key Formatting (`formatUtcDateKey`):** Always formats `YYYY-MM-DD` using `getUTCFullYear()`, `getUTCMonth()`, and `getUTCDate()`.
- **Strict Calendar Parsing (`parseUtcDateKey`):** Validates regex `^\d{4}-\d{2}-\d{2}$` and round-trips `Date.UTC` fields so impossible calendar dates like `2026-02-30` return `null`.
- **Day Selection (`getDailyPuzzleForDateKey`):**
  1. Computes non-negative day offset `dayNumber = max(0, floor((targetMs - epochMs) / 86_400_000))`.
  2. Selects catalog index modulo catalog length (`((dayNumber % 7) + 7) % 7`).
  3. Returns `{ dayNumber: dayNumber + 1, puzzle }`.
- **Client Clock Guard:** The client **never** selects the daily puzzle using browser time. `GET /api/daily` resolves today's puzzle purely on the server and sends `dateKey`, `dayNumber`, and `nextResetAtMs` down to the UI.

---

## 2. Automated Mathematical Validation (`validation.ts` & `tools/validate-puzzles.ts`)

Every puzzle added to `PUZZLE_CATALOG` must pass six mathematical invariant checks executed both by `npm run validate:puzzles` and `src/shared/puzzles/puzzles.test.ts`:

| Check | Requirement / Gate | Reason |
| :--- | :--- | :--- |
| **1. Geometry Sanity** | `fragments.length >= 4`; every polygon `>= 3` finite vertices inside `[-0.88, 0.88]`; `polygonSignedArea2D >= 1e-4`. | Prevents clipped/off-screen edges on `375px` mobile viewports and degenerate zero-area shards. |
| **2. True 3D Depth Dispersion** | `depthSpan = max(depthOffset) - min(depthOffset) >= 3.5`. | Forces genuine multi-plane depth separation rather than a flat floating sticker. |
| **3. Canonical Solvability** | `evaluateAlignment(solutionPose).isAligned === true`. | Verifies exact solution pose locks within tolerance (`canonicalRMS = 0.000000` on all 7 curated puzzles). |
| **4. Start-Pose Mystery** | `!startResult.isAligned` and `startResult.rmsError >= 0.30`. | Prevents puzzles from accidentally launching nearly solved. |
| **5. Control Reachability** | Both `solutionPose.pitchDeg` and `startPose.pitchDeg` lie cleanly within `[-75°, 75°]`; directional hint at `startPose` is non-neutral. | Guarantees players can steer cleanly from start to solution without hitting pitch clamps. |
| **6. Uniqueness Grid Scan** | Scans `yaw ∈ [-180, 180)` step `12°`, `pitch ∈ [-75, 75]` step `15°` outside a `12° × 15°` neighborhood around `solutionPose`: **must find `0` false positives**. | Eliminates accidental symmetric/opposite-side false solutions anywhere on the orbit sphere. |

---

## 3. Verified Validation Output (`npm run validate:puzzles`)

All `7` puzzles in `src/shared/puzzles/catalog.ts` pass every check:

| # | Puzzle ID | Title | Fragments | Canonical RMS | Start RMS | Depth Span | False Positives |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :-: |
| 1 | `penrose-tribar` | The Penrose Tribar | 6 | `0.000000` | `0.826` | `5.70` | `0` |
| 2 | `impossible-cube` | The Impossible Cube | 7 | `0.000000` | `0.586` | `5.70` | `0` |
| 3 | `celestial-astrolabe` | Celestial Astrolabe | 7 | `0.000000` | `0.621` | `5.80` | `0` |
| 4 | `chronos-hourglass` | Chronos Hourglass | 6 | `0.000000` | `0.769` | `5.80` | `0` |
| 5 | `origami-crane` | Origami Crane | 7 | `0.000000` | `0.651` | `5.80` | `0` |
| 6 | `beacon-spire` | Beacon Spire | 7 | `0.000000` | `0.697` | `5.70` | `0` |
| 7 | `escher-stair` | Escher Stair | 8 | `0.000000` | `0.700` | `5.70` | `0` |

See [CONTRIBUTING.md](CONTRIBUTING.md) for instructions on authoring and validating new puzzles.
