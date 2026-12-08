import type {
  CompletionRecord,
  DailyCanvasState,
  DailyCanvasTile,
  DailyInitResponse,
  HintRequest,
  HintResponse,
  LeaderboardEntry,
  PlayerStats,
  PublicPuzzleMeta,
  RevealedPuzzleInfo,
  SubmitRejectedResponse,
  SubmitRequest,
  SubmitSuccessResponse,
} from '../../shared/api.ts';
import {
  computeDirectionalCue,
  evaluateAlignment,
} from '../../shared/geometry/alignment.ts';
import {
  createCameraBasis,
  sanitizePose,
} from '../../shared/geometry/camera.ts';
import {
  calculateScore,
  decodeLeaderboardScore,
  encodeLeaderboardScore,
} from '../../shared/puzzles/scoring.ts';
import {
  formatUtcDateKey,
  getDailyPuzzleForDateKey,
  getMsUntilNextUtcMidnight,
  parseUtcDateKey,
} from '../../shared/puzzles/schedule.ts';
import type { HintState, PuzzleDefinition } from '../../shared/puzzles/types.ts';
import { instantiatePuzzleFragments } from '../../shared/puzzles/validation.ts';
import type { RedisStore } from './storage.ts';

export const DAILY_CANVAS_SLOTS = 36;
const LEADERBOARD_LIMIT = 20;
const MS_PER_DAY = 86_400_000;

export type UserIdentity = {
  readonly userId: string | undefined;
  readonly username: string;
  readonly postId: string;
};

type LeaderboardMetaRecord = {
  readonly username: string;
  readonly totalScore: number;
  readonly elapsedSeconds: number;
  readonly hintsUsedCount: number;
};

const EMPTY_HINTS: HintState = {
  directionUsed: false,
  elevationUsed: false,
  ghostBoostUsed: false,
};

const EMPTY_STATS: PlayerStats = {
  currentStreak: 0,
  bestStreak: 0,
  totalSolved: 0,
  bestScore: 0,
  lastSolvedDateKey: null,
  recentHistory: [],
};

const keys = {
  hints: (dateKey: string, userId: string) =>
    `parallax:v1:hints:${dateKey}:${userId}`,
  solveLock: (dateKey: string, userId: string) =>
    `parallax:v1:lock:${dateKey}:${userId}`,
  completion: (dateKey: string, userId: string) =>
    `parallax:v1:completion:${dateKey}:${userId}`,
  stats: (userId: string) => `parallax:v1:stats:${userId}`,
  leaderboard: (dateKey: string) => `parallax:v1:lb:${dateKey}`,
  leaderboardMeta: (dateKey: string) => `parallax:v1:lbmeta:${dateKey}`,
  canvasSeq: (dateKey: string) => `parallax:v1:canvas:seq:${dateKey}`,
  canvasTiles: (dateKey: string) => `parallax:v1:canvas:tiles:${dateKey}`,
};

