# Responsive Design

**PARALLAX** is engineered to run cleanly inside Reddit's constrained mobile WebView (`375px` and `390px` portrait viewports) as well as wide desktop browser iframes (`1280px+`).

---

## 1. Aspect-Independent Normalized Projection

A common failure in responsive 3D canvas games is that portrait phones crop horizontally while widescreen monitors zoom differently. `src/shared/geometry/projection.ts` eliminates this at the math layer:

```ts
const minDim = Math.min(w, h);
return {
  cx: w * 0.5,
  cy: h * 0.5,
  scale: minDim * 0.43,
};
```

Because both `x` and `y` normalized device coordinates (`ndc`) scale uniformly by `Math.min(width, height) * 0.43`:
- The unit puzzle sculpture occupies the exact same circular proportion of the shortest canvas edge on portrait phones, tablets, and landscape desktops.
- Alignment error (`rmsError` in `ndc` units) and puzzle difficulty (`0.036` threshold) remain 100% invariant across screen sizes (`maintains consistent normalized alignment across mobile and desktop viewports` test in `geometry.test.ts`).

---

## 2. DPR-Aware Canvas Sizing

In `src/client/game/useParallaxController.ts`:
- A `ResizeObserver` watches the `<canvas>` bounding box whenever mounted (`setCanvasEl` callback ref).
- Canvas backing buffer dimensions scale by `Math.min(window.devicePixelRatio || 1, 2)`, capped at `2×` to prevent excessive fill-rate memory pressure on 3× high-density phones while preserving crisp vector edges.
- `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` keeps all projection coordinates in CSS pixels.

---

## 3. Touch & Pull-to-Refresh Containment

Mobile Reddit WebViews intercept vertical drags if not explicitly isolated:
- `src/client/index.css`: `html, body, #root` enforce `height: 100%`, `margin: 0`, and `overscroll-behavior-y: contain` so downward tilts never trigger Reddit post pull-to-refresh.
- `src/client/game.tsx`: `<canvas style={{ touchAction: 'none' }} />` prevents browser pinch-zoom and native scroll panning from stealing single-finger drags.
- Pointer listeners attach `pointermove`, `pointerup`, and `pointercancel` to `window` during active drag (`attachCanvasPointerHandlers`), ensuring fast swipes leaving the canvas border continue smoothly and always release cleanly (`safeSetPointerCapture` / `safeReleasePointerCapture`).

---

## 4. Mobile-First Layout & Breakpoint Behavior (`375px` / `390px` / `sm:`)

Verified directly from `src/client/game.tsx` and `src/client/components/RevealPanel.tsx`:

| UI Region | Narrow Portrait (`375px`–`639px`) | Wide / Desktop (`sm: >= 640px`) | Code Evidence |
| :--- | :--- | :--- | :--- |
| **Header Row** | Compact `px-3 pt-2.5`; secondary nav labels compact (`p-1` / `px-2`) to avoid horizontal overflow. | Roomier `sm:px-5 sm:pt-3.5` and `sm:px-2.5`. | `game.tsx` header markup |
| **Telemetry Row (`Orbit/Tilt` vs `Resonance`)** | Telemetry row uses `flex-wrap` with left `min-w-0 flex-wrap` pills (`Orbit`, `Tilt`, `Limit`, `Reset`, `Practice Replay`) and right `shrink-0` Resonance ring so the Practice Replay badge never collides with Resonance at `375px`. | Single clean top row beneath header. | `game.tsx` telemetry bar |
| **Hints Drawer** | Opens floating above the bottom right dock (`absolute right-3 bottom-22 z-20`) so it never crushes the bottom-left directional stepper pad on narrow viewports. | Docks cleanly inline beside/above controls (`sm:static sm:w-auto`). | `game.tsx` hint drawer |
| **Reveal Modal (`RevealPanel`)** | Uses `max-h-[calc(100%-8px)] overflow-y-auto` inside the centered overlay so all tabs (`Result`, `Canvas`, `Ranks`) and the Reddit comment composer scroll cleanly on short mobile viewports without clipping buttons off-screen. | Centered card (`max-w-lg`) with zero internal scroll on tall viewports. | `RevealPanel.tsx:108` |
| **Daily Canvas Mosaic** | Uniform `grid-cols-6 gap-1.5` square tiles (`aspect-square`) fit cleanly inside `max-w-lg` on `375px` phones without horizontal scrolling. | Crisp 6×6 facet grid with hover scaling. | `DailyCanvasPanel.tsx:46-49` |
