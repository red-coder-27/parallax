import type { CameraBasis, CameraPose, Vec3 } from './types.ts';
import { EPSILON, normalize3, scale3, sub3, cross3 } from './vec3.ts';

export const MIN_PITCH_DEG = -75;
export const MAX_PITCH_DEG = 75;
export const DEFAULT_CAMERA_RADIUS = 10;

const DEG_TO_RAD = Math.PI / 180;
const WORLD_UP: Vec3 = { x: 0, y: 1, z: 0 };
const ORIGIN: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * Wrap an angle in degrees into the half-open interval [-180, 180).
 * Non-finite inputs safely resolve to 0.
 */
export const wrapAngleDeg = (deg: number): number => {
  if (!Number.isFinite(deg)) {
    return 0;
  }
  const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
  return wrapped === 0 ? 0 : wrapped;
};

/**
 * Shortest signed angular difference (toDeg - fromDeg) in [-180, 180).
 */
export const shortestAngleDiffDeg = (fromDeg: number, toDeg: number): number => {
  const from = wrapAngleDeg(fromDeg);
  const to = wrapAngleDeg(toDeg);
  return wrapAngleDeg(to - from);
};

/**
 * Clamp vertical tilt angle to [-75, 75] degrees to avoid polar gimbal lock.
 */
export const clampPitchDeg = (deg: number): number => {
  if (!Number.isFinite(deg)) {
    return 0;
  }
  return Math.max(MIN_PITCH_DEG, Math.min(MAX_PITCH_DEG, deg));
};

/**
 * Clamp and normalize a camera pose against non-finite or degenerate inputs.
 */
export const sanitizePose = (
  pose: CameraPose,
  fallbackRadius: number = DEFAULT_CAMERA_RADIUS
): CameraPose => {
  const radius =
    Number.isFinite(pose.radius) && pose.radius > 0.5
      ? pose.radius
      : fallbackRadius;
  return {
    yawDeg: wrapAngleDeg(pose.yawDeg),
    pitchDeg: clampPitchDeg(pose.pitchDeg),
    radius,
  };
};

/**
 * Compute world-space eye position and orthonormal camera basis from a spherical pose.
 * At yaw = 0, pitch = 0: eye is on +Z looking toward origin (-Z), right is +X, up is +Y.
 */
export const createCameraBasis = (rawPose: CameraPose): CameraBasis => {
  const pose = sanitizePose(rawPose);
  const yawRad = pose.yawDeg * DEG_TO_RAD;
  const pitchRad = pose.pitchDeg * DEG_TO_RAD;

  const cosPitch = Math.cos(pitchRad);
  const eye: Vec3 = {
    x: pose.radius * cosPitch * Math.sin(yawRad),
    y: pose.radius * Math.sin(pitchRad),
    z: pose.radius * cosPitch * Math.cos(yawRad),
  };

  const forward = normalize3(sub3(ORIGIN, eye), { x: 0, y: 0, z: -1 });
  const rightRaw = cross3(forward, WORLD_UP);
  const right =
    Math.hypot(rightRaw.x, rightRaw.y, rightRaw.z) > EPSILON
      ? normalize3(rightRaw)
      : { x: 1, y: 0, z: 0 };
  const up = normalize3(cross3(right, forward), WORLD_UP);

  return {
    eye,
    target: ORIGIN,
    forward,
    right,
    up,
    pose,
  };
};

/**
 * Smoothly interpolate between two camera poses along the shortest horizontal arc.
 */
export const interpolatePose = (
  from: CameraPose,
  to: CameraPose,
  t: number
): CameraPose => {
  const clampedT = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 1;
  const a = sanitizePose(from);
  const b = sanitizePose(to);
  const yawDelta = shortestAngleDiffDeg(a.yawDeg, b.yawDeg);
  return {
    yawDeg: wrapAngleDeg(a.yawDeg + yawDelta * clampedT),
    pitchDeg: clampPitchDeg(a.pitchDeg + (b.pitchDeg - a.pitchDeg) * clampedT),
    radius: a.radius + (b.radius - a.radius) * clampedT,
  };
};

/**
 * Compute the world-space position at a given radial offset along the camera forward ray.
 */
export const pointAlongCameraCenter = (
  basis: CameraBasis,
  depthFromCamera: number
): Vec3 => {
  return {
    x: basis.eye.x + scale3(basis.forward, depthFromCamera).x,
    y: basis.eye.y + scale3(basis.forward, depthFromCamera).y,
    z: basis.eye.z + scale3(basis.forward, depthFromCamera).z,
  };
};
