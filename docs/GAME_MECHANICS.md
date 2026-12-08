# Game Mechanics

This document specifies every player-facing rule, camera behavior, feedback system, and state transition enforced by `src/shared/geometry/`, `src/client/game/`, `src/client/rendering/`, and `src/server/core/dailyService.ts`.

---

## 1. Spherical 2-DOF Camera Model

Source: `src/shared/geometry/camera.ts`

PARALLAX constrains exploration to a 2-degree-of-freedom orbital sphere centered on `(0, 0, 0)`:

- **Orbit (`yawDeg`):** Horizontal azimuth angle wrapped continuously into `[-180°, 180)` using `wrapAngleDeg`. Dragging across `±180°` wraps seamlessly without seam snapping.
- **Tilt (`pitchDeg`):** Vertical elevation angle clamped to `[MIN_PITCH_DEG, MAX_PITCH_DEG] = [-75°, 75°]`. Clamping avoids pole flip singularities against `WORLD_UP = (0, 1, 0)`.
- **Distance (`radius`):** Locked to `DEFAULT_CAMERA_RADIUS = 10` (or `puzzle.solutionPose.radius`). Removing zoom/dolly prevents losing geometry off-screen on touch devices.

---

## 2. Camera Input & Inertia Physics

Source: `src/client/game/cameraInput.ts`

### Input Channels
1. **Single-Pointer Mouse & Touch Drag:**
   - Primary button (`button === 0` for mouse) and first active pointer (`activePointerId === null`) only. Multi-touch secondary fingers and right/middle mouse buttons are ignored (`rejects multi-touch secondary pointers`).
   - Horizontal delta maps linearly: `dYaw = -dx * DRAG_SENSITIVITY_DEG_PER_PX` (`0.36°/px`), so dragging right rotates the sculpture rightward under your finger.
   - Vertical delta maps linearly: `dPitch = dy * DRAG_SENSITIVITY_DEG_PER_PX` (`0.36°/px`), clamped at `±75°`.
   - Resolution & viewport-independent angular sensitivity: a `100 px` drag moves `36°` identically on a `375px` phone and a `1440px` monitor.
2. **Release Inertia (`stepCameraInertia`):**
   - Each move event blends instantaneous velocity (`INERTIA_VELOCITY_SCALE = 0.55`).
   - On pointer release, if velocity exceeds `INERTIA_STOP_THRESHOLD` (`0.015°/frame`), momentum decays exponentially each `60 Hz`-normalized frame (`dtRatio = clamp(dtMs, 1, 50) / 16.667`, damping factor `0.84^dtRatio`).
   - If the puzzle locks while inertia is active, `lockInput()` zeros velocities and cancels active pointers cleanly.
3. **Keyboard Navigation (`game.tsx` & `cameraInput.ts`):**
   - `ArrowLeft` / `A`, `ArrowRight` / `D`: step `yawDeg` by `±2.5°` (`KEYBOARD_STEP_DEG`), or `±0.6°` (`KEYBOARD_FINE_STEP_DEG`) when holding `Shift`.
   - `ArrowUp` / `W`, `ArrowDown` / `S`: step `pitchDeg` by `±2.5°` (or `±0.6°` with `Shift`).
   - Keyboard shortcuts automatically yield when focus is inside `<input>` or `<textarea>` (e.g., typing a Reddit comment note) or when locked (`RevealPanel`, `HelpModal`, drawers open).
4. **On-Screen Precision Stepper (`game.tsx`):**
   - Four directional buttons (`Orbit -`, `Orbit +`, `Tilt +`, `Tilt -`) step by `STEPPER_STEP_DEG = 2.5°` and visually disable Tilt buttons when `pitchDeg` hits `-75°` or `+75°` (showing the `Limit` badge).
5. **Reset Control:**
   - Calling `resetToStartPose()` restores `puzzle.startPose`, clears velocity/drag state, and starts fresh exploration.

---

## 3. Alignment Detection & Auto-Lock

Sources: `src/shared/geometry/alignment.ts`, `src/client/game/useParallaxController.ts`

1. **Continuous Evaluation (`evaluateAlignment`):** Every rendered frame projects each fragment's `frontVertices` and measures Euclidean NDC distance to `targetVertices`:
   - Any vertex clipped behind `near = 0.25` incurs `CLIPPED_LANDMARK_PENALTY = 2.5` and prevents lock (`visibleRatio < 1`).
   - Continuous resonance score: $\text{alignmentScore} = \text{clamp}(e^{-2.35 \cdot \text{rmsError}} \cdot \text{visibleRatio},\ 0,\ 1)$.
   - Lock condition (`isAligned`): `visibleRatio === 1`, `rmsError <= 0.036`, and `maxError <= 0.068`.
