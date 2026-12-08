# PARALLAX Documentation Hub

> **Reality is a matter of perspective.** — Central documentation index for **PARALLAX**, a daily 3D spatial perspective puzzle game built for Reddit on **Devvit Web**.

This documentation suite is organized by audience and engineering concern. Every architectural diagram, API schema, Redis key, math formula, and implementation claim traces directly to the current repository source under `src/` and `tools/`.

---

## Quick Navigation by Audience

| Role | Recommended Starting Path |
| :--- | :--- |
| **Hackathon Judges & Reviewers** | [README.md](../README.md) → [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) → [GAME_DESIGN.md](GAME_DESIGN.md) → [SECURITY_AND_VALIDATION.md](SECURITY_AND_VALIDATION.md) |
| **Game & UX Designers** | [GAME_DESIGN.md](GAME_DESIGN.md) → [GAME_MECHANICS.md](GAME_MECHANICS.md) → [USER_EXPERIENCE.md](USER_EXPERIENCE.md) → [RESPONSIVE_DESIGN.md](RESPONSIVE_DESIGN.md) |
| **Frontend & Graphics Engineers** | [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) → [FRONTEND_ARCHITECTURE.md](FRONTEND_ARCHITECTURE.md) → [GAME_ENGINE.md](GAME_ENGINE.md) |
| **Backend & Security Engineers** | [BACKEND_ARCHITECTURE.md](BACKEND_ARCHITECTURE.md) → [API_REFERENCE.md](API_REFERENCE.md) → [REDIS_PERSISTENCE.md](REDIS_PERSISTENCE.md) → [SECURITY_AND_VALIDATION.md](SECURITY_AND_VALIDATION.md) |
| **Devvit Platform & DevOps Engineers** | [REDDIT_DEVVIT_INTEGRATION.md](REDDIT_DEVVIT_INTEGRATION.md) → [DEPLOYMENT.md](DEPLOYMENT.md) → [CONFIGURATION.md](CONFIGURATION.md) → [TROUBLESHOOTING.md](TROUBLESHOOTING.md) |
| **Contributors** | [CONTRIBUTING.md](CONTRIBUTING.md) → [TESTING_AND_QUALITY.md](TESTING_AND_QUALITY.md) → [DAILY_PUZZLE_SYSTEM.md](DAILY_PUZZLE_SYSTEM.md) |

---

## Complete Document Catalog

### 1. Product & Game Design
- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) — Executive summary, problem/insight, target users, verified **Feature Implementation Matrix**, and source traceability.
- [PRODUCT_SPECIFICATION.md](PRODUCT_SPECIFICATION.md) — Product scope, core user stories, functional & non-functional requirements, and Devvit platform constraints.
- [GAME_DESIGN.md](GAME_DESIGN.md) — Aesthetic direction ("Optical Studio"), core spatial discovery loop, curated puzzle roster, reveal choreography, and anti-frustration design.
- [GAME_MECHANICS.md](GAME_MECHANICS.md) — 2-DOF spherical orbit/tilt rules, pointer inertia physics, Ghost View, Alignment Resonance, progressive hints, Practice Replay, and player state diagram.
- [USER_EXPERIENCE.md](USER_EXPERIENCE.md) — Feed splash launch, HUD hierarchy, progressive hints UX, reveal/social sharing workflow, and accessibility coverage.
- [RESPONSIVE_DESIGN.md](RESPONSIVE_DESIGN.md) — Mobile portrait (`375px` / `390px`) and desktop viewport engineering, square normalized projection framing, and touch containment.

