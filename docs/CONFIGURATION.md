# Configuration Reference

Complete inventory of build, lint, TypeScript, styling, and Devvit configuration in PARALLAX.

---

## 1. NPM Scripts (`package.json`)

| Script | Exact Command | Purpose |
| :--- | :--- | :--- |
| `npm run build` | `vite build` | Build client (`dist/client/`) and server (`dist/server/index.cjs`). |
| `npm run test:types` | `tsc --build` | Incremental composite TypeScript check across all 5 project configs. |
| `npm run lint` | `eslint "src/**/*.{ts,tsx}"` | Run ESLint flat config rules across client, server, shared, and tests. |
| `npm run test:unit` | `node --experimental-strip-types --no-warnings=ExperimentalWarning --test "src/**/*.test.ts"` | Execute all 35 Node built-in unit & integration tests. |
| `npm run validate:puzzles` | `node --experimental-strip-types --no-warnings=ExperimentalWarning tools/validate-puzzles.ts` | Run exhaustive geometric & uniqueness checks on `PUZZLE_CATALOG`. |
| `npm run prettier` | `prettier --write .` | Format repository files per `.prettierrc`. |
| `npm run login` | `devvit login` | Authenticate Devvit CLI locally. |
| `npm run dev` | `devvit playtest` | Interactive live Devvit playtest mode. |
| `npm run deploy` | `npm run test:types && npm run lint && devvit upload` | Verify types/lint and upload private Devvit app revision. |
| `npm run launch` | `npm run deploy && devvit publish` | Deploy and submit app for public Reddit review (**use only intentionally**). |

---

## 2. TypeScript Composite Architecture (`tsconfig.json` & `tools/`)

- **`tools/tsconfig.base.json`:** `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `allowImportingTsExtensions: true`, `rewriteRelativeImportExtensions: true`, `target: "ES2022"`.
- **`tools/tsconfig.shared.json`:** Lib `["WebWorker", "ES2023"]` so `src/shared/` stays strictly platform-agnostic (no Node-only or DOM-only globals).
- **`tools/tsconfig.client.json`:** Browser condition, references `tsconfig.shared.json`.
- **`tools/tsconfig.server.json`:** Node types, `exactOptionalPropertyTypes: false` (to accommodate Hono/Devvit typings), references `tsconfig.shared.json`.
- **`tools/tsconfig.tests.json`:** `noEmit: true`, `types: ["node"]`, checks `src/**/*.test.ts` and `tools/**/*.ts`.

---

## 3. ESLint & Formatting (`eslint.config.js`, `.prettierrc`)

- Enforces `js.configs.recommended` + `typescript-eslint` recommended across `src/server/`, `src/shared/`, `src/client/`, and `src/**/*.test.ts` with package-scoped `globals.node` vs `globals.browser`.
- Client TSX rules add `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`.
- Global strict rule: `'@typescript-eslint/no-floating-promises': 'error'`.

---

## 4. Vite & Tailwind (`vite.config.ts`, `src/client/index.css`)

- `vite.config.ts` chains `react()`, `tailwind()` (`@tailwindcss/vite` `4.3.5`), and `devvit()` (`@devvit/start/vite` `0.15.4`).
- `src/client/index.css` imports `@import 'tailwindcss';` and defines studio theme CSS variables:
  - `--px-bg: #080b12`
  - `--px-bg-elevated: #0f1420`
  - `--px-surface: #161d2e`
  - `--px-border: rgba(148, 163, 184, 0.16)`
  - `--px-text: #f1f5f9`
  - `--px-muted: #94a3b8`
  - `--px-accent: #38bdf8`
- Note: `.env` and `C:\Users\nithe\.devvit\token` contain local credentials/environment variables and are excluded from documentation and version control.
