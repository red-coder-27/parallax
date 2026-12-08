# Custom 3D Projection & Game Engine

PARALLAX uses **zero external 3D or physics libraries**. All 3D vectors, spherical camera transforms, perspective projections, ray-extruded prism generation, alignment scoring, and shaded polygon rendering live in `src/shared/geometry/` and `src/client/rendering/renderer.ts`.

---

## 1. Rendering & Alignment Pipeline

```mermaid
flowchart LR
    BP["BlueprintFragment (2D NDC polygons + depthOffset + thickness)"] -->|"buildFragment3D (at solutionPose)"| F3D["World Fragment3D (frontVertices, backVertices, centroid)"]
    Input["Player Pose (yawDeg, pitchDeg, radius=10)"] -->|"createCameraBasis"| Basis["Orthonormal Basis (eye, forward, right, up)"]
    F3D --> Eval["evaluateAlignment (RMS & maxVertex error)"]
    Basis --> Eval
    Basis --> Proj["projectWorldPoint (xCam, yCam, depth -> NDC & Canvas)"]
    F3D --> Proj
    Eval -->|"alignmentScore"| Effects["Backdrop Glow + Ghost View + Filaments"]
    Proj --> Faces["Build Front Cap, Back Cap & Side Quads (>0.75 px^2)"]
    Faces --> Sort["Painter's Sort (layerOrder override when >0.9 or revealing)"]
    Sort --> Draw["Canvas 2D Fill & Stroke + Reveal Flash"]
    Effects --> Draw
```

---

## 2. World Coordinate System & Spherical Camera (`camera.ts`)

World coordinate convention (`src/shared/geometry/types.ts`):
- Target fixed at origin: $T = (0, 0, 0)$.
- World Up: $U_{\text{world}} = (0, 1, 0)$.
- At `(yaw = 0°, pitch = 0°)`: `+X` points right, `+Y` points up, `+Z` points from origin toward viewer (`eye = (0, 0, +radius)`).

Given `yawDeg` wrapped to `[-180, 180)` and `pitchDeg` clamped to `[-75, 75]` in radians ($\psi, \theta$):

$$\text{eye} = R \cdot \big(\cos\theta \cdot \sin\psi,\ \sin\theta,\ \cos\theta \cdot \cos\psi\big)$$

Camera basis vectors:
1. $\text{forward} = \text{normalize}(T - \text{eye})$
2. $\text{right} = \text{normalize}(\text{forward} \times U_{\text{world}})$
3. $\text{up} = \text{normalize}(\text{right} \times \text{forward})$

Because `pitchDeg` is hard-clamped at $\pm 75^\circ$, $|\cos\theta| \ge \cos 75^\circ \approx 0.2588$, guaranteeing $\text{forward} \times U_{\text{world}}$ never approaches zero and **eliminating gimbal lock**.

Interpolating during Perfect Reveal (`interpolatePose`) uses `shortestAngleDiffDeg(from.yawDeg, to.yawDeg)` so crossing the `-180° / +180°` wrap seam always takes the short path.

---

## 3. Perspective Projection & Ray-Extruded Prisms (`projection.ts`)

### Focal Length & Normalized Framing
Default configuration: `fovDeg = 42`, `near = 0.25`.

$$f = \frac{1}{\tan(\text{fovRad} / 2)}$$

For any world vertex $P$:
1. $\Delta = P - \text{eye}$
2. $\text{depth} = \Delta \cdot \text{forward}$. If `!Number.isFinite(depth)` or `depth <= near`, projection marks `visible: false`.
3. Normalized perspective coordinates:
   $$x_{\text{ndc}} = \frac{(\Delta \cdot \text{right}) \cdot f}{\text{depth}}, \qquad y_{\text{ndc}} = \frac{(\Delta \cdot \text{up}) \cdot f}{\text{depth}}$$
4. Viewport canvas mapping (`computeViewportTransform`):
   $$\text{scale} = 0.43 \cdot \min(\text{width}, \text{height}), \quad x_{\text{px}} = \frac{w}{2} + x_{\text{ndc}} \cdot \text{scale}, \quad y_{\text{px}} = \frac{h}{2} - y_{\text{ndc}} \cdot \text{scale}$$

### Constructing Impossible-Object 3D Fragments (`buildFragment3D`)
Every blueprint vertex $v_{\text{ndc}} = (x, y)$ is unprojected backward into 3D space along the **solution camera's** viewing ray at two depths:
- $\text{frontDepth} = \max(\text{near} + 1.0,\ \text{solutionPose.radius} + \text{depthOffset})$
- $\text{backDepth} = \text{frontDepth} + \max(0.12,\ \text{thickness})$
- Viewing ray: $\vec{r}(v) = \text{forward}_{\text{sol}} + \frac{x}{f}\text{right}_{\text{sol}} + \frac{y}{f}\text{up}_{\text{sol}}$
- World vertex: $P(v, d) = \text{eye}_{\text{sol}} + d \cdot \vec{r}(v)$

Because front and back faces both follow the solution rays from `eye_sol`, from `solutionPose` the extruded side walls project cleanly onto zero 2D area (`area < 0.75 px^2` culled in `renderer.ts`) while from any off-axis angle they expand into beveled 3D architectural prisms.

---

## 4. Alignment Metric (`alignment.ts`)

For every fragment $F$ and matching vertex pair $(P_{\text{world}}, v_{\text{target}})$:
- If the projected vertex is clipped behind `near`, it adds squared penalty `CLIPPED_LANDMARK_PENALTY^2` ($2.5^2 = 6.25$) and caps `maxError >= 2.5`.
- Otherwise, vertex error is Euclidean distance in NDC: $e_i = \| p_{\text{ndc}, i} - v_{\text{target}, i} \|_2$.
- Over $N$ landmarks:
  $$\text{rmsError} = \sqrt{\frac{1}{N}\sum_{i=1}^{N} e_i^2}, \qquad \text{visibleRatio} = \frac{N_{\text{visible}}}{N}$$
- Alignment pass criteria (`isAligned`):
  $$\text{visibleRatio} === 1 \quad \land \quad \text{rmsError} \le 0.036 \quad \land \quad \text{maxError} \le 0.068$$
- Visual resonance mapping:
  $$\text{alignmentScore} = \text{clamp}\big(e^{-2.35 \cdot \text{rmsError}} \cdot \text{visibleRatio},\ 0,\ 1\big)$$

---

## 5. Canvas 2D Lighting, Depth Sort & Rendering (`renderer.ts`)

1. **Directional Lighting:** Computes face normal $\hat{n}$ in camera space and shades via dot product against `LIGHT_DIR_CAM = normalize3({ x: -0.45, y: 0.68, z: -0.58 })`, dimming side walls (`sideDim = 0.56`) relative to front faces (`1.0`).
2. **Impossible-Overlap Painter's Algorithm (`useLayerPriority`):**
   - Normally, faces sort strictly back-to-front by average camera `depth` (`Math.abs(b.depth - a.depth) > 0.08`, falling back to `a.layerOrder - b.layerOrder`).
   - Once `alignmentScore > 0.9 || revealProgress > 0`, front caps compare directly by `layerOrder` first, enabling genuine cyclic Impossible Tribar / Escher Stair interweaving without Z-fighting artifacts.
3. **Resonance, Filaments & Reveal:** Draws studio reticle rings, optional Ghost View (`0.03–0.37` alpha or `0.24–0.60` with Hint 3), centroid alignment filaments (`>= 0.64`), and sinusoidal white reveal outline flashes (`Math.sin(revealProgress * Math.PI) * 0.65`).
