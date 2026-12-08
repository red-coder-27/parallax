# ADR-003: Server-Side Pose Re-Projection & Atomic Score Validation

- **Status:** Accepted *(enforced across `src/server/routes/api.ts`, `src/server/core/dailyService.ts`, and `src/server/server.test.ts`)*
- **Date:** 2026-12-08 *(documentation baseline)*

## Context

Daily puzzle games hosted on public Reddit leaderboards face trivial tampering if the client sends `score: 1000` or `solved: true` over HTTP. Furthermore, progressive hints (`-75`, `-100`, `-150`), Practice Replay loops, concurrent double-clicks, and THE DAILY CANVAS tile slots must remain consistent under adversarial or race-condition traffic.

## Decision

Enforce strict **server-authoritative verification and state transitions**:
1. The client submits only `(dateKey, yawDeg, pitchDeg, adjustmentCount, elapsedSeconds)`.
2. The server looks up the UTC daily puzzle independently (`formatUtcDateKey()`), re-runs `evaluateAlignment()`, rejects unaligned poses with HTTP `422 not_aligned`, and withholds `title`, `description`, `discussionPrompt`, and `solutionPose` until verified.
3. Hints are recorded in Redis (`POST /api/hint`) prior to solve; `submitCompletion()` calculates `ScoreBreakdown` strictly from Redis `HintState`.
4. First-solve persistence uses an atomic Redis `SET ... NX` solve lock (`parallax:v1:lock:${dateKey}:${userId}`), sequential `incrBy` + `hSetNX` tile slot claiming, and existing-completion checks so Practice Replay or concurrent clicks cannot duplicate leaderboard or canvas state.

## Alternatives Considered

1. **Client-Evaluated Completion with Signature Token:** Any client-side secret inside a browser bundle can be extracted from source or DevTools memory.
2. **Check-Then-Set Redis Writes Without `NX` Lock:** Vulnerable to race conditions where rapid parallel `POST /api/submit` calls increment `canvasSeq` and `totalSolved` twice.

## Consequences

### Positive
- Impossible to forge a score or claim a Daily Canvas tile without producing camera angles that mathematically project within `rmsThreshold = 0.036` and `maxVertexThreshold = 0.068`.
- Duplicate tabs, impatient double-taps, and post-solve Practice Replays never overwrite official scores or streaks.

### Negative / Tradeoffs
- Submitting completion incurs one serverless round-trip (`POST /api/submit`) before revealing the hidden sculpture title (`RevealPanel`).
- `/api/daily` must still deliver `fragments` (including `targetVertices`) so the client Canvas can render fragments and Ghost View smoothly at `60 fps`, leaving local geometric solving technically possible for someone analyzing raw JSON payloads offline.

## Code Evidence
- [src/server/core/dailyService.ts](../../src/server/core/dailyService.ts), [src/server/routes/api.ts](../../src/server/routes/api.ts), [src/server/server.test.ts](../../src/server/server.test.ts)
