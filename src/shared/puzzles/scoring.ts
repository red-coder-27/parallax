import type { AlignmentTolerance } from '../geometry/alignment.ts';
import type { HintState, ScoreBreakdown } from './types.ts';

export const BASE_SOLVE_POINTS = 700;
export const MAX_ACCURACY_BONUS = 150;
export const MAX_EFFICIENCY_BONUS = 150;
export const MIN_EFFICIENCY_BONUS = 20;
export const MINIMUM_TOTAL_SCORE = 100;

export const HINT_PENALTIES = {
  direction: 75,
  elevation: 100,
  ghostBoost: 150,
} as const;

export type ScoreInput = {
  readonly rmsError: number;
  readonly tolerance: AlignmentTolerance;
  readonly adjustmentCount: number;
  readonly hints: HintState;
};

/**
 * Compute transparent, deterministic score breakdown for a verified alignment.
 */
export const calculateScore = (input: ScoreInput): ScoreBreakdown => {
  const safeRms = Number.isFinite(input.rmsError)
    ? Math.max(0, input.rmsError)
    : input.tolerance.rmsThreshold;
  const accuracyRatio = Math.max(
    0,
    Math.min(1, 1 - safeRms / Math.max(1e-4, input.tolerance.rmsThreshold))
  );
  const accuracyBonus = Math.round(MAX_ACCURACY_BONUS * accuracyRatio);

  const safeAdjustments = Number.isFinite(input.adjustmentCount)
    ? Math.max(1, Math.round(input.adjustmentCount))
    : 1;
  const excessAdjustments = Math.max(0, safeAdjustments - 12);
  const efficiencyBonus = Math.max(
    MIN_EFFICIENCY_BONUS,
    Math.round(MAX_EFFICIENCY_BONUS - excessAdjustments * 3)
  );

  let hintPenalty = 0;
  let hintsUsedCount = 0;
  if (input.hints.directionUsed) {
    hintPenalty += HINT_PENALTIES.direction;
    hintsUsedCount += 1;
  }
  if (input.hints.elevationUsed) {
    hintPenalty += HINT_PENALTIES.elevation;
    hintsUsedCount += 1;
  }
  if (input.hints.ghostBoostUsed) {
    hintPenalty += HINT_PENALTIES.ghostBoost;
    hintsUsedCount += 1;
  }

  const rawTotal =
    BASE_SOLVE_POINTS + accuracyBonus + efficiencyBonus - hintPenalty;
  const totalScore = Math.max(MINIMUM_TOTAL_SCORE, rawTotal);

  return {
    basePoints: BASE_SOLVE_POINTS,
    accuracyBonus,
    efficiencyBonus,
    hintPenalty,
    totalScore,
    hintsUsedCount,
  };
};

/**
 * Encode total score + elapsed time tie-breaker into a single Redis sorted-set score.
 * Higher totalScore always wins; equal scores rank lower elapsedSeconds higher.
 */
export const encodeLeaderboardScore = (
  totalScore: number,
  elapsedSeconds: number
): number => {
  const clampedScore = Math.max(0, Math.min(2000, Math.round(totalScore)));
  const clampedTime = Math.max(0, Math.min(9999, Math.round(elapsedSeconds)));
  return clampedScore * 10000 + (9999 - clampedTime);
};

/**
 * Decode totalScore and elapsedSeconds from a Redis sorted-set composite score.
 */
export const decodeLeaderboardScore = (
  encoded: number
): { readonly totalScore: number; readonly elapsedSeconds: number } => {
  const safe = Math.max(0, Math.round(encoded));
  const totalScore = Math.floor(safe / 10000);
  const timeComplement = safe % 10000;
  return {
    totalScore,
    elapsedSeconds: 9999 - timeComplement,
  };
};