### 2. Architecture & Computational Engine
- [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) — End-to-end Devvit Web architecture, client/shared/server module boundaries, and request/response lifecycle diagrams.
- [FRONTEND_ARCHITECTURE.md](FRONTEND_ARCHITECTURE.md) — Dual entrypoints (`splash.html`, `game.html`), `useParallaxController` RAF loop vs throttled React HUD state, and pointer state machine.
- [BACKEND_ARCHITECTURE.md](BACKEND_ARCHITECTURE.md) — Hono routing structure, Reddit identity resolution, `dailyService` orchestration, and memory-backed Redis test isolation.
- [GAME_ENGINE.md](GAME_ENGINE.md) — Mathematical specification for vector math, gimbal-lock-free spherical camera basis, ray-extruded 3D prisms, RMS alignment, and Canvas 2D painter's sort renderer.
- [SCORING_SYSTEM.md](SCORING_SYSTEM.md) — Deterministic `100–1000` scoring breakdown, hint penalties, worked examples, and composite leaderboard tie-breaker encoding.
- [DAILY_PUZZLE_SYSTEM.md](DAILY_PUZZLE_SYSTEM.md) — UTC daily rollover math (`DAILY_EPOCH_UTC = '2026-12-01'`), 7-puzzle catalog metadata, and mathematical validation gates.

### 3. Data, API, Platform & Security
- [DATA_MODEL.md](DATA_MODEL.md) — TypeScript schemas, coordinate conventions, and API/persistence payload contracts.
- [REDIS_PERSISTENCE.md](REDIS_PERSISTENCE.md) — Complete `parallax:v1:*` Redis key inventory, atomic concurrency primitives (`NX`, `incrBy`, `hSetNX`), and idempotency guarantees.
- [API_REFERENCE.md](API_REFERENCE.md) — Full specification of `/api/*` gameplay endpoints and `/internal/*` Devvit lifecycle endpoints with status codes and payloads.
- [SECURITY_AND_VALIDATION.md](SECURITY_AND_VALIDATION.md) — Threat model, trust boundary diagram, server-authoritative pose verification, spoiler withholding, and guest mode isolation.
- [REDDIT_DEVVIT_INTEGRATION.md](REDDIT_DEVVIT_INTEGRATION.md) — `devvit.json` permissions/entrypoints, inline splash expansion, moderator menu, `onAppInstall`, `daily-post` scheduler, and comment sharing.

### 4. Engineering Quality, Operations & Evolution
- [TESTING_AND_QUALITY.md](TESTING_AND_QUALITY.md) — Automated unit test suite (`35` tests across `7` suites), mathematical puzzle validator (`7/7`), CI pipeline, and unverified manual/device checks.
- [DEPLOYMENT.md](DEPLOYMENT.md) — Local environment setup, GitHub Actions CI, private Devvit upload/install workflow, and production publish checklist.
- [CONFIGURATION.md](CONFIGURATION.md) — Repository scripts, TypeScript composite references, ESLint 10 rules, Vite 8 + Tailwind CSS 4 setup, and CSS design tokens.
- [TROUBLESHOOTING.md](TROUBLESHOOTING.md) — Documented fixes and workarounds for Devvit CLI OAuth, non-TTY playtest issues, iframe restrictions, and camera lock recovery.
- [CONTRIBUTING.md](CONTRIBUTING.md) — Strict TypeScript/Devvit coding standards, puzzle authoring workflow, validation checklist, and prohibited shortcuts.
- [CHANGELOG.md](CHANGELOG.md) — Chronological engineering and private release history (`v0.0.1`–`v0.0.5` + documentation overhaul).
- [LIMITATIONS_AND_ROADMAP.md](LIMITATIONS_AND_ROADMAP.md) — Transparent assessment of current scope limits, unverified runtime checks, and future engineering roadmap.

### 5. Architecture Decision Records & Audit
- [ADR-001: Technology Stack](adr/ADR-001-TECHNOLOGY-STACK.md) — Devvit Web + React 19 + Hono + Canvas 2D selection.
- [ADR-002: Custom Zero-Dependency 3D Projection Engine](adr/ADR-002-CUSTOM-PROJECTION-ENGINE.md) — Ray-extruded prisms and custom projection math over external WebGL engines.
- [ADR-003: Server-Side Pose & Score Validation](adr/ADR-003-SERVER-SIDE-SCORE-VALIDATION.md) — Independent server re-projection and atomic Redis idempotency.
- [DOCUMENTATION_AUDIT_REPORT.md](DOCUMENTATION_AUDIT_REPORT.md) — Source-to-documentation traceability matrix, link/Mermaid verification results, and mission compliance record.
