# Changelog

Summary of PARALLAX repository milestones and private Devvit release progression. Notice where automated verification exists vs. where live physical device checks remain pending.

---

## Repository State — Documentation Engineering Overhaul
- Created structured documentation portal (`README.md`, `docs/INDEX.md`, and 27 cross-linked technical, product, security, operational, and ADR documents).
- Removed stale/broken links in `README.md` by building the complete verified `docs/` knowledge base directly from source audit.
- Left all application source code (`src/`, `tools/`), manifest (`devvit.json`), and Redis state untouched.

---

## `v0.0.5` *(Private Development Upload on `r/parallax_daily_dev`)*
- **Input System & Camera Controller Hardening (`src/client/game/cameraInput.ts`, `useParallaxController.ts`):**
  - Replaced DOM-order-fragile `<canvas>` effect binding with state-backed callback ref (`setCanvasEl`) so pointer listeners and `ResizeObserver` bind reliably once data loads.
  - Added single-pointer isolation (`activePointerId`), global `window` pointer tracking, `lostpointercapture` / `pointercancel` / `blur` / `visibilitychange` cleanup, pointer-capture try/catch wrappers (`safeSetPointerCapture`), and unit test coverage (`cameraInput.test.ts`, 6 tests).
  - Stabilized per-puzzle `initializedKeyRef` guard to stop unexpected pose resets on data refresh.
- **Verification Status:** Automated build, lint, type-check, and 35 unit tests pass locally; live desktop browser and physical mobile touchscreen verification on `r/parallax_daily_dev` `v0.0.5` remain **UNVERIFIED**.

---

## `v0.0.4` *(Private Quality & Responsive Polish)*
- **Responsive Layout & Hint Banner Fixes (`src/client/game.tsx`, `src/client/components/RevealPanel.tsx`):**
  - Fixed Practice Replay hint banner to display only hints actually requested (`hints.directionUsed` / `hints.elevationUsed`).
  - Wrapped telemetry row (`flex-wrap`) to stop Practice Replay badge colliding with the top-right Alignment Resonance ring on `375px` and `390px` viewports.
  - Repositioned mobile Hints drawer (`absolute right-3 bottom-22 sm:static`) so it no longer crowds the bottom-left directional stepper pad.
  - Added `max-h-[calc(100%-8px)] overflow-y-auto` to `RevealPanel` for short viewports.

---

## `v0.0.1` – `v0.0.3` *(Initial End-to-End Devvit Implementation & Private Verification)*
- Built full shared 3D geometry & projection engine (`vec3.ts`, `camera.ts`, `projection.ts`, `alignment.ts`), 7-puzzle curated catalog + validator (`catalog.ts`, `validation.ts`), UTC scheduler (`schedule.ts`), and transparent scoring (`scoring.ts`).
- Built Canvas 2D renderer with Ghost View, Alignment Resonance, filaments, and Perfect Reveal (`renderer.ts`), Devvit inline splash (`splash.tsx`), expanded game UI (`game.tsx`), and Hono + Redis backend (`api.ts`, `dailyService.ts`, `menu.ts`, `triggers.ts`, `scheduler.ts`).
- Completed initial private Devvit CLI auth, `devvit upload`, and `r/parallax_daily_dev` installation checks.
