# Frontend Architecture

The client runs inside Reddit's Devvit WebView iframe (`src/client/`) with two distinct entrypoints: a fast feed splash card (`splash.html`) and the full spatial puzzle application (`game.html`).

---

## 1. Module & Component Tree

```mermaid
flowchart TD
    SplashHTML["splash.html"] --> SplashTSX["splash.tsx (Inline Card)"]
    SplashTSX -->|"requestExpandedMode"| GameHTML["game.html"]
    GameHTML --> GameTSX["game.tsx (App Shell)"]

    GameTSX --> Controller["useParallaxController.ts"]
    Controller --> CamInput["cameraInput.ts (Pointer State Machine)"]
    Controller --> Renderer["rendering/renderer.ts (Canvas 2D)"]
    Controller --> SharedGeom["shared/geometry/* (Projection & Alignment)"]

    GameTSX --> Help["components/HelpModal.tsx"]
    GameTSX --> Reveal["components/RevealPanel.tsx"]
    GameTSX --> CanvasPanel["components/DailyCanvasPanel.tsx"]
    GameTSX --> LbPanel["components/LeaderboardPanel.tsx"]
    GameTSX --> StatsPanel["components/StatsPanel.tsx"]

    Reveal --> CanvasPanel
    Reveal --> LbPanel
```

---

## 2. Entrypoint Separation

| Entrypoint | Purpose | Bundle Footprint Strategy |
| :--- | :--- | :--- |
| `src/client/splash.html` + `splash.tsx` | Inline feed preview (`inline: true` in `devvit.json`). | Imports only React, Tailwind styles, `@devvit/web/client`, and `GET /api/daily` summary fetch. Zero Canvas 2D geometry loop overhead in feed scroll. |
| `src/client/game.html` + `game.tsx` | Full expanded puzzle experience (`entry: "game"`). | Hosts the `<canvas>`, pointer/keyboard controller, HUD, hints drawer, modals, and community panels. |

Both HTML files forbid inline `<script>` blocks per Devvit CSP requirements, loading strictly via `<script type="module" src="...">`.

---

## 3. State Ownership: Mutable Refs vs. React State

`src/client/game/useParallaxController.ts` strictly separates **animation-rate mutable state** from **React UI state**:

### Mutable Refs (Zero React Re-Renders During Drag)
- `cameraRef`: Authoritative `{ yawDeg, pitchDeg, radius }`.
- `inputRef`: `CameraInputState` tracking pointer phase (`'IDLE' | 'DRAGGING'`), `activePointerId`, `lastX`, `lastY`, `velYaw`, `velPitch`, `locked`, `totalDragPx`.
- `dirtyRef`: Boolean flag telling the `requestAnimationFrame` callback whether to project and repaint the canvas.
- `alignedSinceRef`: Timestamp tracking continuous hold toward `ALIGN_SETTLE_MS` (`180 ms`).
- `revealAnimRef`: Active `650 ms` reveal interpolation state (`fromPose`, `toPose`, `startTimeMs`, `active`, `progress`).
- `submittingRef` & `hasSolvedOfficialRef`: Network submission mutex and official lock flag.

### Throttled React HUD State (`hud: HudState`)
- `syncHud()` updates React state at most once every `66 ms` (`~15 Hz`), or immediately on discrete mode changes (`phase`, `officialCompleted`, `showRevealOverlay`, `hints`, `practiceMode`, `practiceSolved`).
- Exposes imperative actions (`stepCamera`, `resetToStartPose`, `toggleGhostView`, `requestHint`, `replayPuzzle`, `inspectSolvedSculpture`, `openRevealOverlay`, `closeRevealOverlay`, `markOnboardingSeen`, `submitShareRefresh`) back to `game.tsx`.

---

## 4. Callback Ref & Canvas Lifecycle

A notable robustness detail in `useParallaxController.ts` and `game.tsx`:
- `useParallaxController` uses state-backed `const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null)` passed as `<canvas ref={setCanvasEl} />`.
- Because `<canvas>` only mounts after `GET /api/daily` resolves and leaves the loading screen, binding listeners inside `useEffect(..., [canvasEl])` ensures `ResizeObserver` and pointer listeners attach strictly **after** the `<canvas>` node enters the DOM, and tear down cleanly on unmount.
- Additionally, `initializedKeyRef` prevents re-resetting camera angles if `data` props re-validate mid-session for the same `dateKey`.

---

## 5. Pointer Input State Machine (`src/client/game/cameraInput.ts`)

1. **`pointerdown`:** Ignores non-primary mouse buttons (`e.button !== 0`), secondary touch pointers when `activePointerId !== null`, or locked state (`isInputLocked`). Calls `safeSetPointerCapture`, transitions phase to `'DRAGGING'`, clears inertia velocity, and emits `onInteract` telemetry.
2. **Global `window` listeners (`pointermove`, `pointerup`, `pointercancel`, `lostpointercapture`):** Attached to `window` during component lifetime while filtering strictly by `e.pointerId === state.activePointerId`. This guarantees dragging outside canvas boundaries still rotates smoothly and releasing off-canvas never leaves a stuck drag.
3. **`pointercancel` / `lostpointercapture` / Window Blur / Visibility Loss:** Calls `cancelPointerDrag`, zeroes angular velocities, resets `activePointerId = null`, and returns cleanly to `'IDLE'`.

Next: [GAME_ENGINE.md](GAME_ENGINE.md) | [RESPONSIVE_DESIGN.md](RESPONSIVE_DESIGN.md)
