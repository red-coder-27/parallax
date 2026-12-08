import type { Vec2, Vec3 } from './types.ts';

export const EPSILON = 1e-6;

/** Create a 2D vector. */
export const vec2 = (x: number, y: number): Vec2 => ({ x, y });

/** Create a 3D vector. */
export const vec3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** Check whether all components of a 2D vector are finite numbers. */
export const isFiniteVec2 = (v: Vec2): boolean =>
  Number.isFinite(v.x) && Number.isFinite(v.y);

/** Check whether all components of a 3D vector are finite numbers. */
export const isFiniteVec3 = (v: Vec3): boolean =>
  Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

/** Add two 3D vectors. */
export const add3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
});

/** Subtract vector b from vector a. */
export const sub3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});

/** Scale a 3D vector by a scalar. */
export const scale3 = (v: Vec3, s: number): Vec3 => ({
  x: v.x * s,
  y: v.y * s,
  z: v.z * s,
});

/** Compute the dot product of two 3D vectors. */
export const dot3 = (a: Vec3, b: Vec3): number =>
  a.x * b.x + a.y * b.y + a.z * b.z;

/** Compute the right-handed cross product a x b. */
export const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

/** Compute the Euclidean length of a 3D vector. */
export const length3 = (v: Vec3): number =>
  Math.hypot(v.x, v.y, v.z);

/** Compute the Euclidean distance between two 3D points. */
export const distance3 = (a: Vec3, b: Vec3): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Compute the Euclidean distance between two 2D points. */
export const distance2 = (a: Vec2, b: Vec2): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Safely normalize a 3D vector. Returns null when the vector is zero-length
 * or contains non-finite values.
 */
export const tryNormalize3 = (v: Vec3): Vec3 | null => {
  if (!isFiniteVec3(v)) {
    return null;
  }
  const len = length3(v);
  if (len <= EPSILON) {
    return null;
  }
  return {
    x: v.x / len,
    y: v.y / len,
    z: v.z / len,
  };
};

/**
 * Normalize a 3D vector, returning a fallback unit vector if degenerate.
 */
export const normalize3 = (
  v: Vec3,
  fallback: Vec3 = { x: 0, y: 0, z: 1 }
): Vec3 => tryNormalize3(v) ?? fallback;

/** Linearly interpolate between two 3D vectors with unclamped or clamped t. */
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

/** Compute the arithmetic centroid of a non-empty list of 3D points. */
export const centroid3 = (points: readonly Vec3[]): Vec3 => {
  if (points.length === 0) {
    return { x: 0, y: 0, z: 0 };
  }
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  const inv = 1 / points.length;
  return { x: sx * inv, y: sy * inv, z: sz * inv };
};
