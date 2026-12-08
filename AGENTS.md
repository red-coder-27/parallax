# PARALLAX — Repository & Agent Instructions

You are working on **PARALLAX**, a daily 3D spatial perspective puzzle game built on Reddit's **Devvit Web** platform for the Reddit Game of the Day 2026 competition.

## Tech Stack

- **Frontend**: React 19, Tailwind CSS 4, Vite, HTML5 Canvas 2D
- **Geometry & Game Engine**: Custom zero-dependency strict TypeScript 3D projection, camera, alignment, and scoring engine (no Three.js / Phaser / Unity)
- **Backend**: Node.js serverless environment (Devvit Web), Hono
- **Persistence**: Devvit Redis (`@devvit/web/server`)
- **Tests**: Node built-in test runner (`npm run test:unit`)

## Layout & Architecture

- `/src/shared/` — **Shared Code** used by both client and server:
  - `geometry/` — `vec3.ts`, `mat4.ts`, `camera.ts`, `projection.ts`, `alignment.ts`
  - `puzzles/` — `types.ts`, `catalog.ts`, `schedule.ts`, `validation.ts`, `scoring.ts`
  - `api.ts` — Shared request/response contracts between client and server
- `/src/client/` — **Frontend Code** (executed inside an iFrame on reddit.com):
  - `splash.html` / `splash.tsx` — Lightweight inline feed view (`inline: true`) with live geometric emblem preview and one-tap launch into expanded mode (`requestExpandedMode`)
  - `game.html` / `game.tsx` — Expanded interactive game view
  - `game/` — Game controller, input handling (mouse, touch, keyboard), state management
  - `rendering/` — Canvas 2D 3D-fragment renderer, Ghost View, Alignment Resonance, Perfect Reveal animation
  - `components/` — Focused UI components (HUD, Controls, HintPanel, RevealModal, DailyCanvas, Leaderboard, Onboarding)
  - `styles/` — Design tokens and styling (`index.css`)
- `/src/server/` — **Backend Code** (serverless Hono app):
  - `index.ts` — Main Hono app entrypoint
  - `routes/` — `api.ts`, `menu.ts`, `forms.ts`, `triggers.ts`, `scheduler.ts`
  - `core/` — `post.ts`, `daily.ts`, `verification.ts`, `leaderboard.ts`, `canvas.ts`
- `/docs/` — Architecture, differentiation, geometry/controls analysis, security guarantees, submission guide

## Devvit Platform Rules & Constraints

- Use `@devvit/web/client` and `@devvit/web/server` ONLY. Do NOT use legacy `@devvit/public-api` or Blocks.
- Instead of `window.location` or `window.assign`, use `navigateTo` from `@devvit/web/client`.
- Instead of `window.alert`, use `showToast` or `showForm` from `@devvit/web/client`.
- For copy/share actions, use Clipboard API (`navigator.clipboard.writeText`) with `showToast` feedback (and a manual copy fallback if clipboard is restricted in an iframe).
- Never include inline `<script>` tags in HTML files; load scripts via `<script type="module" src="...">`.
- Keep `splash.tsx` fast and lightweight for the Reddit feed; keep the full game inside `game.html` / `game.tsx`.
- Whenever adding a menu item, form, trigger, or scheduler endpoint, register it in `devvit.json`.
- Use Reddit's native `redis`, `reddit`, and `context` from `@devvit/web/server`. Do not add external databases or third-party auth.
- Do not submit the app for public review (`devvit publish`) unless explicitly requested; keep development builds private.

## Coding Conventions

- Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`).
- Prefer `type` aliases over `interface` when writing TypeScript.
- Prefer named exports over default exports.
- Never cast TypeScript types carelessly (`as any` is prohibited); use type guards and explicit parsing/validation.
- Keep continuous camera drag loops off React re-render paths: store camera pose in refs/mutable controller state and draw on `requestAnimationFrame` only when dirty or animating.
- Separate concerns cleanly: vector/matrix math, camera model, 3D-to-2D projection, alignment evaluation, Canvas rendering, and React UI.

## Key Design Decisions

- **2-DOF Spherical Camera (Orbit + Tilt)**: Camera distance (`radius`) is puzzle-calibrated and fixed during play rather than exposing a mandatory 3rd Focus slider. Horizontal Orbit (`yaw`, wrapping `[-180°, 180°]`) and vertical Tilt (`pitch`, clamped `[-75°, 75°]`) deliver pure parallax discovery on both desktop drag and mobile single-finger touch without zoom-hunting frustration. (See `docs/GEOMETRY_AND_CONTROLS.md`.)
- **Projection-Space Alignment Metric**: Alignment is computed from actual projected 3D landmark positions in normalized viewport space compared against the canonical target silhouette—not a fake button or unverified angle shortcut.
- **Server-Authoritative Completion**: The client sends the final camera pose `(yawDeg, pitchDeg)`, hint usage, and move telemetry; the server independently loads the UTC daily puzzle, runs the exact deterministic projection + alignment verification, rejects invalid/non-aligned poses, computes the authoritative score, enforces one-completion-per-user-per-day idempotency, updates streaks/leaderboard, and records a verified Daily Canvas tile.

## Prohibited Shortcuts

- Never trust client-submitted scores or completion booleans.
- Never use browser local clock (`new Date()` on client) to choose the daily puzzle.
- Never use AI-generated or random unvalidated geometry for daily puzzles.
- Never fabricate leaderboard rows, Daily Canvas contributions, or playtest results.
- Never suppress TypeScript or ESLint errors to force a passing build.

## Commands

- `npm run test:types` — Type-check client, server, and shared code
- `npm run lint` — Run ESLint across `src/**/*.{ts,tsx}`
- `npm run test:unit` — Run unit & integration tests
- `npm run build` — Build client and server bundles with Vite
- `npm run dev` — Run `devvit playtest` against Reddit
