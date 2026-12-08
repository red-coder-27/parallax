import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  add3,
  cross3,
  dot3,
  length3,
  normalize3,
  sub3,
  tryNormalize3,
  vec2,
  vec3,
} from './vec3.ts';
import {
  clampPitchDeg,
  createCameraBasis,
  interpolatePose,
  MAX_PITCH_DEG,
  MIN_PITCH_DEG,
  sanitizePose,
  shortestAngleDiffDeg,
  wrapAngleDeg,
} from './camera.ts';
import {
  buildFragment3D,
  DEFAULT_PROJECTION,
  projectWorldPoint,
  unprojectViewRayPoint,
} from './projection.ts';
import {
  computeDirectionalCue,
  DEFAULT_ALIGNMENT_TOLERANCE,
  evaluateAlignment,
} from './alignment.ts';
import type { BlueprintFragment, CameraPose } from './types.ts';

await describe('Geometry Engine — Vector Math', async () => {
  await it('handles zero-length and non-finite vectors safely', () => {
    assert.equal(tryNormalize3(vec3(0, 0, 0)), null);
    assert.equal(tryNormalize3(vec3(Number.NaN, 1, 0)), null);
    assert.equal(tryNormalize3(vec3(Number.POSITIVE_INFINITY, 0, 0)), null);

    const fallback = normalize3(vec3(0, 0, 0));
    assert.deepEqual(fallback, vec3(0, 0, 1));
  });

  await it('computes orthogonal cross products and dot products accurately', () => {
    const a = vec3(1, 0, 0);
    const b = vec3(0, 1, 0);
    const c = cross3(a, b);
    assert.deepEqual(c, vec3(0, 0, 1));
    assert.equal(dot3(a, c), 0);
    assert.equal(length3(add3(a, sub3(b, a))), 1);
  });
});

await describe('Geometry Engine — Camera & Angle Wrapping', async () => {
  await it('wraps angles into [-180, 180) and computes shortest arc', () => {
    assert.equal(wrapAngleDeg(0), 0);
    assert.equal(wrapAngleDeg(180), -180);
    assert.equal(wrapAngleDeg(-180), -180);
    assert.equal(wrapAngleDeg(360), 0);
    assert.equal(wrapAngleDeg(545), -175);
    assert.equal(wrapAngleDeg(-190), 170);
    assert.equal(wrapAngleDeg(Number.NaN), 0);

    assert.equal(shortestAngleDiffDeg(170, -170), 20);
    assert.equal(shortestAngleDiffDeg(-170, 170), -20);
  });

  await it('clamps pitch away from poles to prevent gimbal lock', () => {
    assert.equal(clampPitchDeg(90), MAX_PITCH_DEG);
    assert.equal(clampPitchDeg(-95), MIN_PITCH_DEG);
    assert.equal(clampPitchDeg(Number.NaN), 0);

    const pose = sanitizePose({
      yawDeg: 725,
      pitchDeg: 120,
      radius: -5,
    });
    assert.equal(pose.yawDeg, 5);
    assert.equal(pose.pitchDeg, MAX_PITCH_DEG);
    assert.ok(pose.radius > 0);
  });

  await it('produces an orthonormal camera basis across extreme poses', () => {
    for (const yaw of [-180, -90, 0, 47, 179]) {
      for (const pitch of [-75, -30, 0, 30, 75]) {
        const basis = createCameraBasis({ yawDeg: yaw, pitchDeg: pitch, radius: 10 });
        assert.ok(Math.abs(length3(basis.forward) - 1) < 1e-6);
        assert.ok(Math.abs(length3(basis.right) - 1) < 1e-6);
        assert.ok(Math.abs(length3(basis.up) - 1) < 1e-6);
        assert.ok(Math.abs(dot3(basis.forward, basis.right)) < 1e-6);
        assert.ok(Math.abs(dot3(basis.forward, basis.up)) < 1e-6);
        assert.ok(Math.abs(dot3(basis.right, basis.up)) < 1e-6);
      }
    }
  });

  await it('interpolates across the +-180 seam via the shortest path', () => {
    const a: CameraPose = { yawDeg: 170, pitchDeg: -10, radius: 10 };
    const b: CameraPose = { yawDeg: -170, pitchDeg: 10, radius: 10 };
    const mid = interpolatePose(a, b, 0.5);
    assert.equal(mid.yawDeg, -180);
    assert.equal(mid.pitchDeg, 0);
  });
});

