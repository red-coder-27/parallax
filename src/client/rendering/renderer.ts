import {
  DEFAULT_PROJECTION,
  ndcToCanvas,
  projectWorldPoint,
} from '../../shared/geometry/projection.ts';
import type {
  AlignmentResult,
  CameraBasis,
  Fragment3D,
  FragmentTone,
  ProjectionConfig,
  Vec2,
  Vec3,
  ViewportSize,
} from '../../shared/geometry/types.ts';
import {
  cross3,
  dot3,
  normalize3,
  sub3,
} from '../../shared/geometry/vec3.ts';

export type RenderSceneParams = {
  readonly ctx: CanvasRenderingContext2D;
  readonly viewport: ViewportSize;
  readonly fragments: readonly Fragment3D[];
  readonly cameraBasis: CameraBasis;
  readonly alignment: AlignmentResult;
  readonly accentHex: string;
  readonly projection?: ProjectionConfig;
  readonly showGhostView: boolean;
  readonly ghostBoostAuthorized: boolean;
  readonly revealProgress: number;
  readonly timeMs: number;
  readonly reducedMotion: boolean;
};

type RenderableFace = {
  readonly depth: number;
  readonly layerOrder: number;
  readonly isFrontCap: boolean;
  readonly points: readonly Vec2[];
  readonly fillStyle: string;
  readonly strokeStyle: string;
  readonly lineWidth: number;
};

const LIGHT_DIR_CAM = normalize3({ x: -0.45, y: 0.68, z: -0.58 });

const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    return { r: 56, g: 189, b: 248 };
  }
  const num = Number.parseInt(clean, 16);
  if (!Number.isFinite(num)) {
    return { r: 56, g: 189, b: 248 };
  }
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
};

const rgba = (
  rgb: { r: number; g: number; b: number },
  alpha: number
): string => `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(3)})`;

const shadeTone = (
  tone: FragmentTone,
  accentRgb: { r: number; g: number; b: number },
  lightFactor: number,
  isSideWall: boolean,
  resonance: number,
  revealProgress: number
): string => {
  const boost = 1 + revealProgress * 0.18 + resonance * 0.08;
  const sideDim = isSideWall ? 0.56 : 1.0;
  const shade = Math.max(0.28, Math.min(1.15, (0.58 + 0.48 * lightFactor) * sideDim * boost));

  if (tone === 'accent') {
    return rgba(
      {
        r: Math.min(255, Math.round(accentRgb.r * shade)),
        g: Math.min(255, Math.round(accentRgb.g * shade)),
        b: Math.min(255, Math.round(accentRgb.b * shade)),
      },
      isSideWall ? 0.86 : 0.94
    );
  }
  if (tone === 'highlight') {
    const mix = 0.35;
    return rgba(
      {
        r: Math.min(255, Math.round((242 * (1 - mix) + accentRgb.r * mix) * shade)),
        g: Math.min(255, Math.round((246 * (1 - mix) + accentRgb.g * mix) * shade)),
        b: Math.min(255, Math.round((255 * (1 - mix) + accentRgb.b * mix) * shade)),
      },
      isSideWall ? 0.88 : 0.96
    );
  }
  if (tone === 'secondary') {
    return rgba(
      {
        r: Math.min(255, Math.round(148 * shade)),
        g: Math.min(255, Math.round(166 * shade)),
        b: Math.min(255, Math.round(192 * shade)),
      },
      isSideWall ? 0.84 : 0.92
    );
  }
  // primary: architectural slate-ivory
  return rgba(
    {
      r: Math.min(255, Math.round(218 * shade)),
      g: Math.min(255, Math.round(226 * shade)),
      b: Math.min(255, Math.round(238 * shade)),
    },
    isSideWall ? 0.86 : 0.94
  );
};

