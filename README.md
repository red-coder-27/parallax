# PARALLAX

**Reality is a matter of perspective.**

A daily 3D spatial perspective puzzle game built natively for **Reddit** on **Devvit Web**, powered by **React 19**, **Tailwind CSS 4**, **Hono**, **Devvit Redis**, and a zero-dependency **Canvas 2D** 3D projection engine written in strict **TypeScript**.

[![Platform: Devvit Web](https://img.shields.io/badge/Platform-Devvit%20Web%200.15.4-FF4500?style=flat-square)](devvit.json)
[![TypeScript: 6.0.3 Strict](https://img.shields.io/badge/TypeScript-6.0.3%20Strict-3178C6?style=flat-square)](tools/tsconfig.base.json)
[![Node: >=24.0.0](https://img.shields.io/badge/Node-%3E%3D24.0.0-339933?style=flat-square)](package.json)
[![License: BSD-3-Clause](https://img.shields.io/badge/License-BSD--3--Clause-blue?style=flat-square)](LICENSE)

> **Documentation Hub:** Browse the complete 29-document engineering, architecture, game mechanics, security, API, and ADR library at **[docs/INDEX.md](docs/INDEX.md)**.

---

## What Is PARALLAX?

Every UTC day (`00:00 UTC`), PARALLAX presents all Redditors in a post with the same suspended cluster of geometric 3D shards (`fragments`). From the opening viewpoint, the prism fragments look chaotic and scattered across depth layers (`depthSpan >= 3.5` world units).

By dragging on touch or desktop—or steering with keyboard/on-screen steppers—players **Orbit** (`[-180°, 180)`) and **Tilt** (`[-75°, 75°]`) around the sculpture to hunt for the single vantage point where extruded prism side walls collapse to zero and every fragment locks flush into a hidden **Impossible Object**, **Celestial Instrument**, **Origami Form**, or **Architectural Motif**.

### Key Implemented Features
- **Zero-Dependency Custom 3D Engine (`src/shared/geometry/`):** Gimbal-lock-free spherical 2-DOF camera, perspective ray-extruded prism geometry, normalized RMS alignment metric, and Canvas 2D painter's-sort renderer with cyclic impossible-overlap layer support.
- **Resonance, Filaments & Honest Ghost View (`src/client/rendering/renderer.ts`):** Subtle edge resonance, centroid guide filaments, and alignment-coupled Ghost View silhouette that avoids spoiling answers prematurely.
- **Progressive Non-Teleporting Hints (`POST /api/hint`):** Three optional tiers (`-75` Orbit cue, `-100` Tilt cue, `-150` Ghost Boost) computed server-side with `3.5°` deadband precision and persisted authoritatively in Redis.
- **Server-Authoritative Scoring & Anti-Cheat (`POST /api/submit`):** Client never sends scores or solution flags; the backend independently re-runs 3D projection alignment (`rms <= 0.036`, `maxVertex <= 0.068`), computes `100–1000` scores, and guards writes with atomic Redis `SET ... NX` locks.
- **THE DAILY CANVAS & Reddit Thread Integration:** Every verified solve unlocks one numbered tile in today's 36-facet community mosaic (`36` shared slots + overflow resonance), updates UTC streaks & daily rankings, and enables spoiler-free Reddit comment sharing (`POST /api/share-comment`).
- **Practice Replay:** Completed players can replay today's sculpture freely without touching their official daily score, leaderboard rank, or mosaic tile.

---

## System Architecture at a Glance

```mermaid
flowchart LR
    Splash["splash.tsx (Inline Feed Card)"] -->|"requestExpandedMode"| Game["game.tsx (Expanded Canvas UI)"]
    Game --> Ctrl["useParallaxController + cameraInput"]
    Ctrl --> Render["renderer.ts (Canvas 2D)"]
    Ctrl -->|"Shared Geometry"| Shared["src/shared/ (projection, alignment, scoring)"]
    Game -->|"HTTPS JSON"| API["Hono API (/api/*)"]
    API --> Svc["dailyService.ts"]
    Svc -->|"Authoritative Re-Projection"| Shared
    Svc --> Redis["Devvit Redis (parallax:v1:*)"]
    Svc --> Reddit["Reddit Post & Comment API"]
```

Deep dives: [SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) · [GAME_ENGINE.md](docs/GAME_ENGINE.md) · [SECURITY_AND_VALIDATION.md](docs/SECURITY_AND_VALIDATION.md)

---

## Quick Start

### Prerequisites
- **Node.js `>= 24.0.0`** (`.nvmrc` pins `24.18.0`)
- **npm** (uses `package-lock.json`)
- **Reddit Developer Account** (only needed for Devvit upload / subreddit playtest)

### Local Install & Full Verification

```bash
git clone https://github.com/Nitheesh178/PARALLAX.git
cd PARALLAX
npm ci
npm run test:types
npm run lint
npm run test:unit
npm run validate:puzzles
npm run build
```

*(Note: Running the game interactively in a browser requires Reddit's Devvit post `postId` context; standalone API fetches without Devvit context return `400`. Automated verification of game math, input state machine, puzzles, and mock-Redis server workflows runs fully offline via `npm run test:unit`.)*

---

## Available Commands

| Command | Script | Purpose |
| :--- | :--- | :--- |
| `npm run test:types` | `tsc --build` | Type-check `shared`, `client`, `server`, `vite`, and `tests` (`strict: true`) |
| `npm run lint` | `eslint "src/**/*.{ts,tsx}"` | Run ESLint across all TypeScript & TSX files |
| `npm run test:unit` | `node --experimental-strip-types --test` | Run `35` unit & integration tests across `7` suites |
| `npm run validate:puzzles` | `tools/validate-puzzles.ts` | Mathematically validate all `7` curated puzzles |
| `npm run build` | `vite build` | Build production `dist/client` and `dist/server/index.cjs` |
| `npm run login` | `devvit login` | Authenticate Devvit CLI |
| `npm run dev` | `devvit playtest` | Run interactive Devvit playtest |
| `npm run deploy` | `test:types && lint && devvit upload` | Type-check, lint, and upload private development build |

---

## Repository Structure

```text
├── devvit.json              # Devvit Web entrypoints, permissions, menu, triggers, UTC cron
├── package.json             # Dependencies & npm scripts
├── tools/                   # Composite TS configs & validate-puzzles CLI
├── docs/                    # Complete documentation library (start at docs/INDEX.md)
└── src/
    ├── shared/              # Deterministic 3D geometry, puzzle catalog, schedule, scoring, API types
    ├── client/              # Devvit inline splash, game controller, Canvas 2D renderer, React UI panels
    └── server/              # Hono endpoints (/api/*, /internal/*), dailyService, RedisStore abstraction
```

---

## Documentation Index

| Category | Key Documents |
| :--- | :--- |
| **Overview & Design** | [docs/INDEX.md](docs/INDEX.md) · [PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) · [GAME_DESIGN.md](docs/GAME_DESIGN.md) · [GAME_MECHANICS.md](docs/GAME_MECHANICS.md) |
| **Architecture & Engine** | [SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) · [FRONTEND_ARCHITECTURE.md](docs/FRONTEND_ARCHITECTURE.md) · [BACKEND_ARCHITECTURE.md](docs/BACKEND_ARCHITECTURE.md) · [GAME_ENGINE.md](docs/GAME_ENGINE.md) |
| **Data, API & Security** | [DATA_MODEL.md](docs/DATA_MODEL.md) · [REDIS_PERSISTENCE.md](docs/REDIS_PERSISTENCE.md) · [API_REFERENCE.md](docs/API_REFERENCE.md) · [SECURITY_AND_VALIDATION.md](docs/SECURITY_AND_VALIDATION.md) |
| **Operations & ADRs** | [DEPLOYMENT.md](docs/DEPLOYMENT.md) · [TESTING_AND_QUALITY.md](docs/TESTING_AND_QUALITY.md) · [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) · [docs/adr/](docs/adr/ADR-001-TECHNOLOGY-STACK.md) |

---

## License

Licensed under the **BSD 3-Clause License**. See [LICENSE](LICENSE) for full copyright and terms (`Copyright (c) 2025 Reddit Inc.`).
