# System Architecture

PARALLAX is architected as a **dual-runtime deterministic Devvit Web application** built from three cleanly separated TypeScript packages (`shared/`, `client/`, `server/`) compiled via Vite 8.

---

## 1. High-Level System Diagram

```mermaid
flowchart LR
    subgraph Reddit["Reddit Platform & Client Iframe"]
        Splash["splash.html / splash.tsx (Inline Card)"]
        Game["game.html / game.tsx (Expanded Game)"]
        Ctrl["useParallaxController + cameraInput"]
        Canvas["Canvas 2D Renderer (renderer.ts)"]
        Splash -->|"requestExpandedMode"| Game
        Game --> Ctrl
        Ctrl --> Canvas
    end

    subgraph Shared["Shared Deterministic Engine (src/shared)"]
        Geom["vec3 / camera / projection / alignment"]
        Puz["catalog / schedule / scoring / validation"]
    end

    subgraph Server["Devvit Serverless Hono Backend (src/server)"]
        API["/api/* (api.ts)"]
        Int["/internal/* (menu, triggers, scheduler)"]
        Svc["dailyService.ts + post.ts"]
        API --> Svc
        Int --> Svc
    end

    subgraph Infra["Devvit Managed Services"]
        Redis["Devvit Redis (parallax:v1:*)"]
        RedditAPI["Reddit Custom Post & Comment API"]
    end

    Ctrl -->|"3D projection + alignment"| Geom
    Svc -->|"Authoritative re-verification"| Geom
    Svc -->|"UTC schedule & score formula"| Puz
    Game -->|"HTTPS JSON (/api/daily, /hint, /submit, /share-comment)"| API
    Svc -->|"Atomic NX, incrBy, hSetNX, zAdd"| Redis
    Svc -->|"submitCustomPost / submitComment"| RedditAPI
```

---

## 2. Core Architectural Pillars

### A. Single Source of Truth in `src/shared/`
Instead of re-implementing camera math or scoring separately on the client and server, both runtimes import the exact same strict TypeScript modules:
- `src/shared/geometry/`: Vector algebra (`vec3.ts`), spherical camera basis (`camera.ts`), ray projection (`projection.ts`), and normalized vertex RMS evaluation (`alignment.ts`).
- `src/shared/puzzles/`: `catalog.ts`, `schedule.ts`, `scoring.ts`, `validation.ts`.
- `src/shared/api.ts`: Canonical request/response union types shared over JSON HTTP endpoints.

### B. Split Rendering & UI Reconciliation (`src/client/`)
- **Hot Loop (`60 fps`):** Pointer drags, inertia steps, `evaluateAlignment`, and `renderParallaxScene` mutate refs inside `useParallaxController.ts` and draw directly onto `<canvas>` inside `requestAnimationFrame` only when `dirtyRef` or reveal/inertia animations are active.
- **Cold UI Sync (`~15 Hz` max):** React state (`HudState`) is throttled (`66 ms` cadence) via `syncHudRef` so telemetry badges (`Orbit`, `Tilt`, `Resonance`) stay responsive without forcing React DOM diffs on every touch move event.

### C. Thin HTTP Adapters Over Testable Domain Services (`src/server/`)
- `src/server/index.ts` composes Hono sub-routers (`/api`, `/internal/menu`, `/internal/triggers`, `/internal/scheduler`).
- `src/server/routes/api.ts` extracts Devvit `context` (`postId`, `userId`, `reddit.getCurrentUsername()`), validates JSON field types safely, and delegates to pure-service functions accepting an abstract `RedisStore` (`src/server/core/storage.ts`).
- Passing `createMemoryRedisStore()` lets `src/server/server.test.ts` test concurrency, streaks, hints, leaderboard tie-breakers, and Canvas slot races deterministically in Node without mocks of internal logic.

---

## 3. End-to-End Request Lifecycle

```mermaid
sequenceDiagram
    participant U as Player (Reddit WebView)
    participant C as Client (game.tsx / Controller)
    participant S as Hono API (/api/*)
    participant D as dailyService.ts
    participant R as Devvit Redis

    U->>C: Opens PARALLAX post (splash -> requestExpandedMode)
    C->>S: GET /api/daily
    S->>D: getDailyState(store, identity)
    D->>R: Read hints, completion, stats, lb, canvas
    R-->>D: Persisted user & community records
    D-->>S: DailyInitResponse (withholds solution if unsolved)
    S-->>C: 200 JSON (fragments + startPose)

    loop Spatial Discovery
        U->>C: Drag / Keys / Stepper
        C->>C: cameraInput + evaluateAlignment + Canvas 2D draw
    end

    opt Progressive Hint Requested
        U->>C: Click Hint 1 / 2 / 3
        C->>S: POST /api/hint (dateKey, hintLevel, yawDeg, pitchDeg)
        S->>D: Compute DirectionalCue + store HintState in Redis
        D-->>C: 200 HintResponse
    end

    C->>S: POST /api/submit (pose, adjustments, elapsedSeconds)
    S->>D: Re-run evaluateAlignment & calculateScore
    alt Pose Not Aligned
        D-->>C: 422 not_aligned
    else Pose Aligned (Authentic)
        D->>R: SET NX solveLock + INCR canvasSeq + ZADD lb + SET completion/stats
        D-->>C: 200 SubmitSuccessResponse (title, description, rank, slot)
        C->>U: Perfect Reveal animation & RevealPanel
    end
```

---

## 4. Build & Packaging Topology

Configured in `vite.config.ts`, `devvit.json`, and `tools/tsconfig.*.json`:
- **Client Bundle (`dist/client/`):** Vite compiles `splash.html` (`splash.tsx`) and `game.html` (`game.tsx`) with Tailwind CSS v4 (`@tailwindcss/vite`) into isolated static HTML + JS + CSS assets served inside Reddit's iframe (`post.dir: "dist/client"`).
- **Server Bundle (`dist/server/index.cjs`):** `@devvit/start/vite` compiles `src/server/index.ts` into a CommonJS serverless bundle executed by Devvit (`server.entry: "index.cjs"`).
- **Shared Verification:** `tsc --build` type-checks all five project references (`shared`, `client`, `server`, `vite`, `tests`) before any private upload (`npm run deploy`).

Next: [FRONTEND_ARCHITECTURE.md](FRONTEND_ARCHITECTURE.md) | [BACKEND_ARCHITECTURE.md](BACKEND_ARCHITECTURE.md)