const computePolygonNormal = (
  pts: readonly Vec3[],
  basis: CameraBasis
): number => {
  if (pts.length < 3) {
    return 0.6;
  }
  const p0 = pts[0]!;
  const p1 = pts[1]!;
  const p2 = pts[2]!;
  const edge1 = sub3(p1, p0);
  const edge2 = sub3(p2, p0);
  const worldNormal = normalize3(cross3(edge1, edge2));
  const camNormal = {
    x: dot3(worldNormal, basis.right),
    y: dot3(worldNormal, basis.up),
    z: dot3(worldNormal, basis.forward),
  };
  return Math.abs(dot3(camNormal, LIGHT_DIR_CAM));
};

const drawBackdropAndReticle = (
  ctx: CanvasRenderingContext2D,
  viewport: ViewportSize,
  accentRgb: { r: number; g: number; b: number },
  alignmentScore: number,
  revealProgress: number
): void => {
  const { width, height } = viewport;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);

  // Deep obsidian background with subtle studio radial glow
  const bgGrad = ctx.createRadialGradient(
    cx,
    cy,
    minDim * 0.04,
    cx,
    cy,
    Math.max(width, height) * 0.72
  );
  const glowAlpha = 0.08 + alignmentScore * 0.08 + revealProgress * 0.14;
  bgGrad.addColorStop(0, rgba(accentRgb, glowAlpha));
  bgGrad.addColorStop(0.45, '#0d1320');
  bgGrad.addColorStop(1, '#070a10');

  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric instrument reticle
  const outerR = minDim * 0.41;
  const innerR = minDim * 0.30;
  ctx.save();
  ctx.strokeStyle = rgba(
    accentRgb,
    0.07 + alignmentScore * 0.14 + revealProgress * 0.2
  );
  ctx.lineWidth = 1;

  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cardinal precision ticks on the outer reticle
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const x1 = cx + Math.cos(angle) * (outerR - 6);
    const y1 = cy + Math.sin(angle) * (outerR - 6);
    const x2 = cx + Math.cos(angle) * (outerR + 6);
    const y2 = cy + Math.sin(angle) * (outerR + 6);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
};

