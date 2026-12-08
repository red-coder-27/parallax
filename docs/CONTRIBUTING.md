# Contributing to PARALLAX

Thank you for contributing to **PARALLAX**. Because PARALLAX mixes real-time 3D perspective geometry with strict Devvit platform rules and server-authoritative anti-cheat guarantees, please adhere carefully to these standards.

---

## 1. Repository Conventions (from `AGENTS.md`)

- **Strict TypeScript:** Write strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true` in shared/client).
- **Types & Exports:** Prefer `type` aliases over `interface`; prefer named exports over default exports; **never** use `as any`.
- **Render Loop Performance:** Never store continuous drag camera poses in React `useState`. Keep camera pose in controller refs and render via `requestAnimationFrame` only when dirty or animating.
- **Devvit Web Only:** Import exclusively from `@devvit/web/client`, `@devvit/web/server`, `@devvit/web/shared`, and `@devvit/start/vite`. Never use `@devvit/public-api` Blocks, `window.location`, `window.alert`, inline `<script>` tags, or external databases.

---

## 2. Prohibited Shortcuts

- **Never** trust client-submitted scores, elapsed solve flags, or hint usage in server scoring.
- **Never** use browser local `new Date()` to pick the daily puzzle.
- **Never** ship randomly generated or unvalidated 3D geometry.
- **Never** suppress TypeScript or ESLint diagnostics to force a green build.
- **Never** run `devvit publish` without explicit release approval.

---

## 3. Adding or Modifying a Daily Puzzle

1. Author a new `PuzzleDefinition` entry in `src/shared/puzzles/catalog.ts` with:
   - Unique kebab-case `id`, sequential `number`, `category`, `difficulty`, `accentHex`, `revealStyle`.
   - `solutionPose` and `startPose` pitches strictly within `[-75°, 75°]` (keeping comfortable margin from clamp limits).
   - At least `4` `BlueprintFragment` polygons whose vertices sit inside `[-0.88, 0.88]` normalized view coordinates and span `depthOffset` of at least `3.5` world units.
2. Run the automated mathematical validator:
   ```bash
   npm run validate:puzzles
   ```
   Verify `canonicalRMS === 0.000000`, `startRMS >= 0.30`, `depthSpan >= 3.5`, and `falsePositives === 0`.
3. Add or verify assertions in `src/shared/puzzles/puzzles.test.ts` and re-run `npm run test:unit`.

---

## 4. Pull Request Verification Checklist

Before committing or opening a PR:

- [ ] `npm run test:types` exits `0`
- [ ] `npm run lint` exits `0`
- [ ] `npm run test:unit` reports `0` failures (`35+` tests passing)
- [ ] `npm run validate:puzzles` reports `PASS` for every puzzle
- [ ] `npm run build` completes cleanly
- [ ] Any new Devvit routes/menus/schedulers are registered in `devvit.json` and documented in `docs/`
