# Limitations & Future Roadmap

Honest engineering assessment of known limitations in the current **PARALLAX** implementation alongside a grounded improvement roadmap.

---

## 1. Current Technical & Product Limitations

| Area | Current Constraint | Impact / Notes |
| :--- | :--- | :--- |
| **Puzzle Catalog Size** | `PUZZLE_CATALOG` contains `7` handcrafted puzzles rotated modulo day index (`dayNumber % 7`). | Weekly rotation repeats silhouettes after 7 days until more curated entries are authored. |
| **Daily Canvas Slot Capacity** | `DAILY_CANVAS_SLOTS = 36` (`6 × 6` grid in `DailyCanvasPanel.tsx`). | Solvers after the 36th daily completion receive `tileSlot: null` and increment the `+{overflowCount} resonance` counter rather than rendering new mosaic geometry. |
| **Static Client Geometry Availability** | `GET /api/daily` transmits `fragments` (including `targetVertices`) so Canvas 2D can draw Ghost View and Alignment Filaments at `60 fps` locally. | A determined user inspecting network JSON could inspect target silhouettes mathematically, though server verification still requires calculating and sending a real valid 3D pose. |
| **Live Mobile & Scheduler Runtime Verification** | Private `v0.0.5` build has not yet been playtested live on physical mobile touchscreens or observed across an automated `0 0 * * *` UTC cron rollover. | Listed transparently as `UNVERIFIED` until manually tested in `r/parallax_daily_dev`. |
| **Redis Key Retention** | Daily keys (`parallax:v1:completion:*`, `lb:*`, `canvas:*`, `daily_post_created:*`) are stored without expiration TTL. | Fine for small/medium traffic; long-term high-scale multi-year operation may want periodic archival or TTL on ephemeral `lock` / `hints` keys. |
| **Internal Webhook Unit Tests** | `menu.ts`, `triggers.ts`, and `scheduler.ts` rely on `tsc` + Vite compilation checks and lack dedicated unit test suites in `src/server/server.test.ts`. | `post.ts` and `scheduler` `NX` key behavior would benefit from direct mock tests. |
| **No Browser E2E Suite** | Testing runs strictly via Node (`test:unit`) without headless Chromium / Playwright pointer automation. | Real WebView layout overlap regressions at `375px` rely on manual inspection. |

---

## 2. Roadmap

### Near-Term (Before Public `devvit publish`)
1. **Execute Physical Mobile & Desktop QA on `v0.0.5` (`r/parallax_daily_dev`):** Verify pointer drag, inertia, multi-touch rejection, `375px` drawer layout, Ghost Boost hints, completion submission, Daily Canvas updates, and Reddit comment sharing end-to-end.
2. **Verify UTC Cron Rollover:** Observe one live `0 0 * * *` execution of `daily-puzzle-post` on `r/parallax_daily_dev` in `devvit logs`.
3. **Add Screenshot Assets to `docs/assets/`:** Capture real feed splash, gameplay scatter, resonance lock, Perfect Reveal, and Daily Canvas screenshots from the live Reddit post.

### Medium-Term
4. **Expand Curated Puzzle Roster:** Author `21–30+` validated sculptures across Impossible Geometry, Celestial Instruments, Architectural Motifs, and Origami Forms (`npm run validate:puzzles` clean).
5. **Playwright / Vitest Visual Regression Harness:** Automate `375×667`, `390×844`, and `1280×720` viewport screenshot assertions and pointer drag trajectories.
6. **Direct Unit Tests for Internal Routes:** Add Hono request tests for `menu.ts`, `triggers.ts`, and `scheduler.ts` (`NX` duplicate cron prevention).

### Longer-Term
7. **Procedural Safe Audio Cues (Optional Toggle):** Muted subtle harmonic chimes synced to resonance percentage and reveal lock inside user-gesture-unlocked Web Audio.
8. **Dynamic Canvas Expansion / Sub-Mosaic Tiers:** Expand mosaic tessellation or tiered community badge rings when daily solvers exceed `36`.
