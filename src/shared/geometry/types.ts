/**
 * 2D Cartesian vector in normalized view space or canvas pixel space.
 */
export type Vec2 = {
  readonly x: number;
  readonly y: number;
};

/**
 * 3D Cartesian vector in right-handed world or camera space.
 * World axes: +X right (at yaw 0), +Y up, +Z toward viewer (at yaw 0, pitch 0).
 */
export type Vec3 = {
  readonly x: number;
  readonly y: number;
  readonly z: number;
};

/**
 * Spherical orbit camera pose targeting the world origin (0, 0, 0).
 */
export type CameraPose = {
  /** Horizontal orbit angle in degrees, wrapped to [-180, 180). */
  readonly yawDeg: number;
  /** Vertical tilt angle in degrees, clamped to [-75, 75]. */
  readonly pitchDeg: number;
  /** Fixed orbital radius from the origin in world units (> 0). */
  readonly radius: number;
};

/**
 * Orthonormal camera basis vectors and eye position in world space.
 */
export type CameraBasis = {
  readonly eye: Vec3;
  readonly target: Vec3;
  readonly forward: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly pose: CameraPose;
};

/**
 * Perspective projection configuration.
 */
export type ProjectionConfig = {
  /** Vertical field of view in degrees (e.g. 42). */
  readonly fovDeg: number;
  /** Near clipping depth in world units (> 0). */
  readonly near: number;
};

/**
 * Canvas viewport dimensions in CSS pixels.
 */
export type ViewportSize = {
  readonly width: number;
  readonly height: number;
};

/**
 * Result of projecting a 3D world point through a camera and optional viewport.
 */
export type ProjectedPoint = {
  /** True when the point is strictly in front of the near plane and finite. */
  readonly visible: boolean;
  /** Depth along the camera forward axis (> near when visible). */
  readonly depth: number;
  /** Aspect-independent normalized view-plane coordinates where unit circle fits viewport. */
  readonly ndc: Vec2;
  /** Canvas pixel coordinates (0, 0 at top-left). */
  readonly canvas: Vec2;
};

/**
 * Semantic tone role for a fragment, mapped to design tokens by the renderer.
 */
export type FragmentTone = 'primary' | 'secondary' | 'accent' | 'highlight';

/**
 * 2D blueprint polygon and landmarks defined in canonical solution NDC space.
 */
export type BlueprintFragment = {
  readonly id: string;
  readonly label: string;
  readonly tone: FragmentTone;
  /** Ordered 2D polygon vertices in canonical view space (typically [-0.85, 0.85]). */
  readonly vertices: readonly Vec2[];
  /** Depth along the canonical solution ray relative to camera radius. */
  readonly depthOffset: number;
  /** Extrusion thickness along the canonical viewing rays (world units). */
  readonly thickness: number;
  /** Relative rendering priority at exact alignment (higher renders on top). */
  readonly layerOrder: number;
};

/**
 * Realized 3D polyhedral prism in world space built from a blueprint fragment.
 */
export type Fragment3D = {
  readonly id: string;
  readonly label: string;
  readonly tone: FragmentTone;
  readonly layerOrder: number;
  /** Front cap vertices in world space (face facing the solution camera). */
  readonly frontVertices: readonly Vec3[];
  /** Back cap vertices in world space (extruded along solution rays). */
  readonly backVertices: readonly Vec3[];
  /** Centroid of the front face in world space. */
  readonly centroid: Vec3;
  /** Canonical 2D blueprint vertices that this fragment aligns onto. */
  readonly targetVertices: readonly Vec2[];
};

/**
 * Quantitative result of comparing a camera pose's projected 3D geometry
 * against the canonical blueprint silhouette.
 */
export type AlignmentResult = {
  /** True when projected geometry satisfies both RMS and max-vertex tolerances. */
  readonly isAligned: boolean;
  /** Normalized alignment progress in [0, 1], where 1.0 is exact alignment. */
  readonly alignmentScore: number;
  /** Root-mean-square normalized screen-space error across all landmarks. */
  readonly rmsError: number;
  /** Maximum normalized screen-space error across any landmark. */
  readonly maxError: number;
  /** Shortest signed horizontal angle from current yaw to solution yaw (deg). */
  readonly yawDeltaDeg: number;
  /** Signed vertical angle from current pitch to solution pitch (deg). */
  readonly pitchDeltaDeg: number;
  /** Fraction of landmarks visible in front of the near plane [0, 1]. */
  readonly visibleRatio: number;
};
