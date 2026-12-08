# Deployment & Release Operations

---

## 1. Environment Prerequisites

- **Node.js:** `>= 24.0.0` (`package.json` `engines`, pinned in `.nvmrc` to `24.18.0`) — required for native `--experimental-strip-types` test/script execution without Babel or `ts-node`.
- **Package Manager:** `npm` (locked via `package-lock.json`).
- **Reddit Developer CLI:** `devvit` `0.15.4` (included in `package.json` dependencies, invoked via `npx devvit` or npm scripts).
- **Authenticated Reddit Developer Account:** Needed only for `upload`, `install`, `logs`, or `playtest`.

---

## 2. Local Build & Pre-Deploy Gate

Run the full local quality gate before any Devvit upload:

```bash
npm ci
npm run test:types
npm run lint
npm run test:unit
npm run validate:puzzles
npm run build
```

All generated artifacts write cleanly into `dist/client/` (`splash.html`, `game.html`, bundled assets) and `dist/server/index.cjs`.

---

## 3. Private Development Deployment Workflow (Verified Working)

Because `npx devvit playtest` has known CLI constraints in non-interactive shells or prerelease upload contexts (see [TROUBLESHOOTING.md](TROUBLESHOOTING.md)), PARALLAX private deployments use explicit build + upload + install + log streaming:

1. **Authenticate Once:**
   ```bash
   npm run login
   ```
2. **Type-check, Lint & Upload Private Development Version:**
   ```bash
   npm run deploy
   # Executes: npm run test:types && npm run lint && devvit upload
   ```
   *(Run `npm run build` beforehand if verifying `dist/` contents manually; `devvit upload` also invokes build configuration from `devvit.json`.)*
3. **Install Uploaded Version into Private Test Subreddit (`r/parallax_daily_dev`):**
   ```bash
   npx devvit install parallax_daily_dev parallax-daily@<version>
   ```
4. **Stream Live Devvit Server Logs:**
   ```bash
   npx devvit logs parallax_daily_dev --show-timestamps
   ```

---

## 4. CI Automation (`.github/workflows/ci.yaml`)

Continuous Integration validates every `push` and `pull_request` on `main` across four parallel checks on Node `24.18.0`:
- Type-check (`npm run test:types`)
- Lint (`npm run lint`)
- Unit & integration tests (`npm run test:unit`)
- Production Vite bundle (`npm run build`)

---

## 5. Production Release & Public Publish Guardrail

- **`npm run launch` (`npm run deploy && devvit publish`):** Do **NOT** execute `devvit publish` until:
  1. All CI checks pass (`test:types`, `lint`, `test:unit`, `validate:puzzles`, `build`).
  2. Live browser and physical mobile touch verification completes against the latest private version (`v0.0.5` live check currently **UNVERIFIED**).
  3. Subreddit moderator post creation (`Create PARALLAX Daily Post`) and UTC scheduler output are verified cleanly on `r/parallax_daily_dev`.