const drawGhostView = (
  ctx: CanvasRenderingContext2D,
  viewport: ViewportSize,
  fragments: readonly Fragment3D[],
  accentRgb: { r: number; g: number; b: number },
  alignmentScore: number,
  ghostBoostAuthorized: boolean,
  revealProgress: number
): void => {
  // Ghost visibility scales genuinely with alignment progress.
  // Before alignment rises, it remains ultra-subtle unless Hint 3 was activated.
  const progressFactor = Math.max(0, (alignmentScore - 0.32) / 0.68);
  const baseAlpha = ghostBoostAuthorized
    ? 0.24 + progressFactor * 0.36
    : 0.03 + progressFactor * 0.34;
  const finalAlpha = Math.max(0, baseAlpha * (1 - revealProgress * 0.85));

  if (finalAlpha <= 0.01) {
    return;
  }

  ctx.save();
  ctx.strokeStyle = rgba(accentRgb, finalAlpha);
  ctx.lineWidth = ghostBoostAuthorized ? 1.5 : 1.1;
  ctx.setLineDash([5, 5]);

  for (const frag of fragments) {
    if (frag.targetVertices.length < 3) {
      continue;
    }
    ctx.beginPath();
    frag.targetVertices.forEach((v, idx) => {
      const pt = ndcToCanvas(v, viewport);
      if (idx === 0) {
        ctx.moveTo(pt.x, pt.y);
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    });
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
};

const drawAlignmentFilaments = (
  ctx: CanvasRenderingContext2D,
  viewport: ViewportSize,
  fragments: readonly Fragment3D[],
  basis: CameraBasis,
  projection: ProjectionConfig,
  accentRgb: { r: number; g: number; b: number },
  alignmentScore: number,
  revealProgress: number
): void => {
  if (alignmentScore < 0.64 || revealProgress > 0.9) {
    return;
  }
  const intensity = Math.min(1, (alignmentScore - 0.64) / 0.32);
  const alpha = intensity * 0.42 * (1 - revealProgress);
  if (alpha <= 0.01) {
    return;
  }

  ctx.save();
  ctx.strokeStyle = rgba(accentRgb, alpha);
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);

  for (const frag of fragments) {
    const centroidProj = projectWorldPoint(
      frag.centroid,
      basis,
      projection,
      viewport
    );
    if (!centroidProj.visible || frag.targetVertices.length === 0) {
      continue;
    }
    let tx = 0;
    let ty = 0;
    for (const tv of frag.targetVertices) {
      tx += tv.x;
      ty += tv.y;
    }
    const targetCentroid = ndcToCanvas(
      {
        x: tx / frag.targetVertices.length,
        y: ty / frag.targetVertices.length,
      },
      viewport
    );
    ctx.beginPath();
    ctx.moveTo(centroidProj.canvas.x, centroidProj.canvas.y);
    ctx.lineTo(targetCentroid.x, targetCentroid.y);
    ctx.stroke();
  }
  ctx.restore();
};

/**
 * Render the complete 3D perspective sculpture, Ghost View, Alignment Resonance,
 * and Perfect Reveal onto a 2D canvas.
 */
export const renderParallaxScene = (params: RenderSceneParams): void => {
  const {
    ctx,
    viewport,
    fragments,
    cameraBasis,
    alignment,
    accentHex,
    projection = DEFAULT_PROJECTION,
    showGhostView,
    ghostBoostAuthorized,
    revealProgress,
    timeMs,
    reducedMotion,
  } = params;

  const accentRgb = hexToRgb(accentHex);
  const resonance = Math.max(0, (alignment.alignmentScore - 0.55) / 0.45);
  const pulse =
    reducedMotion || resonance <= 0
      ? 0
      : 0.5 + 0.5 * Math.sin(timeMs * 0.005);

  drawBackdropAndReticle(
    ctx,
    viewport,
    accentRgb,
    alignment.alignmentScore,
    revealProgress
  );

  if (showGhostView || ghostBoostAuthorized) {
    drawGhostView(
      ctx,
      viewport,
      fragments,
      accentRgb,
      alignment.alignmentScore,
      ghostBoostAuthorized,
      revealProgress
    );
  }

  // Build projected 3D prism faces and sort back-to-front
  const faces: RenderableFace[] = [];
  const edgeAlpha = 0.28 + resonance * 0.42 + pulse * 0.1 + revealProgress * 0.28;
  const frontStroke = rgba(accentRgb, Math.min(0.95, edgeAlpha));
  const sideStroke = rgba({ r: 226, g: 232, b: 240 }, 0.16);

  for (const frag of fragments) {
    const n = frag.frontVertices.length;
    if (n < 3 || frag.backVertices.length !== n) {
      continue;
    }

    const frontProjected = frag.frontVertices.map((v) =>
      projectWorldPoint(v, cameraBasis, projection, viewport)
    );
    const backProjected = frag.backVertices.map((v) =>
      projectWorldPoint(v, cameraBasis, projection, viewport)
    );

    // Back cap
    if (backProjected.every((p) => p.visible)) {
      let depthSum = 0;
      for (const p of backProjected) depthSum += p.depth;
      const light = computePolygonNormal(frag.backVertices, cameraBasis);
      faces.push({
        depth: depthSum / n + 0.02,
        layerOrder: frag.layerOrder,
        isFrontCap: false,
        points: backProjected.map((p) => p.canvas),
        fillStyle: shadeTone(
          frag.tone,
          accentRgb,
          light,
          true,
          resonance,
          revealProgress
        ),
        strokeStyle: sideStroke,
        lineWidth: 0.9,
      });
    }

    // Side quads
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const f0 = frontProjected[i];
      const f1 = frontProjected[next];
      const b1 = backProjected[next];
      const b0 = backProjected[i];
      const wf0 = frag.frontVertices[i];
      const wf1 = frag.frontVertices[next];
      const wb0 = frag.backVertices[i];
      if (!f0 || !f1 || !b1 || !b0 || !wf0 || !wf1 || !wb0) {
        continue;
      }
      if (!f0.visible || !f1.visible || !b1.visible || !b0.visible) {
        continue;
      }
      // Compute 2D projected area; skip zero-area side walls when aligned
      const area = Math.abs(
        (f1.canvas.x - f0.canvas.x) * (b0.canvas.y - f0.canvas.y) -
          (b0.canvas.x - f0.canvas.x) * (f1.canvas.y - f0.canvas.y)
      );
      if (area < 0.75) {
        continue;
      }
      const sideLight = computePolygonNormal([wf0, wf1, wb0], cameraBasis);
      faces.push({
        depth: (f0.depth + f1.depth + b1.depth + b0.depth) * 0.25 + 0.01,
        layerOrder: frag.layerOrder,
        isFrontCap: false,
        points: [f0.canvas, f1.canvas, b1.canvas, b0.canvas],
        fillStyle: shadeTone(
          frag.tone,
          accentRgb,
          sideLight,
          true,
          resonance,
          revealProgress
        ),
        strokeStyle: sideStroke,
        lineWidth: 0.85,
      });
    }

    // Front cap
    if (frontProjected.every((p) => p.visible)) {
      let depthSum = 0;
      for (const p of frontProjected) depthSum += p.depth;
      const light = computePolygonNormal(frag.frontVertices, cameraBasis);
      faces.push({
        depth: depthSum / n,
        layerOrder: frag.layerOrder,
        isFrontCap: true,
        points: frontProjected.map((p) => p.canvas),
        fillStyle: shadeTone(
          frag.tone,
          accentRgb,
          light,
          false,
          resonance,
          revealProgress
        ),
        strokeStyle:
          resonance > 0.25 || revealProgress > 0
            ? frontStroke
            : 'rgba(241, 245, 249, 0.34)',
        lineWidth: 1.15 + resonance * 0.7 + revealProgress * 0.8,
      });
    }
  }

  // Sort back-to-front; when alignment is near-lock, honor layerOrder for impossible overlaps
  const useLayerPriority = alignment.alignmentScore > 0.9 || revealProgress > 0;
  faces.sort((a, b) => {
    if (useLayerPriority && a.isFrontCap && b.isFrontCap) {
      if (a.layerOrder !== b.layerOrder) {
        return a.layerOrder - b.layerOrder;
      }
    }
    if (Math.abs(b.depth - a.depth) > 0.08) {
      return b.depth - a.depth;
    }
    return a.layerOrder - b.layerOrder;
  });

  // Draw sorted faces
  ctx.save();
  ctx.lineJoin = 'round';
  for (const face of faces) {
    if (face.points.length < 3) {
      continue;
    }
    ctx.beginPath();
    face.points.forEach((pt, idx) => {
      if (idx === 0) {
        ctx.moveTo(pt.x, pt.y);
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    });
    ctx.closePath();
    ctx.fillStyle = face.fillStyle;
    ctx.fill();
    ctx.strokeStyle = face.strokeStyle;
    ctx.lineWidth = face.lineWidth;
    ctx.stroke();
  }
  ctx.restore();

  drawAlignmentFilaments(
    ctx,
    viewport,
    fragments,
    cameraBasis,
    projection,
    accentRgb,
    alignment.alignmentScore,
    revealProgress
  );

  // Perfect Reveal radiant seam flash
  if (revealProgress > 0 && revealProgress < 1) {
    const flashAlpha = Math.sin(revealProgress * Math.PI) * 0.65;
    ctx.save();
    ctx.strokeStyle = rgba({ r: 255, g: 255, b: 255 }, flashAlpha);
    ctx.lineWidth = 2.4;
    for (const frag of fragments) {
      if (frag.targetVertices.length < 3) continue;
      ctx.beginPath();
      frag.targetVertices.forEach((v, idx) => {
        const pt = ndcToCanvas(v, viewport);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }
};
