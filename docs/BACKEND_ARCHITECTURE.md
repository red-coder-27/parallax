# Backend Architecture

The PARALLAX backend is a stateless serverless **Hono** application (`src/server/`) running inside Devvit's Node runtime, backed exclusively by **Devvit Redis** and **Devvit Reddit APIs**.

---

## 1. Hono Application & Route Topology

In `src/server/index.ts`, two route trees are mounted and exported via `@hono/node-server` (`createServer`, `getServerPort()`):
- `/api` → `src/server/routes/api.ts`: Player-facing JSON endpoints (`GET /api/daily`, `POST /api/hint`, `POST /api/submit`, `POST /api/share-comment`).
- `/internal` → Devvit platform webhooks (`devvit.json`):
  - `/internal/menu` (`src/server/routes/menu.ts`): Moderator menu post creation.
  - `/internal/triggers` (`src/server/routes/triggers.ts`): `onAppInstall` automatic post seeding.
  - `/internal/scheduler` (`src/server/routes/scheduler.ts`): `0 0 * * *` UTC cron post creation.

---

## 2. Backend Execution Sequence

```mermaid
sequenceDiagram
    participant H as Hono Router (routes/api.ts)
    participant Ctx as Devvit Context & Reddit SDK
    participant Svc as Core Service (dailyService.ts)
    participant Shared as Shared Geometry & Scoring
    participant Redis as RedisStore / Devvit Redis

    H->>Ctx: Read context.postId, context.userId
    alt userId present
        H->>Ctx: reddit.getCurrentUsername()
    else Guest / Logged-out
        H->>H: Fallback username = "guest"
    end
    H->>Svc: submitCompletion(store, identity, payload)
    Svc->>Shared: getDailyPuzzleForDateKey(activeDateKey)
    Svc->>Redis: GET completion(dateKey, userId)
    alt Already Completed
        Svc-->>H: 200 alreadyCompleted=true (idempotent)
    else First Solve Attempt
        Svc->>Shared: sanitizePose -> createCameraBasis -> evaluateAlignment
        alt !alignment.isAligned
            Svc-->>H: 422 not_aligned (alignmentScore, rmsError, maxError)
        else Aligned
            Svc->>Redis: GET hints(dateKey, userId)
            Svc->>Shared: calculateScore(rmsError, tolerance, adjustmentCount, hints)
            Svc->>Redis: SET solveLock NX -> INCR canvasSeq -> hSetNX canvasTiles
            Svc->>Redis: SET completion & stats, ZADD leaderboard, HSET leaderboardMeta
            Svc-->>H: 200 status="solved", alreadyCompleted=false
        end
    end
```

---

## 3. Core Services & Responsibilities

### `src/server/routes/api.ts`
- **Context Guard:** Returns `400` if `context.postId` is missing on `/daily`, `/hint`, `/submit`, or `401` if `context.postId` or `context.userId` is absent on `/share-comment`.
- **Safe Body Parsing:** Uses an `isRecord()` type guard and explicit type checks (avoiding `as any` casts), normalizing malformed numeric inputs to `Number.NaN` so `dailyService.ts` rejects them cleanly with `400`.
- **Reddit Comment Sharing:** Inside `/share-comment`, verifies completion existence directly from Redis (`parallax:v1:completion:${activeDateKey}:${userId}`) before calling `reddit.submitComment({ id: postId, text, runAs: 'USER' })`.

### `src/server/core/dailyService.ts`
- **Spoiler Control:** Returns `PublicPuzzleMeta` (omitting `title`, `description`, `discussionPrompt`, `solutionPose`) until `completion !== null`.
- **Idempotency & Concurrency:** Guards write paths with atomic `SET ... NX` (`keys.solveLock`) and a `6 × 10ms` bounded poll loop if a concurrent request already holds the lock.
- **Guest Isolation:** Unauthenticated requests (`userId === undefined`) still run full alignment validation and return reveal information locally (`tileSlot: null`, `rank: null`, `stats: EMPTY_STATS`) without writing any key in Redis.
- **Streak Rules:** Compares `prevStats.lastSolvedDateKey` against `yesterdayKey` (computed cleanly in UTC milliseconds) to increment streaks, keep today's streak unchanged on duplicate access, or reset to `1` after missed days.

### `src/server/core/storage.ts`
- Defines the narrow `RedisStore` contract (`get`, `set`, `incrBy`, `hGet`, `hSet`, `hSetNX`, `hGetAll`, `zAdd`, `zRange`, `zCard`, `zRank`) satisfied identically by Devvit's `redis` client and `createMemoryRedisStore()`.

### `src/server/core/post.ts`
- Shared helper calling `reddit.submitCustomPost({ title: "PARALLAX #N — YYYY-MM-DD (Difficulty)", entry: "default" })` used by menu, install trigger, and daily scheduler.

Next: [API_REFERENCE.md](API_REFERENCE.md) | [REDIS_PERSISTENCE.md](REDIS_PERSISTENCE.md)
