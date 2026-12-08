import type { AlignmentTolerance, DirectionalCue } from './geometry/alignment.ts';
import type {
  CameraPose,
  Fragment3D,
  ProjectionConfig,
} from './geometry/types.ts';
import type {
  HintState,
  PuzzleCategory,
  PuzzleDifficulty,
  RevealStyle,
  ScoreBreakdown,
} from './puzzles/types.ts';

/**
 * Public puzzle metadata sent before solving (title/description withheld until solved).
 */
export type PublicPuzzleMeta = {
  readonly id: string;
  readonly number: number;
  readonly category: PuzzleCategory;
  readonly difficulty: PuzzleDifficulty;
  readonly accentHex: string;
  readonly revealStyle: RevealStyle;
  readonly startPose: CameraPose;
  readonly projection: ProjectionConfig;
  readonly tolerance: AlignmentTolerance;
};

/**
 * Revealed puzzle details returned only after verified completion.
 */
export type RevealedPuzzleInfo = {
  readonly title: string;
  readonly description: string;
  readonly discussionPrompt: string;
  readonly solutionPose: CameraPose;
};

/**
 * Player progression & streak summary persisted server-side.
 */
export type PlayerStats = {
  readonly currentStreak: number;
  readonly bestStreak: number;
  readonly totalSolved: number;
  readonly bestScore: number;
  readonly lastSolvedDateKey: string | null;
  readonly recentHistory: readonly {
    readonly dateKey: string;
    readonly puzzleTitle: string;
    readonly totalScore: number;
    readonly hintsUsedCount: number;
  }[];
};

/**
 * Single verified completion record for a player on a UTC date.
 */
export type CompletionRecord = {
  readonly dateKey: string;
  readonly puzzleId: string;
  readonly username: string;
  readonly scoreBreakdown: ScoreBreakdown;
  readonly elapsedSeconds: number;
  readonly adjustmentCount: number;
  readonly hints: HintState;
  readonly solvedAtIso: string;
  readonly tileSlot: number | null;
};

/**
 * Single row on the daily leaderboard.
 */
export type LeaderboardEntry = {
  readonly rank: number;
  readonly username: string;
  readonly totalScore: number;
  readonly elapsedSeconds: number;
  readonly hintsUsedCount: number;
  readonly isCurrentUser: boolean;
};

/**
 * Verified tile on THE DAILY CANVAS community artwork.
 */
export type DailyCanvasTile = {
  readonly slot: number;
  readonly username: string;
  readonly totalScore: number;
  readonly hintsUsedCount: number;
};

/**
 * Shared daily community mosaic state.
 */
export type DailyCanvasState = {
  readonly dateKey: string;
  readonly totalSlots: number;
  readonly contributorCount: number;
  readonly accentHex: string;
  readonly tiles: readonly DailyCanvasTile[];
  readonly userTileSlot: number | null;
};

export type DailyInitResponse = {
  readonly dateKey: string;
  readonly dayNumber: number;
  readonly nextResetAtMs: number;
  readonly postId: string;
  readonly username: string;
  readonly authenticated: boolean;
  readonly puzzle: PublicPuzzleMeta;
  readonly fragments: readonly Fragment3D[];
  readonly hints: HintState;
  readonly completion: CompletionRecord | null;
  readonly revealed: RevealedPuzzleInfo | null;
  readonly rank: number | null;
  readonly totalPlayers: number;
  readonly stats: PlayerStats;
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly dailyCanvas: DailyCanvasState;
};

export type HintLevel = 1 | 2 | 3;

export type HintRequest = {
  readonly dateKey: string;
  readonly hintLevel: HintLevel;
  readonly yawDeg: number;
  readonly pitchDeg: number;
};

export type HintResponse = {
  readonly hints: HintState;
  readonly cue: DirectionalCue;
  readonly ghostBoostAuthorized: boolean;
};

export type SubmitRequest = {
  readonly dateKey: string;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly adjustmentCount: number;
  readonly elapsedSeconds: number;
};

export type SubmitSuccessResponse = {
  readonly status: 'solved';
  readonly alreadyCompleted: boolean;
  readonly completion: CompletionRecord;
  readonly revealed: RevealedPuzzleInfo;
  readonly rank: number | null;
  readonly totalPlayers: number;
  readonly stats: PlayerStats;
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly dailyCanvas: DailyCanvasState;
};

export type SubmitRejectedResponse = {
  readonly status: 'not_aligned';
  readonly alignmentScore: number;
  readonly rmsError: number;
  readonly maxError: number;
};

export type ShareCommentRequest = {
  readonly dateKey: string;
  readonly note?: string;
};

export type ShareCommentResponse = {
  readonly status: 'posted';
  readonly commentUrl?: string;
};

export type ApiErrorResponse = {
  readonly status: 'error';
  readonly message: string;
};
