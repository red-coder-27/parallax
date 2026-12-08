# ADR-002: Custom Zero-Dependency 3D Projection Engine over WebGL / Three.js

- **Status:** Accepted *(rationale observed from `src/shared/geometry/`, `src/client/rendering/renderer.ts`, and `AGENTS.md`)*
- **Date:** 2026-12-08 *(documentation baseline)*

## Context

PARALLAX revolves around rotating multi-plane impossible-object fragments around `(0, 0, 0)` until their front silhouettes merge into one coherent figure. Crucially, the exact same 3D projection and vertex alignment check must execute identically inside the client Canvas loop **and** inside Devvit's serverless Hono backend (`POST /api/submit`) without GPU/WebGL dependencies.

## Decision

Build a deterministic, **zero-dependency strict TypeScript** 3D vector, spherical 2-DOF camera, ray-extruded prism builder, and projection alignment engine in `src/shared/geometry/`, paired with a pure **Canvas 2D** painter's-sort renderer in `src/client/rendering/renderer.ts`.

## Alternatives Considered

1. **Three.js / WebGL Engine:** Requires a WebGL context (which adds bundle megabytes in mobile feed WebViews, risks WebGL context loss inside nested iframes, and cannot share exact projection math cleanly with serverless Node verification without headless stubs).
2. **Pre-rendered 2D Sprite Rotations:** Cannot support true continuous 360° × 150° parallax exploration, beveled prism extrusion, dynamic centroid filaments, or arbitrary off-axis inspection.

## Consequences

### Positive
- **Mathematical Parity:** Client and server run the exact same `createCameraBasis`, `projectWorldPoint`, and `evaluateAlignment` functions (`src/shared/geometry/`). Zero client/server rounding discrepancy.
- **2-DOF Comfort:** Hard clamping `pitchDeg` to `[-75°, 75°]` eliminates gimbal lock and lost-in-space zoom errors (`DEFAULT_CAMERA_RADIUS = 10`).
- **Impossible-Object Fidelity:** Switching painter's sort priority to `layerOrder` above `0.9` alignment (`useLayerPriority` in `renderer.ts`) renders crisp Escher/Penrose cyclic overlaps that standard WebGL Z-buffers struggle with unless carefully hacked with stencil passes.

### Negative / Tradeoffs
- Limited to flat-shaded convex/concave extruded polygon fragments (`BlueprintFragment`) rather than textured meshes or dynamic shadow maps.
- Complex intersecting polyhedra outside alignment rely on heuristic depth-center sorting (`Math.abs(b.depth - a.depth) > 0.08`).

## Code Evidence
- [src/shared/geometry/vec3.ts](../../src/shared/geometry/vec3.ts), [camera.ts](../../src/shared/geometry/camera.ts), [projection.ts](../../src/shared/geometry/projection.ts), [alignment.ts](../../src/shared/geometry/alignment.ts), [src/client/rendering/renderer.ts](../../src/client/rendering/renderer.ts)
