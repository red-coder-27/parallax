# Data Model

All domain structures across **PARALLAX** are defined using readonly TypeScript `type` aliases in `src/shared/`. There is no SQL database; structured records serialize directly to JSON over HTTPS (`/api/*`) and into Redis (`src/server/core/dailyService.ts`).

---

## 1. Geometry & 3D Puzzle Models

Sources: `src/shared/geometry/types.ts`, `src/shared/puzzles/types.ts`

### Spatial Primitives
- **`Vec2`:** `{ readonly x: number; readonly y: number }` — Either canonical view-plane NDC or Canvas 2D pixels.
- **`Vec3`:** `{ readonly x: number; readonly y: number; readonly z: number }` — World space (`+X` right, `+Y` up, `+Z` toward viewer at yaw `0`, pitch `0`).
- **`CameraPose`:** `{ readonly yawDeg: number; readonly pitchDeg: number; readonly radius: number }` — Spherical orbit coordinates centered on `(0, 0, 0)`. `yawDeg ∈ [-180, 180)`, `pitchDeg ∈ [-75, 75]`.
- **`CameraBasis`:** `{ eye, target, forward, right, up, pose }` — Derived orthonormal camera frame.
- **`ProjectionConfig`:** `{ readonly fovDeg: number; readonly near: number }` (defaults `42`, `0.25`).
- **`AlignmentTolerance`:** `{ readonly rmsThreshold: number; readonly maxVertexThreshold: number }` (defaults `0.036`, `0.068`).

### Sculpture Definitions
- **`BlueprintFragment`:** Puzzle authoring unit containing `id`, `label`, `tone` (`'primary' | 'secondary' | 'accent' | 'highlight'`), normalized `vertices: readonly Vec2[]`, `depthOffset`, `thickness`, and `layerOrder`.
- **`Fragment3D`:** Instantiated world-space prism sent to the client containing `frontVertices: readonly Vec3[]`, `backVertices: readonly Vec3[]`, `centroid: Vec3`, and canonical `targetVertices: readonly Vec2[]`.
- **`PuzzleDefinition`:** Server-side catalog record adding `title`, `category`, `difficulty`, `description`, `discussionPrompt`, `accentHex`, `revealStyle`, `solutionPose`, `startPose`, `projection`, `tolerance`, and `fragments`.

---

## 2. Public vs. Spoiler-Protected API DTOs

Source: `src/shared/api.ts`

| Type | Sent Before Solving? | Fields / Purpose |
| :--- | :---: | :--- |
| **`PublicPuzzleMeta`** | Yes | `id`, `number`, `category`, `difficulty`, `accentHex`, `revealStyle`, `startPose`, `projection`, `tolerance` |
| **`RevealedPuzzleInfo`** | **No (`null` until solved)** | `title`, `description`, `discussionPrompt`, `solutionPose` |
| **`HintState`** | Yes | `{ directionUsed: boolean, elevationUsed: boolean, ghostBoostUsed: boolean }` |
| **`ScoreBreakdown`** | Only after solve | `{ basePoints, accuracyBonus, efficiencyBonus, hintPenalty, totalScore, hintsUsedCount }` |
| **`CompletionRecord`** | Only after solve | `dateKey`, `puzzleId`, `username`, `scoreBreakdown`, `elapsedSeconds`, `adjustmentCount`, `hints`, `solvedAtIso`, `tileSlot` (`0..35` or `null`) |
| **`PlayerStats`** | Yes | `currentStreak`, `bestStreak`, `totalSolved`, `bestScore`, `lastSolvedDateKey`, `recentHistory` (capped at `7` latest UTC entries) |
| **`LeaderboardEntry`** | Yes | `rank`, `username`, `totalScore`, `elapsedSeconds`, `hintsUsedCount`, `isCurrentUser` |
| **`DailyCanvasState`** | Yes | `dateKey`, `totalSlots` (`36`), `contributorCount`, `accentHex`, `tiles: DailyCanvasTile[]`, `userTileSlot` |

---

## 3. Data Flow Diagram (Entity Relationships)

```mermaid
erDiagram
    PUZZLE_DEFINITION ||--|{ BLUEPRINT_FRAGMENT : defines
    PUZZLE_DEFINITION ||--o{ COMPLETION_RECORD : "verified against"
    USER ||--o| HINT_STATE : "unlocks per UTC day"
    USER ||--o| COMPLETION_RECORD : "earns once per UTC day"
    USER ||--o| PLAYER_STATS : owns
    DAILY_CANVAS ||--o{ DAILY_CANVAS_TILE : "holds up to 36"
    COMPLETION_RECORD ||--o| DAILY_CANVAS_TILE : "claims slot"
```

---

## 4. Boundary Clamping & Sanitization Rules

Implemented in `src/server/core/dailyService.ts` and `src/shared/geometry/camera.ts`:
- `yawDeg` / `pitchDeg` validated via `Number.isFinite` and normalized with `sanitizePose()` (`wrapAngleDeg`, `clampPitchDeg`, fixed server `radius = puzzle.solutionPose.radius`).
- `adjustmentCount` clamped to `[1, 10_000]` integer.
- `elapsedSeconds` clamped to `[1, 9999]` integer.
- Reddit thread share note trimmed and sliced to `280` characters in `buildShareCommentText` (`RevealPanel.tsx` input uses `maxLength={240}`).
