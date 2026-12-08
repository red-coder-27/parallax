# Security & Validation Architecture

PARALLAX assumes all browser inputs are untrusted. The server validates every solve mathematically, controls spoiler disclosure, enforces hint penalties from server state, and isolates guest sessions.

---

## 1. Trust Boundary Diagram

```mermaid
flowchart LR
    subgraph Untrusted["Untrusted Browser Iframe (src/client)"]
        UI["Telemetry Input (yawDeg, pitchDeg, adjustments, elapsedSeconds)"]
        LocalHints["Practice Mode Hints (Local Only)"]
    end

    subgraph Boundary["Server Verification Boundary (src/server/routes/api.ts)"]
        Ctx["Devvit Trusted Identity (context.postId, context.userId)"]
        Parse["Strict Body Type Guards (isRecord, Number.isFinite)"]
    end

    subgraph Authoritative["Trusted Server Domain (dailyService.ts + shared/)"]
        DateUTC["Server Clock (formatUtcDateKey)"]
        GeomCheck["Independent Projection & evaluateAlignment"]
        HintStore["Authoritative Redis HintState"]
        ScoreCalc["Deterministic calculateScore"]
        Lock["Atomic SET NX Solve Lock"]
    end

    UI -->|"JSON payload"| Parse
    Ctx --> Lock
    Parse --> DateUTC
    DateUTC --> GeomCheck
    GeomCheck -->|"422 not_aligned"| UI
    GeomCheck -->|"isAligned === true"| HintStore
    HintStore --> ScoreCalc
    ScoreCalc --> Lock
```

---

## 2. Threat Model & Implemented Controls

| Threat Vector | Mitigation in Code | Verified Location |
| :--- | :--- | :--- |
| **Forged Completion / Score Spoofing** | Client never sends `score`, `isSolved`, or `revealed`; it sends `(yawDeg, pitchDeg, adjustmentCount, elapsedSeconds)`. Server instantiates fragments from `catalog.ts` and runs `evaluateAlignment` independently (`422` on fail). | `submitCompletion()` (`dailyService.ts:461-490`) |
| **Bypassing Hint Penalties** | Server ignores client UI flags during scoring. `POST /api/hint` writes `parallax:v1:hints:{dateKey}:{userId}` before completion, and `submitCompletion()` calls `calculateScore` using `loadHints(store, ...)`. | `requestHint()` & `submitCompletion()` (`dailyService.ts:363-380, 502-508`) |
| **Duplicate Solves / Double Canvas Claims / Race Conditions** | Checks `keys.completion` first, then claims `keys.solveLock` via Redis `SET ... NX`. Concurrent losers poll up to 6 times (`10ms`) for the committed record or abort with `400`. | `dailyService.ts:428-459, 544-589` |
| **Practice Replay Overwriting Official Score** | If `completion` already exists in Redis, `/api/hint` does **not** overwrite `keys.hints` (`if (!existingCompletion)`), and `/api/submit` returns `alreadyCompleted: true` without recalculating or touching `stats`/`lb`/`canvas`. Client `practiceMode` also suppresses API calls. | `dailyService.ts:370-379, 428-458`, `useParallaxController.ts` |
| **Pre-Solve Spoiler Inspection via Network Tab** | `GET /api/daily` returns `PublicPuzzleMeta` with `revealed: null` until `completion !== null`. `title`, `description`, `discussionPrompt`, and `solutionPose` are withheld on the server. | `toPublicPuzzleMeta` / `toRevealedInfo` (`dailyService.ts:96-113, 302`) |
| **Local Clock Manipulation** | Client browser clock is never trusted for puzzle selection. Both `dateKey` checks in `/hint`, `/submit`, and `/share-comment` enforce `body.dateKey === formatUtcDateKey(now)` on the server. | `dailyService.ts:323-330, 407-414` |
| **Unverified Comment Spam / Forged Solve Share** | `/api/share-comment` requires authenticated `context.userId`, requires `body.dateKey === activeDateKey`, checks Redis `parallax:v1:completion:{dateKey}:{userId}` exists (`403` otherwise), trims/caps optional `note` to `280` chars, and formats the text server-side via `buildShareCommentText`. | `src/server/routes/api.ts:187-250` |
| **Telemetry Overflow / NaN Injection** | Coordinates checked with `Number.isFinite`; pose passes through `sanitizePose`; `adjustmentCount` clamped `[1, 10000]`; `elapsedSeconds` clamped `[1, 9999]`. | `api.ts`, `dailyService.ts:415-422, 492-499` |
| **Guest / Logged-Out Contamination** | Unauthenticated players (`!identity.userId`) get full verification and reveal UX (`rank: null`, `tileSlot: null`, `EMPTY_STATS`) without writing any Redis leaderboard, streak, hint, or canvas keys. | `dailyService.ts:510-541` |

---

## 3. Additional Privacy & Platform Posture

- **Zero External Databases or Trackers:** Uses only Devvit-managed Redis (`redis`) and Reddit user identity (`context.userId`, `reddit.getCurrentUsername()`).
- **Minimal Permissions (`devvit.json`):** Declares strictly `redis: true` and `reddit: { asUser: ["SUBMIT_COMMENT"] }` — triggered explicitly only when an authenticated user clicks **Post Result to Comments**.
- **CSP Compliance:** Zero inline `<script>` tags inside `splash.html` or `game.html`.
- **Untested / Out-of-Scope Areas:** Rate limiting beyond Devvit's platform layer is not custom-implemented in Hono (relying on Devvit edge limits and `SET NX` locks for state safety). Also note `/api/daily` deliberately returns `fragments` (required so the client can project and render the 3D sculpture locally); preventing static mathematical reverse-engineering of `fragments` on the client is an acknowledged inherent tradeoff of responsive client-side 60 fps 3D rendering.
