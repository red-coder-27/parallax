import type { AlignmentTolerance } from '../geometry/alignment.ts';
import type {
  BlueprintFragment,
  CameraPose,
  ProjectionConfig,
} from '../geometry/types.ts';

export type PuzzleDifficulty = 'Standard' | 'Challenging' | 'Master';

export type PuzzleCategory =
  | 'Impossible Geometry'
  | 'Celestial Instrument'
  | 'Architectural Motif'
  | 'Origami Form';

export type RevealStyle =
  | 'pulse-seam'
  | 'orbital-glow'
  | 'prism-sweep'
  | 'beacon-ray';

/**
 * Handcrafted puzzle definition.
 */
export type PuzzleDefinition = {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly category: PuzzleCategory;
  readonly difficulty: PuzzleDifficulty;
  readonly description: string;
  readonly discussionPrompt: string;
  readonly accentHex: string;
  readonly revealStyle: RevealStyle;
  readonly solutionPose: CameraPose;
  readonly startPose: CameraPose;
  readonly projection: ProjectionConfig;
  readonly tolerance: AlignmentTolerance;
  readonly fragments: readonly BlueprintFragment[];
};

/**
 * Hint usage flags (progressive tiers 1 -> 2 -> 3).
 */
export type HintState = {
  readonly directionUsed: boolean;
  readonly elevationUsed: boolean;
  readonly ghostBoostUsed: boolean;
};

/**
 * Deterministic scoring breakdown shared between client and server.
 */
export type ScoreBreakdown = {
  readonly basePoints: number;
  readonly accuracyBonus: number;
  readonly efficiencyBonus: number;
  readonly hintPenalty: number;
  readonly totalScore: number;
  readonly hintsUsedCount: number;
};
