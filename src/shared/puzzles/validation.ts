import {
  computeDirectionalCue,
  evaluateAlignment,
} from '../geometry/alignment.ts';
import {
  createCameraBasis,
  MAX_PITCH_DEG,
  MIN_PITCH_DEG,
  shortestAngleDiffDeg,
} from '../geometry/camera.ts';
import { buildFragment3D } from '../geometry/projection.ts';
import type { Fragment3D, Vec2 } from '../geometry/types.ts';
import { isFiniteVec2 } from '../geometry/vec3.ts';
import type { PuzzleDefinition } from './types.ts';

export type PuzzleValidationReport = {
  readonly puzzleId: string;
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly metrics: {
    readonly canonicalRms: number;
    readonly startRms: number;
    readonly depthSpan: number;
    readonly falsePositivesFound: number;
  };
};

/**
 * Instantiate the 3D prism fragments in world space for a puzzle definition.
 */
export const instantiatePuzzleFragments = (
  puzzle: PuzzleDefinition
): readonly Fragment3D[] => {
  const solutionBasis = createCameraBasis(puzzle.solutionPose);
  return puzzle.fragments.map((bp) =>
    buildFragment3D(bp, solutionBasis, puzzle.projection)
  );
};

const polygonSignedArea2D = (pts: readonly Vec2[]): number => {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (!a || !b) {
      continue;
    }
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
};

/**
 * Validate a puzzle definition mathematically across geometry, solvability,
 * start-viewpoint mystery, reachability, and uniqueness.
 */
export const validatePuzzleDefinition = (
  puzzle: PuzzleDefinition
): PuzzleValidationReport => {
  const errors: string[] = [];

  if (!puzzle.id.trim()) {
    errors.push('Puzzle id must be non-empty.');
  }
  if (puzzle.fragments.length < 4) {
    errors.push(`Expected at least 4 fragments, found ${puzzle.fragments.length}.`);
  }

  // Reachability within tilt limits
  if (
    puzzle.solutionPose.pitchDeg < MIN_PITCH_DEG ||
    puzzle.solutionPose.pitchDeg > MAX_PITCH_DEG
  ) {
    errors.push(
      `Solution pitch ${puzzle.solutionPose.pitchDeg} outside [${MIN_PITCH_DEG}, ${MAX_PITCH_DEG}].`
    );
  }
  if (
    puzzle.startPose.pitchDeg < MIN_PITCH_DEG ||
    puzzle.startPose.pitchDeg > MAX_PITCH_DEG
  ) {
    errors.push(
      `Start pitch ${puzzle.startPose.pitchDeg} outside [${MIN_PITCH_DEG}, ${MAX_PITCH_DEG}].`
    );
  }

  // Blueprint polygon checks & depth dispersion
  let minDepth = Number.POSITIVE_INFINITY;
  let maxDepth = Number.NEGATIVE_INFINITY;
  for (const frag of puzzle.fragments) {
    if (frag.vertices.length < 3) {
      errors.push(`Fragment ${frag.id} has fewer than 3 vertices.`);
      continue;
    }
    for (const v of frag.vertices) {
      if (!isFiniteVec2(v)) {
        errors.push(`Fragment ${frag.id} contains non-finite vertex.`);
      } else if (Math.abs(v.x) > 0.88 || Math.abs(v.y) > 0.88) {
        errors.push(
          `Fragment ${frag.id} vertex (${v.x}, ${v.y}) exceeds safe viewport margin 0.88.`
        );
      }
    }
    if (polygonSignedArea2D(frag.vertices) < 1e-4) {
      errors.push(`Fragment ${frag.id} has degenerate near-zero area.`);
    }
    if (frag.depthOffset < minDepth) minDepth = frag.depthOffset;
    if (frag.depthOffset > maxDepth) maxDepth = frag.depthOffset;
  }

  const depthSpan = Number.isFinite(maxDepth - minDepth)
    ? maxDepth - minDepth
    : 0;
  if (depthSpan < 3.5) {
    errors.push(`Depth span ${depthSpan.toFixed(2)} is too flat (< 3.5).`);
  }

  const fragments = instantiatePuzzleFragments(puzzle);

  // 1. Verify canonical solution
  const solutionBasis = createCameraBasis(puzzle.solutionPose);
  const canonicalResult = evaluateAlignment(
    fragments,
    solutionBasis,
    puzzle.solutionPose,
    puzzle.tolerance,
    puzzle.projection
  );
  if (!canonicalResult.isAligned) {
    errors.push(
      `Canonical solution failed alignment check (rms=${canonicalResult.rmsError.toFixed(4)}).`
    );
  }

  // 2. Verify initial viewpoint does not reveal the answer too easily
  const startBasis = createCameraBasis(puzzle.startPose);
  const startResult = evaluateAlignment(
    fragments,
    startBasis,
    puzzle.solutionPose,
    puzzle.tolerance,
    puzzle.projection
  );
  if (startResult.isAligned) {
    errors.push('Start pose is already aligned!');
  }
  if (startResult.rmsError < 0.3) {
    errors.push(
      `Start pose is too close to aligned (rms=${startResult.rmsError.toFixed(4)} < 0.30).`
    );
  }

  // 3. Verify directional hint from start pose is informative
  const cue = computeDirectionalCue(startResult);
  if (cue.horizontal === 'aligned' && cue.vertical === 'aligned') {
    errors.push('Start pose gives no directional hint toward solution.');
  }

  // 4. Scan spherical grid outside 12° radius of solution for false positives
  let falsePositivesFound = 0;
  for (let yaw = -180; yaw < 180; yaw += 12) {
    for (let pitch = MIN_PITCH_DEG; pitch <= MAX_PITCH_DEG; pitch += 15) {
      const yawDist = Math.abs(
        shortestAngleDiffDeg(yaw, puzzle.solutionPose.yawDeg)
      );
      const pitchDist = Math.abs(pitch - puzzle.solutionPose.pitchDeg);
      if (yawDist <= 12 && pitchDist <= 15) {
        continue;
      }
      const probeBasis = createCameraBasis({
        yawDeg: yaw,
        pitchDeg: pitch,
        radius: puzzle.solutionPose.radius,
      });
      const probe = evaluateAlignment(
        fragments,
        probeBasis,
        puzzle.solutionPose,
        puzzle.tolerance,
        puzzle.projection
      );
      if (probe.isAligned) {
        falsePositivesFound += 1;
      }
    }
  }
  if (falsePositivesFound > 0) {
    errors.push(
      `Detected ${falsePositivesFound} false-positive alignment viewpoint(s) on sphere.`
    );
  }

  return {
    puzzleId: puzzle.id,
    valid: errors.length === 0,
    errors,
    metrics: {
      canonicalRms: canonicalResult.rmsError,
      startRms: startResult.rmsError,
      depthSpan,
      falsePositivesFound,
    },
  };
};
