# ADR-001: Technology Stack Selection (Devvit Web, React 19, Hono, Canvas 2D)

- **Status:** Accepted *(rationale documented from repository structure, `package.json`, `devvit.json`, and `AGENTS.md`)*
- **Date:** 2026-12-08 *(documentation baseline)*

## Context

PARALLAX must run smoothly inside Reddit feed cards and expanded post iframes on both desktop browsers and constrained mobile Reddit WebViews (`375px` portrait), while enforcing server-authoritative persistence, user comment sharing, and UTC daily post automation without external infrastructure.

## Decision

Adopt the native **Devvit Web** (`0.15.4`) stack combining:
- **Client UI:** React `19.3.1` + Tailwind CSS `4.3.5` (`@tailwindcss/vite`)
- **Graphics Surface:** Native browser HTML5 **Canvas 2D**
- **Server Runtime:** **Hono** `4.13.17` on Devvit serverless Node (`@hono/node-server`)
- **State Store:** **Devvit Managed Redis** via `redis` (`@devvit/web/server`)
- **Verification Toolchain:** Composite strict TypeScript `6.0.3` + Node `24` built-in test runner (`--experimental-strip-types`)

## Alternatives Considered

1. **Legacy Devvit Blocks (`@devvit/public-api`):** Does not provide direct pixel-level `requestAnimationFrame` Canvas 2D rendering or smooth custom pointer drag inertia. Explicitly disallowed in `AGENTS.md`.
2. **External Backend + Database (e.g., PostgreSQL / Firebase):** Introduces third-party auth friction, network latency, and platform rule violations (`AGENTS.md` mandates native `redis`, `reddit`, and `context` only).
3. **Heavyweight Test Frameworks (Jest/Vitest):** Unnecessary dependency overhead given Node `>=24.0.0` runs TypeScript unit & integration suites natively (`npm run test:unit`).

## Consequences

### Positive
- Single-platform Reddit authentication (`context.userId`) and one-tap comment publishing (`SUBMIT_COMMENT`).
- Minimal bundle size and near-instant load for `splash.html` in Reddit's scrolling feed.
- Zero external hosting bills, secrets rotation for external DBs, or CORS complexity.

### Negative / Tradeoffs
- Local `/api/*` execution requires a Devvit `postId` context (`400` standalone), requiring `createMemoryRedisStore()` injection for unit/integration tests and private subreddit playtesting (`r/parallax_daily_dev`) for end-to-end verification.

## Code Evidence
- [package.json](../../package.json), [devvit.json](../../devvit.json), [src/server/index.ts](../../src/server/index.ts), [src/client/splash.tsx](../../src/client/splash.tsx)
