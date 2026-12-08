import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCameraBasis,
  MAX_PITCH_DEG,
  MIN_PITCH_DEG,
  shortestAngleDiffDeg,
} from '../geometry/camera.ts';
import { evaluateAlignment } from '../geometry/alignment.ts';
import { projectWorldPoint } from '../geometry/projection.ts';
import { PUZZLE_CATALOG } from './catalog.ts';
import {
  calculateScore,
  decodeLeaderboardScore,
  encodeLeaderboardScore,
  HINT_PENALTIES,
} from './scoring.ts';
import {
  formatUtcDateKey,
  getDailyPuzzleForDateKey,
  getPuzzleById,
  parseUtcDateKey,
} from './schedule.ts';
import {
  instantiatePuzzleFragments,
  validatePuzzleDefinition,
} from './validation.ts';

await describe('Puzzle Catalog Validation', async () => {
  await it('contains unique puzzle IDs and sequential numbers', () => {
    const ids = new Set<string>();
    for (let i = 0; i < PUZZLE_CATALOG.length; i++) {
      const p = PUZZLE_CATALOG[i];
      assert.ok(p);
      assert.equal(p.number, i + 1);
      assert.equal(ids.has(p.id), false, `Duplicate puzzle ID: ${p.id}`);
      ids.add(p.id);
    }
  });

  for (const puzzle of PUZZLE_CATALOG) {
    await it(`validates geometry, solvability, and uniqueness for ${puzzle.id}`, () => {
      const report = validatePuzzleDefinition(puzzle);
      assert.deepEqual(report.errors, [], report.errors.join('; '));
      assert.equal(report.valid, true);
      assert.ok(report.metrics.canonicalRms < 1e-4);
      assert.ok(report.metrics.startRms >= 0.3);
      assert.equal(report.metrics.falsePositivesFound, 0);
    });
  }

  await it('rejects opposite-side mirror pose and large angular deviations', () => {
    for (const puzzle of PUZZLE_CATALOG) {
      const fragments = instantiatePuzzleFragments(puzzle);
      const oppositeBasis = createCameraBasis({
        yawDeg: puzzle.solutionPose.yawDeg + 180,
        pitchDeg: -puzzle.solutionPose.pitchDeg,
        radius: puzzle.solutionPose.radius,
      });
      const result = evaluateAlignment(
        fragments,
        oppositeBasis,
        puzzle.solutionPose,
        puzzle.tolerance,
        puzzle.projection
      );
      assert.equal(
        result.isAligned,
        false,
        `Opposite viewpoint unexpectedly aligned for ${puzzle.id}`
      );
    }
  });

  await it('verifies every puzzle solution is reachable via normal controls with margin inside [-75, 75] and visible across mobile viewports', () => {
    const viewports = [
      { width: 360, height: 800 },
      { width: 375, height: 667 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
      { width: 1440, height: 900 },
    ] as const;

    for (const puzzle of PUZZLE_CATALOG) {
      assert.ok(
        puzzle.solutionPose.pitchDeg >= MIN_PITCH_DEG + 15 &&
          puzzle.solutionPose.pitchDeg <= MAX_PITCH_DEG - 15,
        `${puzzle.id} solution pitch lacks polar safety margin`
      );

      const fragments = instantiatePuzzleFragments(puzzle);
      const yawDelta = shortestAngleDiffDeg(
        puzzle.startPose.yawDeg,
        puzzle.solutionPose.yawDeg
      );
      const pitchDelta = puzzle.solutionPose.pitchDeg - puzzle.startPose.pitchDeg;

      const scores: number[] = [];
      for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
        const pose = {
          yawDeg: puzzle.startPose.yawDeg + yawDelta * frac,
          pitchDeg: puzzle.startPose.pitchDeg + pitchDelta * frac,
          radius: puzzle.startPose.radius,
        };
        const evalRes = evaluateAlignment(
          fragments,
          createCameraBasis(pose),
          puzzle.solutionPose,
          puzzle.tolerance,
          puzzle.projection
        );
        scores.push(evalRes.alignmentScore);
        if (frac === 1) {
          assert.equal(evalRes.isAligned, true);
        }
      }
      assert.ok(scores[4]! > scores[0]!);

      const solBasis = createCameraBasis(puzzle.solutionPose);
      for (const vp of viewports) {
        for (const frag of fragments) {
          for (const v of frag.frontVertices) {
            const p = projectWorldPoint(v, solBasis, puzzle.projection, vp);
            assert.equal(p.visible, true);
            assert.ok(p.canvas.x >= 0 && p.canvas.x <= vp.width);
            assert.ok(p.canvas.y >= 0 && p.canvas.y <= vp.height);
          }
        }
      }
    }
  });
});

await describe('Daily Schedule & Scoring', async () => {
  await it('resolves deterministic UTC puzzles across dates', () => {
    const day1 = getDailyPuzzleForDateKey('2026-12-01');
    const day2 = getDailyPuzzleForDateKey('2026-12-02');
    const day1Again = getDailyPuzzleForDateKey('2026-12-01');

    assert.equal(day1.dayNumber, 1);
    assert.equal(day2.dayNumber, 2);
    assert.equal(day1.puzzle.id, day1Again.puzzle.id);
    assert.notEqual(day1.puzzle.id, day2.puzzle.id);
    assert.ok(getPuzzleById(day1.puzzle.id));
    assert.equal(parseUtcDateKey('2026-02-30'), null);
    assert.equal(
      formatUtcDateKey(new Date(Date.UTC(2026, 11, 6, 23, 59, 0))),
      '2026-12-06'
    );
  });

  await it('calculates transparent score breakdowns with hint penalties', () => {
    const perfect = calculateScore({
      rmsError: 0,
      tolerance: { rmsThreshold: 0.036, maxVertexThreshold: 0.068 },
      adjustmentCount: 10,
      hints: {
        directionUsed: false,
        elevationUsed: false,
        ghostBoostUsed: false,
      },
    });
    assert.equal(perfect.totalScore, 1000);
    assert.equal(perfect.hintsUsedCount, 0);

    const hinted = calculateScore({
      rmsError: 0.018,
      tolerance: { rmsThreshold: 0.036, maxVertexThreshold: 0.068 },
      adjustmentCount: 22,
      hints: {
        directionUsed: true,
        elevationUsed: true,
        ghostBoostUsed: false,
      },
    });
    assert.equal(
      hinted.hintPenalty,
      HINT_PENALTIES.direction + HINT_PENALTIES.elevation
    );
    assert.equal(hinted.hintsUsedCount, 2);
    assert.ok(hinted.totalScore < perfect.totalScore);
  });

  await it('encodes and decodes leaderboard scores preserving time tie-breaker', () => {
    const fast = encodeLeaderboardScore(920, 42);
    const slow = encodeLeaderboardScore(920, 115);
    const higherScore = encodeLeaderboardScore(940, 300);

    assert.ok(higherScore > fast);
    assert.ok(fast > slow);
    assert.deepEqual(decodeLeaderboardScore(fast), {
      totalScore: 920,
      elapsedSeconds: 42,
    });
  });
});