await describe('Geometry Engine — Projection & Alignment', async () => {
  const sampleBlueprint: readonly BlueprintFragment[] = [
    {
      id: 'f1',
      label: 'Near Bar',
      tone: 'primary',
      depthOffset: -2.4,
      thickness: 0.4,
      layerOrder: 1,
      vertices: [vec2(-0.5, 0.4), vec2(0.5, 0.4), vec2(0.4, 0.2), vec2(-0.4, 0.2)],
    },
    {
      id: 'f2',
      label: 'Far Bar',
      tone: 'accent',
      depthOffset: 2.6,
      thickness: 0.4,
      layerOrder: 0,
      vertices: [vec2(-0.4, -0.2), vec2(0.4, -0.2), vec2(0.5, -0.4), vec2(-0.5, -0.4)],
    },
  ];

  await it('handles points behind camera or near-zero depth without division errors', () => {
    const basis = createCameraBasis({ yawDeg: 0, pitchDeg: 0, radius: 10 });
    const behind = projectWorldPoint(vec3(0, 0, 15), basis, DEFAULT_PROJECTION);
    assert.equal(behind.visible, false);

    const onNearPlane = projectWorldPoint(
      vec3(0, 0, 10 - DEFAULT_PROJECTION.near),
      basis,
      DEFAULT_PROJECTION
    );
    assert.equal(onNearPlane.visible, false);

    const invalid = projectWorldPoint(
      vec3(Number.NaN, 0, 0),
      basis,
      DEFAULT_PROJECTION
    );
    assert.equal(invalid.visible, false);
  });

  await it('unprojects and reprojects canonical blueprint points to exact NDC', () => {
    const solutionPose: CameraPose = { yawDeg: 35, pitchDeg: 22, radius: 10 };
    const solutionBasis = createCameraBasis(solutionPose);
    const fragments = sampleBlueprint.map((bp) =>
      buildFragment3D(bp, solutionBasis, DEFAULT_PROJECTION)
    );

    // Verify round-trip unprojection
    const testNdc = vec2(0.32, -0.41);
    const worldPt = unprojectViewRayPoint(testNdc, 8.5, solutionBasis, DEFAULT_PROJECTION);
    const reproj = projectWorldPoint(worldPt, solutionBasis, DEFAULT_PROJECTION, {
      width: 1200,
      height: 700,
    });
    assert.equal(reproj.visible, true);
    assert.ok(Math.abs(reproj.ndc.x - testNdc.x) < 1e-6);
    assert.ok(Math.abs(reproj.ndc.y - testNdc.y) < 1e-6);

    // Alignment at canonical solution should be near-zero error
    const exact = evaluateAlignment(
      fragments,
      solutionBasis,
      solutionPose,
      DEFAULT_ALIGNMENT_TOLERANCE
    );
    assert.equal(exact.isAligned, true);
    assert.ok(exact.rmsError < 1e-6);
    assert.ok(exact.alignmentScore > 0.999);
  });

  await it('maintains consistent normalized alignment across mobile and desktop viewports', () => {
    const solutionPose: CameraPose = { yawDeg: -48, pitchDeg: 18, radius: 10 };
    const solutionBasis = createCameraBasis(solutionPose);
    const offBasis = createCameraBasis({ yawDeg: -42, pitchDeg: 18, radius: 10 });

    const mobilePt = projectWorldPoint(
      vec3(1.2, -0.8, 0.5),
      offBasis,
      DEFAULT_PROJECTION,
      { width: 375, height: 667 }
    );
    const desktopPt = projectWorldPoint(
      vec3(1.2, -0.8, 0.5),
      offBasis,
      DEFAULT_PROJECTION,
      { width: 1440, height: 900 }
    );
    assert.ok(Math.abs(mobilePt.ndc.x - desktopPt.ndc.x) < 1e-9);
    assert.ok(Math.abs(mobilePt.ndc.y - desktopPt.ndc.y) < 1e-9);

    const fragments = sampleBlueprint.map((bp) =>
      buildFragment3D(bp, solutionBasis, DEFAULT_PROJECTION)
    );
    const offAlign = evaluateAlignment(fragments, offBasis, solutionPose);
    assert.equal(offAlign.isAligned, false);
    const cue = computeDirectionalCue(offAlign);
    assert.equal(cue.horizontal, 'left');
    assert.equal(cue.vertical, 'aligned');
  });
});
