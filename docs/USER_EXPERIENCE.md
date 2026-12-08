# User Experience (UX)

This document details the user journey, HUD ergonomics, hint UX, social loop, and accessibility features across `src/client/`.

---

## 1. Two-Stage Devvit Launch Flow

1. **Inline Feed Card (`src/client/splash.tsx`):**
   - Renders inside the standard Reddit post card height with zero scrolling or blocking modals.
   - Displays an SVG impossible-tribar emblem tinted with today's `accentHex`, a status pill (`Day #N · Difficulty · X solved`), tagline, and a primary CTA button (`Discover Today's Object`, or `View Today's Result · Score/1000` if already solved).
   - Fetches `/api/daily` asynchronously with a silent fallback so the splash renders instantaneously even before the network completes.
   - Tapping the CTA invokes Devvit's `requestExpandedMode(e.nativeEvent, 'game')`, transitioning cleanly into `game.html`.
2. **Immediate Canvas Engagement (`src/client/game.tsx`):**
   - Opens directly into the live interactive 3D fragment canvas—no splash-gate tutorial wall blocking play.
   - First-time players see a dismissible bottom pill (*"Drag anywhere to rotate · Scroll/keys also steer · Find where shards form one object"*) until their first adjustment (`adjustmentCount > 0`) or manual dismissal (`×`).

---

## 2. HUD Architecture & Ergonomics

All HUD overlays sit in edge zones (`pointer-events-none` containers with `pointer-events-auto` pills) so `>80%` of the viewport remains an unobstructed drag surface:

- **Top Header Bar:** Brand title (`PARALLAX`), day/difficulty pill, and utility drawers: `Canvas`, `Ranks`, `Stats`, and `?` help trigger, plus `Results` shortcut when the daily puzzle is already solved.
- **Secondary Telemetry Row:**
  - **Left cluster:** Compact live `Orbit` (`yawDeg`) and `Tilt` (`pitchDeg`) readout (`tabular-nums`), yellow `Limit` pill when `|pitchDeg| >= 74.5°`, `Reset` button (hidden once solved), and an emerald `Practice Replay · Official score preserved` badge when replaying.
  - **Right cluster:** SVG circular **Alignment Resonance** progress ring (`0–100%`) dynamically tinted toward `accentHex` above `70%` resonance.
- **Transient Hint Banner:** Appears top-center only when at least one directional cue is unlocked (`directionUsed` or `elevationUsed`), showing concise `Orbit: Left/Right ~N°` and/or `Tilt: Up/Down ~N°` badges.
- **Bottom Control Dock:**
  - **Left:** Compact 4-button precision directional pad (`Orbit - / +`, `Tilt + / -`) with automatic `disabled` styling at vertical tilt clamps (`±75°`).
  - **Right:** `Ghost On/Off` toggle and `Hints` popover drawer offering tiered unlocks (`Hint 1 -75`, `Hint 2 -100`, `Hint 3 -150`) with live deduction clarity before clicking.

---

## 3. Reveal, Social Sharing & Community Discovery

Upon alignment, `RevealPanel.tsx` presents a non-intrusive centered sheet with 3 tabs:
1. **`Result` Tab:**
   - Reveals sculpture title, description, final score (`totalScore/1000`), leaderboard rank + elapsed seconds, streak + hint count, and the transparent formula line (`Base 700 + Accuracy X + Efficiency Y - Hints Z`).
   - Shows today's spoiler-free **Thread Prompt** (`revealed.discussionPrompt`), an optional note input (`maxLength={240}`), `Post Result to Comments` (authenticated users), and `Share` (using Devvit `showShareSheet` with `navigator.clipboard.writeText` fallback + `showToast` notification).
   - Header actions offer immediate **Replay** (Practice mode) or **Inspect** (inspect the locked object freely in full screen and switch back via `Results`).
2. **`Canvas (N)` Tab:** Embeds `DailyCanvasPanel` showing all 36 mosaic facets; solved tiles glow proportionally to score intensity (`0.45–1.0`) and allow tapping any tile to inspect its Redditor contributor, score, and hints used.
3. **`Ranks (N)` Tab:** Embeds `LeaderboardPanel` showing top 20 verified daily solvers with `you` row highlight.

---

## 4. Accessibility & Comfort

- **Reduced Motion:** `src/client/index.css` sets `@media (prefers-reduced-motion: reduce)` CSS transitions to `0.01ms` (`prefers-reduced-motion`), and `useParallaxController.ts` listens live via `matchMedia`, disabling sinusoidal border pulsing and snapping reveal transitions directly instead of animating.
- **Keyboard Operability:** Full `Arrow` + `WASD` + `Shift` fine-trim support, `Escape` / button dismissal on dialogs, `type="button"` on all interactive buttons, `tabular-nums` on dynamic angles/timers to prevent horizontal layout jitter.
- **Semantic ARIA Attributes:** `role="dialog" aria-modal="true"` on `HelpModal`, `role="tablist"` / `role="tab"` / `aria-selected` on `RevealPanel`, `role="grid"` + per-tile `aria-label` on `DailyCanvasPanel`, and live telemetry context on the `<canvas aria-label>`.