const safeJsonParse = <T>(raw: string | undefined): T | null => {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const toPublicPuzzleMeta = (puzzle: PuzzleDefinition): PublicPuzzleMeta => ({
  id: puzzle.id,
  number: puzzle.number,
  category: puzzle.category,
  difficulty: puzzle.difficulty,
  accentHex: puzzle.accentHex,
  revealStyle: puzzle.revealStyle,
  startPose: puzzle.startPose,
  projection: puzzle.projection,
  tolerance: puzzle.tolerance,
});

const toRevealedInfo = (puzzle: PuzzleDefinition): RevealedPuzzleInfo => ({
  title: puzzle.title,
  description: puzzle.description,
  discussionPrompt: puzzle.discussionPrompt,
  solutionPose: puzzle.solutionPose,
});

const getPreviousUtcDateKey = (dateKey: string): string => {
  const ms = parseUtcDateKey(dateKey);
  if (ms === null) {
    return '';
  }
  return formatUtcDateKey(new Date(ms - MS_PER_DAY));
};

const loadHints = async (
  store: RedisStore,
  dateKey: string,
  userId: string | undefined
): Promise<HintState> => {
  if (!userId) {
    return EMPTY_HINTS;
  }
  const parsed = safeJsonParse<HintState>(
    await store.get(keys.hints(dateKey, userId))
  );
  if (!parsed) {
    return EMPTY_HINTS;
  }
  return {
    directionUsed: Boolean(parsed.directionUsed),
    elevationUsed: Boolean(parsed.elevationUsed),
    ghostBoostUsed: Boolean(parsed.ghostBoostUsed),
  };
};

const loadPlayerStats = async (
  store: RedisStore,
  userId: string | undefined
): Promise<PlayerStats> => {
  if (!userId) {
    return EMPTY_STATS;
  }
  const parsed = safeJsonParse<PlayerStats>(
    await store.get(keys.stats(userId))
  );
  if (!parsed) {
    return EMPTY_STATS;
  }
  return {
    currentStreak: Number.isFinite(parsed.currentStreak)
      ? parsed.currentStreak
      : 0,
    bestStreak: Number.isFinite(parsed.bestStreak) ? parsed.bestStreak : 0,
    totalSolved: Number.isFinite(parsed.totalSolved) ? parsed.totalSolved : 0,
    bestScore: Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
    lastSolvedDateKey: parsed.lastSolvedDateKey ?? null,
    recentHistory: Array.isArray(parsed.recentHistory)
      ? parsed.recentHistory
      : [],
  };
};

const loadLeaderboard = async (
  store: RedisStore,
  dateKey: string,
  currentUserId: string | undefined
): Promise<{
  readonly entries: readonly LeaderboardEntry[];
  readonly totalPlayers: number;
  readonly rank: number | null;
}> => {
  const lbKey = keys.leaderboard(dateKey);
  const metaKey = keys.leaderboardMeta(dateKey);
  const [rawTop, rawMeta, totalPlayers, userAscRank] = await Promise.all([
    store.zRange(lbKey, 0, LEADERBOARD_LIMIT - 1, {
      by: 'rank',
      reverse: true,
    }),
    store.hGetAll(metaKey),
    store.zCard(lbKey),
    currentUserId ? store.zRank(lbKey, currentUserId) : Promise.resolve(undefined),
  ]);

  const entries: LeaderboardEntry[] = rawTop.map((row, idx) => {
    const meta = safeJsonParse<LeaderboardMetaRecord>(rawMeta[row.member]);
    const decoded = decodeLeaderboardScore(row.score);
    return {
      rank: idx + 1,
      username: meta?.username ?? 'Redditor',
      totalScore: meta?.totalScore ?? decoded.totalScore,
      elapsedSeconds: meta?.elapsedSeconds ?? decoded.elapsedSeconds,
      hintsUsedCount: meta?.hintsUsedCount ?? 0,
      isCurrentUser: currentUserId !== undefined && row.member === currentUserId,
    };
  });

  const rank =
    userAscRank !== undefined && totalPlayers > 0
      ? totalPlayers - userAscRank
      : null;

  return {
    entries,
    totalPlayers,
    rank,
  };
};

const loadDailyCanvas = async (
  store: RedisStore,
  dateKey: string,
  accentHex: string,
  userTileSlot: number | null
): Promise<DailyCanvasState> => {
  const [seqStr, rawTiles] = await Promise.all([
    store.get(keys.canvasSeq(dateKey)),
    store.hGetAll(keys.canvasTiles(dateKey)),
  ]);
  const contributorCount = Math.max(0, Number.parseInt(seqStr ?? '0', 10) || 0);
  const tiles: DailyCanvasTile[] = [];
  for (const [slotStr, rawVal] of Object.entries(rawTiles)) {
    const slot = Number.parseInt(slotStr, 10);
    const parsed = safeJsonParse<{
      username: string;
      totalScore: number;
      hintsUsedCount: number;
    }>(rawVal);
    if (
      Number.isInteger(slot) &&
      slot >= 0 &&
      slot < DAILY_CANVAS_SLOTS &&
      parsed
    ) {
      tiles.push({
        slot,
        username: parsed.username,
        totalScore: parsed.totalScore,
        hintsUsedCount: parsed.hintsUsedCount,
      });
    }
  }
  tiles.sort((a, b) => a.slot - b.slot);

  return {
    dateKey,
    totalSlots: DAILY_CANVAS_SLOTS,
    contributorCount,
    accentHex,
    tiles,
    userTileSlot,
  };
};

/**
 * Load the initial daily game state for a player (guest or authenticated Redditor).
 */
export const getDailyState = async (
  store: RedisStore,
  identity: UserIdentity,
  now: Date = new Date()
): Promise<DailyInitResponse> => {
  const dateKey = formatUtcDateKey(now);
  const { dayNumber, puzzle } = getDailyPuzzleForDateKey(dateKey);
  const fragments = instantiatePuzzleFragments(puzzle);

  const [hints, completionRaw, stats, lb] = await Promise.all([
    loadHints(store, dateKey, identity.userId),
    identity.userId
      ? store.get(keys.completion(dateKey, identity.userId))
      : Promise.resolve(undefined),
    loadPlayerStats(store, identity.userId),
    loadLeaderboard(store, dateKey, identity.userId),
  ]);

  const completion = safeJsonParse<CompletionRecord>(completionRaw);
  const dailyCanvas = await loadDailyCanvas(
    store,
    dateKey,
    puzzle.accentHex,
    completion?.tileSlot ?? null
  );

  return {
    dateKey,
    dayNumber,
    nextResetAtMs: now.getTime() + getMsUntilNextUtcMidnight(now),
    postId: identity.postId,
    username: identity.username,
    authenticated: Boolean(identity.userId),
    puzzle: toPublicPuzzleMeta(puzzle),
    fragments,
    hints,
    completion,
    revealed: completion ? toRevealedInfo(puzzle) : null,
    rank: lb.rank,
    totalPlayers: lb.totalPlayers,
    stats,
    leaderboard: lb.entries,
    dailyCanvas,
  };
};

/**
 * Issue a server-computed hint and record hint usage authoritatively in Redis.
 */
export const requestHint = async (
  store: RedisStore,
  identity: UserIdentity,
  body: HintRequest,
  now: Date = new Date()
): Promise<
  | { readonly ok: true; readonly data: HintResponse }
  | { readonly ok: false; readonly status: 400; readonly message: string }
> => {
  const activeDateKey = formatUtcDateKey(now);
  if (body.dateKey !== activeDateKey) {
    return {
      ok: false,
      status: 400,
      message: 'Puzzle date does not match current UTC challenge.',
    };
  }
  if (
    body.hintLevel !== 1 &&
    body.hintLevel !== 2 &&
    body.hintLevel !== 3
  ) {
    return { ok: false, status: 400, message: 'Invalid hint level.' };
  }
  if (!Number.isFinite(body.yawDeg) || !Number.isFinite(body.pitchDeg)) {
    return { ok: false, status: 400, message: 'Invalid camera coordinates.' };
  }

  const { puzzle } = getDailyPuzzleForDateKey(activeDateKey);
  const fragments = instantiatePuzzleFragments(puzzle);
  const currentBasis = createCameraBasis(
    sanitizePose(
      {
        yawDeg: body.yawDeg,
        pitchDeg: body.pitchDeg,
        radius: puzzle.solutionPose.radius,
      },
      puzzle.solutionPose.radius
    )
  );
  const alignment = evaluateAlignment(
    fragments,
    currentBasis,
    puzzle.solutionPose,
    puzzle.tolerance,
    puzzle.projection
  );
  const cue = computeDirectionalCue(alignment);

  const existing = await loadHints(store, activeDateKey, identity.userId);
  const updated: HintState = {
    directionUsed: existing.directionUsed || body.hintLevel === 1,
    elevationUsed: existing.elevationUsed || body.hintLevel === 2,
    ghostBoostUsed: existing.ghostBoostUsed || body.hintLevel === 3,
  };

  if (identity.userId) {
    const existingCompletion = await store.get(
      keys.completion(activeDateKey, identity.userId)
    );
    if (!existingCompletion) {
      await store.set(
        keys.hints(activeDateKey, identity.userId),
        JSON.stringify(updated)
      );
    }
  }

  return {
    ok: true,
    data: {
      hints: updated,
      cue,
      ghostBoostAuthorized: updated.ghostBoostUsed,
    },
  };
};

/**
 * Independently verify submitted camera pose against the daily puzzle,
 * compute server-authoritative score, enforce idempotency, and update
 * leaderboard, player streaks, and THE DAILY CANVAS.
 */
export const submitCompletion = async (
  store: RedisStore,
  identity: UserIdentity,
  body: SubmitRequest,
  now: Date = new Date()
): Promise<
  | { readonly ok: true; readonly data: SubmitSuccessResponse }
  | { readonly ok: false; readonly status: 422; readonly data: SubmitRejectedResponse }
  | { readonly ok: false; readonly status: 400; readonly message: string }
> => {
  const activeDateKey = formatUtcDateKey(now);
  if (body.dateKey !== activeDateKey) {
    return {
      ok: false,
      status: 400,
      message: 'Puzzle date does not match current UTC challenge.',
    };
  }
  if (
    !Number.isFinite(body.yawDeg) ||
    !Number.isFinite(body.pitchDeg) ||
    !Number.isFinite(body.adjustmentCount) ||
    !Number.isFinite(body.elapsedSeconds)
  ) {
    return { ok: false, status: 400, message: 'Malformed submission payload.' };
  }

  const { puzzle } = getDailyPuzzleForDateKey(activeDateKey);
  const fragments = instantiatePuzzleFragments(puzzle);

  // If authenticated player already solved today, return existing verified completion idempotently.
  if (identity.userId) {
    const existingRaw = await store.get(
      keys.completion(activeDateKey, identity.userId)
    );
    const existing = safeJsonParse<CompletionRecord>(existingRaw);
    if (existing) {
      const [stats, lb, dailyCanvas] = await Promise.all([
        loadPlayerStats(store, identity.userId),
        loadLeaderboard(store, activeDateKey, identity.userId),
        loadDailyCanvas(
          store,
          activeDateKey,
          puzzle.accentHex,
          existing.tileSlot
        ),
      ]);
      return {
        ok: true,
        data: {
          status: 'solved',
          alreadyCompleted: true,
          completion: existing,
          revealed: toRevealedInfo(puzzle),
          rank: lb.rank,
          totalPlayers: lb.totalPlayers,
          stats,
          leaderboard: lb.entries,
          dailyCanvas,
        },
      };
    }
  }

  // Server-authoritative 3D projection alignment verification
  const sanitizedPose = sanitizePose(
    {
      yawDeg: body.yawDeg,
      pitchDeg: body.pitchDeg,
      radius: puzzle.solutionPose.radius,
    },
    puzzle.solutionPose.radius
  );
  const candidateBasis = createCameraBasis(sanitizedPose);
  const alignment = evaluateAlignment(
    fragments,
    candidateBasis,
    puzzle.solutionPose,
    puzzle.tolerance,
    puzzle.projection
  );

  if (!alignment.isAligned) {
    return {
      ok: false,
      status: 422,
      data: {
        status: 'not_aligned',
        alignmentScore: alignment.alignmentScore,
        rmsError: alignment.rmsError,
        maxError: alignment.maxError,
      },
    };
  }

  const safeAdjustments = Math.max(
    1,
    Math.min(10_000, Math.round(body.adjustmentCount))
  );
  const safeElapsedSeconds = Math.max(
    1,
    Math.min(9999, Math.round(body.elapsedSeconds))
  );

  // Use server-recorded hints for authenticated players; never trust client claims.
  const hints = await loadHints(store, activeDateKey, identity.userId);
  const scoreBreakdown = calculateScore({
    rmsError: alignment.rmsError,
    tolerance: puzzle.tolerance,
    adjustmentCount: safeAdjustments,
    hints,
  });

  // Guest / logged-out mode: verify & reveal locally without mutating Reddit leaderboards/canvas.
  if (!identity.userId) {
    const guestRecord: CompletionRecord = {
      dateKey: activeDateKey,
      puzzleId: puzzle.id,
      username: identity.username,
      scoreBreakdown,
      elapsedSeconds: safeElapsedSeconds,
      adjustmentCount: safeAdjustments,
      hints,
      solvedAtIso: now.toISOString(),
      tileSlot: null,
    };
    const [lb, dailyCanvas] = await Promise.all([
      loadLeaderboard(store, activeDateKey, undefined),
      loadDailyCanvas(store, activeDateKey, puzzle.accentHex, null),
    ]);
    return {
      ok: true,
      data: {
        status: 'solved',
        alreadyCompleted: false,
        completion: guestRecord,
        revealed: toRevealedInfo(puzzle),
        rank: null,
        totalPlayers: lb.totalPlayers,
        stats: EMPTY_STATS,
        leaderboard: lb.entries,
        dailyCanvas,
      },
    };
  }

  // Atomic idempotency guard against concurrent duplicate submissions
  const lockResult = await store.set(
    keys.solveLock(activeDateKey, identity.userId),
    '1',
    { nx: true }
  );
  if (!lockResult) {
    // Another submission already holds the lock (in-flight or completed).
    // Poll briefly for the committed completion record rather than ever proceeding.
    for (let attempt = 0; attempt < 6; attempt++) {
      const existing = safeJsonParse<CompletionRecord>(
        await store.get(keys.completion(activeDateKey, identity.userId))
      );
      if (existing) {
        const [stats, lb, dailyCanvas] = await Promise.all([
          loadPlayerStats(store, identity.userId),
          loadLeaderboard(store, activeDateKey, identity.userId),
          loadDailyCanvas(
            store,
            activeDateKey,
            puzzle.accentHex,
            existing.tileSlot
          ),
        ]);
        return {
          ok: true,
          data: {
            status: 'solved',
            alreadyCompleted: true,
            completion: existing,
            revealed: toRevealedInfo(puzzle),
            rank: lb.rank,
            totalPlayers: lb.totalPlayers,
            stats,
            leaderboard: lb.entries,
            dailyCanvas,
          },
        };
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    return {
      ok: false,
      status: 400,
      message: 'Duplicate submission already in progress; please retry.',
    };
  }

  // Claim sequential Daily Canvas slot atomically
  const seq = await store.incrBy(keys.canvasSeq(activeDateKey), 1);
  const claimedSlot = seq - 1;
  const tileSlot = claimedSlot < DAILY_CANVAS_SLOTS ? claimedSlot : null;
  if (tileSlot !== null) {
    await store.hSetNX(
      keys.canvasTiles(activeDateKey),
      String(tileSlot),
      JSON.stringify({
        username: identity.username,
        totalScore: scoreBreakdown.totalScore,
        hintsUsedCount: scoreBreakdown.hintsUsedCount,
      })
    );
  }

  const completion: CompletionRecord = {
    dateKey: activeDateKey,
    puzzleId: puzzle.id,
    username: identity.username,
    scoreBreakdown,
    elapsedSeconds: safeElapsedSeconds,
    adjustmentCount: safeAdjustments,
    hints,
    solvedAtIso: now.toISOString(),
    tileSlot,
  };

  // Update player streaks & history
  const prevStats = await loadPlayerStats(store, identity.userId);
  const yesterdayKey = getPreviousUtcDateKey(activeDateKey);
  const nextStreak =
    prevStats.lastSolvedDateKey === activeDateKey
      ? prevStats.currentStreak
      : prevStats.lastSolvedDateKey === yesterdayKey
        ? prevStats.currentStreak + 1
        : 1;
  const updatedStats: PlayerStats = {
    currentStreak: nextStreak,
    bestStreak: Math.max(prevStats.bestStreak, nextStreak),
    totalSolved: prevStats.totalSolved + 1,
    bestScore: Math.max(prevStats.bestScore, scoreBreakdown.totalScore),
    lastSolvedDateKey: activeDateKey,
    recentHistory: [
      {
        dateKey: activeDateKey,
        puzzleTitle: puzzle.title,
        totalScore: scoreBreakdown.totalScore,
        hintsUsedCount: scoreBreakdown.hintsUsedCount,
      },
      ...prevStats.recentHistory.filter((h) => h.dateKey !== activeDateKey),
    ].slice(0, 7),
  };

  const compositeLbScore = encodeLeaderboardScore(
    scoreBreakdown.totalScore,
    safeElapsedSeconds
  );
  const metaRecord: LeaderboardMetaRecord = {
    username: identity.username,
    totalScore: scoreBreakdown.totalScore,
    elapsedSeconds: safeElapsedSeconds,
    hintsUsedCount: scoreBreakdown.hintsUsedCount,
  };

  await Promise.all([
    store.set(
      keys.completion(activeDateKey, identity.userId),
      JSON.stringify(completion)
    ),
    store.set(keys.stats(identity.userId), JSON.stringify(updatedStats)),
    store.zAdd(keys.leaderboard(activeDateKey), {
      member: identity.userId,
      score: compositeLbScore,
    }),
    store.hSet(keys.leaderboardMeta(activeDateKey), {
      [identity.userId]: JSON.stringify(metaRecord),
    }),
  ]);

  const [lb, dailyCanvas] = await Promise.all([
    loadLeaderboard(store, activeDateKey, identity.userId),
    loadDailyCanvas(store, activeDateKey, puzzle.accentHex, tileSlot),
  ]);

  return {
    ok: true,
    data: {
      status: 'solved',
      alreadyCompleted: false,
      completion,
      revealed: toRevealedInfo(puzzle),
      rank: lb.rank,
      totalPlayers: lb.totalPlayers,
      stats: updatedStats,
      leaderboard: lb.entries,
      dailyCanvas,
    },
  };
};

/**
 * Format a clean, spoiler-free Reddit comment summary for a verified solve.
 */
export const buildShareCommentText = (
  completion: CompletionRecord,
  dayNumber: number,
  streak: number,
  note?: string
): string => {
  const hintSummary =
    completion.scoreBreakdown.hintsUsedCount === 0
      ? '0 hints'
      : `${completion.scoreBreakdown.hintsUsedCount} hint${completion.scoreBreakdown.hintsUsedCount === 1 ? '' : 's'}`;

  const lines = [
    `**PARALLAX #${dayNumber}** (${completion.dateKey})`,
    `Score: **${completion.scoreBreakdown.totalScore}/1000** · ${completion.elapsedSeconds}s · ${hintSummary} · ${streak}d streak`,
  ];

  if (completion.tileSlot !== null) {
    lines.push(
      `Daily Canvas: unlocked tile #${completion.tileSlot + 1}/${DAILY_CANVAS_SLOTS}`
    );
  }

  const trimmedNote = note?.trim();
  if (trimmedNote) {
    lines.push('', `> ${trimmedNote.slice(0, 280)}`);
  }

  return lines.join('\n');
};
