# Redis Persistence & Concurrency Design

PARALLAX uses **Devvit Managed Redis** (`redis` from `@devvit/web/server`) wrapped behind the `RedisStore` interface (`src/server/core/storage.ts`). All keys use the `parallax:v1:` namespace prefix.

---

## 1. Key Inventory

Sources: `src/server/core/dailyService.ts:71-83`, `src/server/routes/scheduler.ts:11`

| Key Pattern | Redis Type | Producer | Consumer | Value Schema / Semantics |
| :--- | :--- | :--- | :--- | :--- |
| `parallax:v1:hints:{dateKey}:{userId}` | String (JSON) | `POST /api/hint` | `GET /api/daily`, `POST /api/submit` | Serialized `HintState` (`directionUsed`, `elevationUsed`, `ghostBoostUsed`). Written only if no completion exists yet. |
| `parallax:v1:lock:{dateKey}:{userId}` | String (`"1"`) | `POST /api/submit` | `POST /api/submit` | Atomic write mutex acquired via `SET ... NX` before claiming canvas slots or mutating stats. |
| `parallax:v1:completion:{dateKey}:{userId}` | String (JSON) | `POST /api/submit` | `GET /api/daily`, `POST /api/hint`, `POST /api/submit`, `POST /api/share-comment` | Immutable daily `CompletionRecord` for one authenticated Redditor on one UTC date. |
| `parallax:v1:stats:{userId}` | String (JSON) | `POST /api/submit` | `GET /api/daily`, `POST /api/share-comment` | `PlayerStats`: streak counters, `totalSolved`, `bestScore`, `lastSolvedDateKey`, latest 7 solves. |
| `parallax:v1:lb:{dateKey}` | Sorted Set (`ZSET`) | `POST /api/submit` | `GET /api/daily`, `POST /api/submit` | Member: `userId`. Score: composite `totalScore * 10000 + (9999 - elapsedSeconds)`. Top `20` fetched in reverse rank order. |
| `parallax:v1:lbmeta:{dateKey}` | Hash (`HSET`) | `POST /api/submit` | `GET /api/daily`, `POST /api/submit` | Field: `userId`. Value: JSON `{ username, totalScore, elapsedSeconds, hintsUsedCount }`. |
| `parallax:v1:canvas:seq:{dateKey}` | String Counter | `POST /api/submit` | `GET /api/daily`, `POST /api/submit` | Incremented atomically via `incrBy(..., 1)` once per solved user; `seq - 1` yields sequential tile index (`contributorCount`). |
| `parallax:v1:canvas:tiles:{dateKey}` | Hash (`HSETNX`) | `POST /api/submit` | `GET /api/daily`, `POST /api/submit` | Fields `"0"` through `"35"` storing `{ username, totalScore, hintsUsedCount }`. |
| `parallax:v1:daily_post_created:{dateKey}` | String (`"1"`) | `POST /internal/scheduler/daily-post` | `daily-post` cron | `SET ... NX` idempotency guard ensuring at most one scheduled post is submitted per UTC date. |

*Note: Keys are scoped cleanly by UTC `dateKey` (`YYYY-MM-DD`) and currently have no explicit TTL expiration applied (`store.set` without `expiration`), preserving historical daily records and streaks across days.*

---

## 2. Concurrency & Idempotency Mechanisms

### Duplicate Completion Prevention
1. **Fast Path Check:** If `parallax:v1:completion:{dateKey}:{userId}` already parses validly at the top of `submitCompletion`, the server immediately returns `alreadyCompleted: true` with current leaderboard/canvas data and exits without touching stats or slots.
2. **Atomic Lock (`NX`):** When two simultaneous `POST /api/submit` requests race before the completion string is written, only one wins `store.set(keys.solveLock(dateKey, userId), '1', { nx: true })`.
3. **Loser Recovery Poll:** The losing concurrent request polls `keys.completion` up to `6` times (`10 ms` intervals) to return the winner's committed `CompletionRecord` with `alreadyCompleted: true`, or fails cleanly with HTTP `400` (`Duplicate submission already in progress; please retry.`) without double-incrementing `canvasSeq`, `totalSolved`, or `currentStreak`.

### Atomic Daily Canvas Claiming
- `seq = await store.incrBy(keys.canvasSeq(dateKey), 1)` runs strictly after acquiring the per-user `solveLock`.
- `claimedSlot = seq - 1`. If `claimedSlot < 36` (`DAILY_CANVAS_SLOTS`), `store.hSetNX` writes tile metadata once into field `String(claimedSlot)`.
- Solvers beyond slot `35` keep `tileSlot = null` while `contributorCount` (`seq`) still increments so the UI renders `+{overflowCount} resonance`.

---

## 3. Local In-Memory Redis (`createMemoryRedisStore`)

`src/server/core/storage.ts` implements an exact in-memory simulation of the used `RedisStore` methods (`get`, `set` with `nx`/`xx`, `incrBy`, `hGet`, `hSet`, `hSetNX`, `hGetAll`, `zAdd`, `zRange` by rank/score/lex with reverse & limits, `zCard`, `zRank`). `src/server/server.test.ts` runs parallel `Promise.all` submission races directly against this implementation.