2. **Hold-to-Lock Settle Window (`ALIGN_SETTLE_MS = 180 ms`):**
   - When the player stops actively dragging (`phase !== 'DRAGGING'`) and `isAligned` holds continuously for `180 ms` (or immediately on step controls if held), the controller transitions into the **Reveal Lock**.
3. **Perfect Reveal Interpolation (`REVEAL_DURATION_MS = 650 ms`):**
   - Camera smoothly eases toward `solutionPose` over `650 ms` (skipping animation if `prefers-reduced-motion` is enabled) along the shortest modular yaw arc (`interpolatePose`).
   - An expanding white blueprint seam flash highlights the resolved impossible object.

---

## 4. Ghost View, Resonance & Alignment Filaments

Source: `src/client/rendering/renderer.ts`

| Visual Cue | Activation Condition | Exact Behavior |
| :--- | :--- | :--- |
| **Alignment Resonance** | Always active (`alignmentScore > 0.55`) | Computes `resonance = (alignmentScore - 0.55) / 0.45`. Brightens facet edges, thickens front borders (`1.15 → 1.85 px`), intensifies center studio glow, and drives HUD percentage ring (`0–100%`). |
| **Alignment Filaments** | `alignmentScore >= 0.64` | Draws faint dashed lines connecting each projected fragment centroid to its blueprint centroid (`alpha` up to `0.42`). Fades out during Perfect Reveal. |
| **Ghost View (Standard)** | Default `On` (toggleable in HUD) | Renders dashed `targetVertices` blueprint at `0.03 + 0.34 * clamp((alignmentScore - 0.32)/0.68, 0, 1)` alpha — virtually invisible while cold, clarifying as you align. |
| **Ghost Boost (Hint 3)** | Hint 3 active | Forces Ghost View on and raises minimum alpha to `0.24` (up to `0.60`), making target shapes clearly legible from anywhere on the sphere. |

---

## 5. Progressive Hints

Sources: `src/shared/geometry/alignment.ts` (`computeDirectionalCue`), `src/server/core/dailyService.ts`, `src/client/game.tsx`

- **Deadband (`deadbandDeg = 3.5°`):** `absYaw <= 3.5` or `absPitch <= 3.5` reports `'aligned'`.
- **Three Progressive Tiers:**
  - **Hint 1 (`-75 pts`):** Reports horizontal Orbit direction (`left` / `right` / `aligned`) and rounded `horizontalDegrees`.
  - **Hint 2 (`-100 pts`):** Reports vertical Tilt direction (`up` / `down` / `aligned`) and rounded `verticalDegrees`.
  - **Hint 3 (`-150 pts`):** Authorizes **Ghost Boost** silhouette boost.
- **Strictly Non-Teleporting:** Calling `POST /api/hint` evaluates the player's current camera pose and returns guidance text/boost flags only; hints **never move or snap the camera automatically**.
- **Independent Hint Display:** Only cues corresponding to unlocked tiers display in the hint banner (`hints.directionUsed` gates Orbit cue; `hints.elevationUsed` gates Tilt cue).

---

## 6. Official Completion vs. Practice Replay

```mermaid
stateDiagram-v2
    [*] --> Loading: Launch expanded view
    Loading --> Playing: GET /api/daily (unsolved)
    Loading --> RevealOverlay: GET /api/daily (already solved)

    state Playing {
        [*] --> Exploring
        Exploring --> Settling: isAligned && not dragging
        Settling --> Exploring: Moved out of tolerance (<180ms)
        Settling --> Submitting: Held aligned >= 180ms
        Submitting --> Exploring: 422 not_aligned or network error
    }

    Playing --> AnimatingReveal: POST /api/submit 200 OK
    AnimatingReveal --> RevealOverlay: 650ms reveal complete

    RevealOverlay --> InspectingSolved: Tap Inspect (free orbit around solved object)
    InspectingSolved --> RevealOverlay: Tap Results
    RevealOverlay --> PracticePlaying: Tap Replay (reset to startPose)

    state PracticePlaying {
        [*] --> PracticeOrbit
        PracticeOrbit --> PracticeSettling: isAligned held >= 180ms
        PracticeSettling --> PracticeReveal: Local 650ms reveal (no API call)
    }

    PracticeReveal --> PracticePlaying: Tap Replay
    PracticeReveal --> RevealOverlay: Tap Results / Official Summary preserved
```
*Player State Machine — verified against `useParallaxController.ts` and `game.tsx`.*
