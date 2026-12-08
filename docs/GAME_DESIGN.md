# Game Design Document

**PARALLAX** combines minimalist architectural sculpture with impossible-object visual illusions in a calm, tactile **"Optical Studio"** atmosphere.

---

## 1. Core Creative Vision

From `src/client/index.css` and `src/client/rendering/renderer.ts`, PARALLAX's aesthetic is deliberately austere:
- **Deep Obsidian Canvas (`#070a10` → `#080b12`):** Keeps focus strictly on edge lighting and volumetric prism planes rather than noisy textures.
- **Architectural Slate-Ivory Facets:** Primary fragments render in neutral cool tones (`rgb(218, 226, 238)`), secondary faces in muted steel (`rgb(148, 166, 192)`), modulated dynamically by directional camera lighting (`LIGHT_DIR_CAM = normalize3({ x: -0.45, y: 0.68, z: -0.58 })`).
- **Puzzle-Specific Spectral Accent (`accentHex`):** Each puzzle drives the reticle glow, Ghost View dashed blueprint, filament guides, Resonance ring, and Daily Canvas palette with its own signature color (`#38BDF8` sky cyan, `#F59E0B` amber, `#2DD4BF` teal, `#A78BFA` violet, `#FB7185` rose, `#FBBF24` gold, `#60A5FA` azure).

---

## 2. Core Gameplay Loop

1. **Encounter Chaos (`startPose`):** Each sculpture opens far from its solution (`startRMS` verified between `0.586` and `0.826`). Because fragments sit at distinct camera-ray depths (`depthSpan` `5.70–5.80` world units), off-axis viewing reveals thick beveled prism side walls and separated shards.
2. **Explore via Parallax:** Orbiting horizontally and tilting vertically shifts foreground shards rapidly across background shards. Players read implicit shape symmetry, parallel edges, and bevel foreshortening.
3. **Sense Resonance:** Above `0.55` normalized alignment, facet borders ignite with `accentHex` resonance and pulse gently. Above `0.64`, dotted alignment filaments connect each fragment centroid to its blueprint destination.
4. **Lock & Reveal:** Within `rmsError <= 0.036` and `maxVertexError <= 0.068`, side walls vanish (< `0.75 px²` area culling), painter's depth order yields cleanly to `layerOrder` so impossible overlaps render authentically, and holding steady for `180 ms` triggers the `650 ms` radiant seam-flash **Perfect Reveal** (`pulse-seam`, `prism-sweep`, `orbital-glow`, or `beacon-ray` metadata tags).
5. **Reflect, Share & Replay:** Players discover the concealed artwork's title, structural story, and community discussion prompt, inspect their Daily Canvas tile, post a spoiler-free comment, or re-enter **Practice Replay** mode.

---

## 3. Curated Puzzle Roster (`PUZZLE_CATALOG`)

Verified in `src/shared/puzzles/catalog.ts` and validated by `tools/validate-puzzles.ts`:

| # | ID | Title | Category | Difficulty | Reveal Style | Accent | Fragments | Start Pose `(yaw, pitch)` | Solution Pose `(yaw, pitch)` |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :--- | :--- |
| 1 | `penrose-tribar` | The Penrose Tribar | Impossible Geometry | Standard | `pulse-seam` | `#38BDF8` | 6 | `(-102°, -24°)` | `(36°, 18°)` |
| 2 | `impossible-cube` | The Impossible Cube | Impossible Geometry | Standard | `prism-sweep` | `#F59E0B` | 7 | `(88°, -28°)` | `(-52°, 26°)` |
| 3 | `celestial-astrolabe` | Celestial Astrolabe | Celestial Instrument | Challenging | `orbital-glow` | `#2DD4BF` | 7 | `(-24°, 38°)` | `(124°, -16°)` |
| 4 | `chronos-hourglass` | Chronos Hourglass | Architectural Motif | Standard | `pulse-seam` | `#A78BFA` | 6 | `(42°, -36°)` | `(-118°, 14°)` |
| 5 | `origami-crane` | Origami Crane | Origami Form | Challenging | `prism-sweep` | `#FB7185` | 7 | `(-136°, 26°)` | `(18°, -32°)` |
| 6 | `beacon-spire` | Beacon Spire | Architectural Motif | Challenging | `beacon-ray` | `#FBBF24` | 7 | `(64°, 34°)` | `(-76°, -22°)` |
| 7 | `escher-stair` | Escher Stair | Impossible Geometry | Master | `orbital-glow` | `#60A5FA` | 8 | `(-44°, -34°)` | `(152°, 28°)` |

*All 7 puzzles share fixed `radius: 10`, `fovDeg: 42`, `near: 0.25`, `rmsThreshold: 0.036`, and `maxVertexThreshold: 0.068`.*

---

## 4. Anti-Frustration & Fair Challenge Philosophy

- **No Gimbal-Lock Dead Ends:** Tilt clamps at `[-75°, 75°]` keep the horizon upright (`WORLD_UP = (0, 1, 0)`), and every solution sits safely inward (`-32°` to `+28°` pitch), far from clamp limits.
- **Zero False Positives:** Every curated puzzle is swept over the full `12° x 15°` sphere outside the solution neighborhood to guarantee no accidental alternate alignment exists.
- **Ghost View Never Spoils Early:** Even when toggled `On`, the dashed silhouette renders at only `3%` opacity (`baseAlpha = 0.03`) until alignment crosses `0.32`, scaling smoothly toward `0.37` as you genuinely get close — unless the player explicitly trades `-150` points for Hint 3 (`Ghost Boost`, starting at `0.24` opacity).
- **Zero-Pressure Practice Replay:** Once today's score is locked in, players can hit `Replay` to re-solve with hints or explore angles freely while preserving their official daily record.
