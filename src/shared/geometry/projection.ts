import type {
  BlueprintFragment,
  CameraBasis,
  Fragment3D,
  ProjectedPoint,
  ProjectionConfig,
  Vec2,
  Vec3,
  ViewportSize,
} from './types.ts';
import {
  add3,
  centroid3,
  dot3,
  isFiniteVec2,
  isFiniteVec3,
  scale3,
  sub3,
} from './vec3.ts';

export const DEFAULT_PROJECTION: ProjectionConfig = {
  fovDeg: 42,
  near: 0.25,
};

export type ViewportTransform = {
  readonly cx: number;
  readonly cy: number;
  readonly scale: number;
};

/**
 * Compute focal length factor f = 1 / tan(fov / 2) with safe bounds.
 */
export const computeFocalLength = (fovDeg: number): number => {
  const safeFov = Number.isFinite(fovDeg)
    ? Math.max(10, Math.min(140, fovDeg))
    : DEFAULT_PROJECTION.fovDeg;
  const halfRad = (safeFov * Math.PI) / 360;
  return 1 / Math.tan(halfRad);
};

/**
 * Compute aspect-independent square viewport transform centered in the canvas.
 * Ensures identical normalized framing across mobile portrait and desktop landscape.
 */
export const computeViewportTransform = (
  viewport: ViewportSize
): ViewportTransform => {
  const w = Number.isFinite(viewport.width) && viewport.width > 0 ? viewport.width : 1;
  const h = Number.isFinite(viewport.height) && viewport.height > 0 ? viewport.height : 1;
  const minDim = Math.min(w, h);
  return {
    cx: w * 0.5,
    cy: h * 0.5,
    scale: minDim * 0.43,
  };
};

/**
 * Convert normalized view-plane coordinates into canvas pixel coordinates.
 */
export const ndcToCanvas = (
  ndc: Vec2,
  viewport: ViewportSize
): Vec2 => {
  const { cx, cy, scale } = computeViewportTransform(viewport);
  return {
    x: cx + ndc.x * scale,
    y: cy - ndc.y * scale,
  };
};

/**
 * Project a 3D world coordinate into camera depth, normalized view space,
 * and Canvas 2D pixel space. Safely rejects non-finite points or points behind near plane.
 */
export const projectWorldPoint = (
  point: Vec3,
  basis: CameraBasis,
  projection: ProjectionConfig = DEFAULT_PROJECTION,
  viewport: ViewportSize = { width: 800, height: 800 }
): ProjectedPoint => {
  if (!isFiniteVec3(point)) {
    return {
      visible: false,
      depth: 0,
      ndc: { x: 0, y: 0 },
      canvas: { x: 0, y: 0 },
    };
  }

  const delta = sub3(point, basis.eye);
  const depth = dot3(delta, basis.forward);

  if (!Number.isFinite(depth) || depth <= projection.near) {
    return {
      visible: false,
      depth: Number.isFinite(depth) ? depth : 0,
      ndc: { x: 0, y: 0 },
      canvas: { x: 0, y: 0 },
    };
  }

  const focal = computeFocalLength(projection.fovDeg);
  const xCam = dot3(delta, basis.right);
  const yCam = dot3(delta, basis.up);

  const ndc: Vec2 = {
    x: (xCam * focal) / depth,
    y: (yCam * focal) / depth,
  };

  if (!isFiniteVec2(ndc)) {
    return {
      visible: false,
      depth,
      ndc: { x: 0, y: 0 },
      canvas: { x: 0, y: 0 },
    };
  }

  return {
    visible: true,
    depth,
    ndc,
    canvas: ndcToCanvas(ndc, viewport),
  };
};

/**
 * Unproject a normalized 2D image-plane point along the camera viewing ray
 * at a specified forward depth from the camera eye.
 */
export const unprojectViewRayPoint = (
  ndcPoint: Vec2,
  depthFromCamera: number,
  basis: CameraBasis,
  projection: ProjectionConfig = DEFAULT_PROJECTION
): Vec3 => {
  const safeDepth = Math.max(projection.near + 0.1, depthFromCamera);
  const focal = computeFocalLength(projection.fovDeg);
  const ray = add3(
    basis.forward,
    add3(
      scale3(basis.right, ndcPoint.x / focal),
      scale3(basis.up, ndcPoint.y / focal)
    )
  );
  return add3(basis.eye, scale3(ray, safeDepth));
};

/**
 * Construct a 3D extruded prism fragment in world space from a canonical 2D blueprint.
 * Because both front and back vertices are extruded along the solution camera's rays,
 * side faces foreshorten cleanly to zero at exact alignment and expand into true
 * 3D bevels from every other perspective.
 */
export const buildFragment3D = (
  blueprint: BlueprintFragment,
  solutionBasis: CameraBasis,
  projection: ProjectionConfig = DEFAULT_PROJECTION
): Fragment3D => {
  const frontDepth = Math.max(
    projection.near + 1.0,
    solutionBasis.pose.radius + blueprint.depthOffset
  );
  const thickness = Math.max(0.12, blueprint.thickness);
  const backDepth = frontDepth + thickness;

  const frontVertices = blueprint.vertices.map((v) =>
    unprojectViewRayPoint(v, frontDepth, solutionBasis, projection)
  );
  const backVertices = blueprint.vertices.map((v) =>
    unprojectViewRayPoint(v, backDepth, solutionBasis, projection)
  );

  return {
    id: blueprint.id,
    label: blueprint.label,
    tone: blueprint.tone,
    layerOrder: blueprint.layerOrder,
    frontVertices,
    backVertices,
    centroid: centroid3(frontVertices),
    targetVertices: blueprint.vertices,
  };
};
