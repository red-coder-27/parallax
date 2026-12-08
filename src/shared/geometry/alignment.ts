import { shortestAngleDiffDeg } from './camera.ts';
import { DEFAULT_PROJECTION, projectWorldPoint } from './projection.ts';
import type {
  AlignmentResult,
  CameraBasis,
  CameraPose,
  Fragment3D,
  ProjectionConfig,
} from './types.ts';
import { distance2 } from './vec3.ts';

/**
 * Tolerance parameters defining when projected 3D geometry is considered aligned.
 */
export type AlignmentTolerance = {
  /** Maximum acceptable root-mean-square error in normalized view space. */
  readonly rmsThreshold: number;
  /** Maximum acceptable single-vertex error in normalized view space. */
  readonly maxVertexThreshold: number;
};

export const DEFAULT_ALIGNMENT_TOLERANCE: AlignmentTolerance = {
  rmsThreshold: 0.036,
  maxVertexThreshold: 0.068,
};

const CLIPPED_LANDMARK_PENALTY = 2.5;

/**
 * Evaluate how closely the projected 3D fragments under `currentBasis` match
 * their canonical 2D blueprint landmarks.
 */
export const evaluateAlignment = (
  fragments: readonly Fragment3D[],
  currentBasis: CameraBasis,
  solutionPose: CameraPose,
  tolerance: AlignmentTolerance = DEFAULT_ALIGNMENT_TOLERANCE,
  projection: ProjectionConfig = DEFAULT_PROJECTION
): AlignmentResult => {
  let sumSquaredError = 0;
  let maxError = 0;
  let totalLandmarks = 0;
  let visibleLandmarks = 0;

  for (const fragment of fragments) {
    const count = Math.min(
      fragment.frontVertices.length,
      fragment.targetVertices.length
    );
    for (let i = 0; i < count; i++) {
      const worldPt = fragment.frontVertices[i];
      const targetPt = fragment.targetVertices[i];
      if (!worldPt || !targetPt) {
        continue;
      }
      totalLandmarks += 1;
      const projected = projectWorldPoint(worldPt, currentBasis, projection);
      if (!projected.visible) {
        sumSquaredError += CLIPPED_LANDMARK_PENALTY * CLIPPED_LANDMARK_PENALTY;
        if (CLIPPED_LANDMARK_PENALTY > maxError) {
          maxError = CLIPPED_LANDMARK_PENALTY;
        }
        continue;
      }
      visibleLandmarks += 1;
      const err = distance2(projected.ndc, targetPt);
      sumSquaredError += err * err;
      if (err > maxError) {
        maxError = err;
      }
    }
  }

  const yawDeltaDeg = shortestAngleDiffDeg(
    currentBasis.pose.yawDeg,
    solutionPose.yawDeg
  );
  const pitchDeltaDeg = solutionPose.pitchDeg - currentBasis.pose.pitchDeg;

  if (totalLandmarks === 0) {
    return {
      isAligned: false,
      alignmentScore: 0,
      rmsError: CLIPPED_LANDMARK_PENALTY,
      maxError: CLIPPED_LANDMARK_PENALTY,
      yawDeltaDeg,
      pitchDeltaDeg,
      visibleRatio: 0,
    };
  }

  const rmsError = Math.sqrt(sumSquaredError / totalLandmarks);
  const visibleRatio = visibleLandmarks / totalLandmarks;

  const isAligned =
    visibleRatio === 1 &&
    rmsError <= tolerance.rmsThreshold &&
    maxError <= tolerance.maxVertexThreshold;

  // Map RMS error smoothly into [0, 1] for Ghost View & Alignment Resonance.
  // Exact 0 error -> 1.0; at threshold (~0.036) -> ~0.92; far scatter (>0.6) -> <0.18.
  const rawScore = Math.exp(-rmsError * 2.35) * visibleRatio;
  const alignmentScore = Math.max(0, Math.min(1, rawScore));

  return {
    isAligned,
    alignmentScore,
    rmsError,
    maxError,
    yawDeltaDeg,
    pitchDeltaDeg,
    visibleRatio,
  };
};

export type DirectionalCue = {
  readonly horizontal: 'left' | 'right' | 'aligned';
  readonly vertical: 'up' | 'down' | 'aligned';
  readonly horizontalDegrees: number;
  readonly verticalDegrees: number;
};

/**
 * Produce deterministic human-readable directional cues for Hints 1 and 2.
 */
export const computeDirectionalCue = (
  alignment: AlignmentResult,
  deadbandDeg: number = 3.5
): DirectionalCue => {
  const absYaw = Math.abs(alignment.yawDeltaDeg);
  const absPitch = Math.abs(alignment.pitchDeltaDeg);

  const horizontal: DirectionalCue['horizontal'] =
    absYaw <= deadbandDeg
      ? 'aligned'
      : alignment.yawDeltaDeg > 0
        ? 'right'
        : 'left';

  const vertical: DirectionalCue['vertical'] =
    absPitch <= deadbandDeg
      ? 'aligned'
      : alignment.pitchDeltaDeg > 0
        ? 'up'
        : 'down';

  return {
    horizontal,
    vertical,
    horizontalDegrees: Math.round(absYaw),
    verticalDegrees: Math.round(absPitch),
  };
};
