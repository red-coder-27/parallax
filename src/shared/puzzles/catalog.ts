import { DEFAULT_ALIGNMENT_TOLERANCE } from '../geometry/alignment.ts';
import { DEFAULT_PROJECTION } from '../geometry/projection.ts';
import type { BlueprintFragment, Vec2 } from '../geometry/types.ts';
import { vec2 } from '../geometry/vec3.ts';
import type { PuzzleDefinition } from './types.ts';

const rotate2D = (p: Vec2, angleDeg: number): Vec2 => {
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: Number((p.x * c - p.y * s).toFixed(4)),
    y: Number((p.x * s + p.y * c).toFixed(4)),
  };
};

const rotatePoly = (pts: readonly Vec2[], angleDeg: number): readonly Vec2[] =>
  pts.map((p) => rotate2D(p, angleDeg));

const buildArcBand = (
  startDeg: number,
  endDeg: number,
  innerR: number,
  outerR: number,
  segments: number,
  center: Vec2 = { x: 0, y: 0 }
): readonly Vec2[] => {
  const outer: Vec2[] = [];
  const inner: Vec2[] = [];
  for (let i = 0; i <= segments; i++) {
    const deg = startDeg + ((endDeg - startDeg) * i) / segments;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    outer.push({
      x: Number((center.x + outerR * cos).toFixed(4)),
      y: Number((center.y + outerR * sin).toFixed(4)),
    });
    inner.unshift({
      x: Number((center.x + innerR * cos).toFixed(4)),
      y: Number((center.y + innerR * sin).toFixed(4)),
    });
  }
  return [...outer, ...inner];
};

// Puzzle 1: Penrose Tribar — 3 identical 120°-rotated impossible L-ribbons,
// each split into an outer beam and an inner bevel at opposing depths.
const buildPenroseTribarFragments = (): readonly BlueprintFragment[] => {
  const outerBeamBase: readonly Vec2[] = [
    vec2(-0.58, -0.34),
    vec2(-0.46, -0.44),
    vec2(0.08, 0.50),
    vec2(0.0, 0.64),
  ];
  const innerBevelBase: readonly Vec2[] = [
    vec2(0.0, 0.64),
    vec2(0.08, 0.50),
    vec2(-0.22, -0.02),
    vec2(0.18, -0.02),
    vec2(0.26, -0.14),
    vec2(-0.38, -0.14),
  ];
  const tones: readonly ('primary' | 'secondary' | 'accent')[] = [
    'primary',
    'secondary',
    'accent',
  ];
  const outerDepths = [-2.9, 2.5, -2.1] as const;
  const innerDepths = [2.8, -2.4, 1.9] as const;

  const fragments: BlueprintFragment[] = [];
  for (let i = 0; i < 3; i++) {
    const angle = i * 120;
    const tone = tones[i] ?? 'primary';
    fragments.push({
      id: `tribar-outer-${i}`,
      label: `Outer Strut ${i + 1}`,
      tone,
      vertices: rotatePoly(outerBeamBase, angle),
      depthOffset: outerDepths[i] ?? -2.2,
      thickness: 0.42,
      layerOrder: i * 2 + 1,
    });
    fragments.push({
      id: `tribar-inner-${i}`,
      label: `Inner Bevel ${i + 1}`,
      tone: i === 2 ? 'highlight' : tone,
      vertices: rotatePoly(innerBevelBase, angle),
      depthOffset: innerDepths[i] ?? 2.2,
      thickness: 0.34,
      layerOrder: i * 2,
    });
  }
  return fragments;
};

// Puzzle 2: Impossible Cube — Isometric hexagonal boundary with impossible overlapping struts.
const buildImpossibleCubeFragments = (): readonly BlueprintFragment[] => {
  const topLeftWall: readonly Vec2[] = [
    vec2(0, 0.68),
    vec2(-0.58, 0.34),
    vec2(-0.58, -0.34),
    vec2(-0.44, -0.26),
    vec2(-0.44, 0.26),
    vec2(0, 0.52),
  ];
  const topRightWall: readonly Vec2[] = [
    vec2(0, 0.68),
    vec2(0.58, 0.34),
    vec2(0.58, -0.34),
    vec2(0.44, -0.26),
    vec2(0.44, 0.26),
    vec2(0, 0.52),
  ];
  const bottomFloor: readonly Vec2[] = [
    vec2(-0.58, -0.34),
    vec2(0, -0.68),
    vec2(0.58, -0.34),
    vec2(0.44, -0.26),
    vec2(0, -0.52),
    vec2(-0.44, -0.26),
  ];
  const strutUp: readonly Vec2[] = [
    vec2(-0.07, -0.52),
    vec2(0.07, -0.52),
    vec2(0.07, 0.10),
    vec2(-0.07, 0.10),
  ];
  const strutLeft: readonly Vec2[] = [
    vec2(-0.44, 0.26),
    vec2(-0.37, 0.14),
    vec2(0.14, -0.15),
    vec2(0.07, -0.03),
  ];
  const strutRight: readonly Vec2[] = [
    vec2(0.44, 0.26),
    vec2(0.37, 0.14),
    vec2(-0.14, -0.15),
    vec2(-0.07, -0.03),
  ];
  const coreDiamond: readonly Vec2[] = [
    vec2(0, 0.20),
    vec2(0.18, 0.10),
    vec2(0, 0.0),
    vec2(-0.18, 0.10),
  ];

  return [
    {
      id: 'cube-left',
      label: 'West Frame',
      tone: 'primary',
      vertices: topLeftWall,
      depthOffset: -2.8,
      thickness: 0.44,
      layerOrder: 1,
    },
    {
      id: 'cube-right',
      label: 'East Frame',
      tone: 'secondary',
      vertices: topRightWall,
      depthOffset: 2.6,
      thickness: 0.44,
      layerOrder: 2,
    },
    {
      id: 'cube-floor',
      label: 'Basal Frame',
      tone: 'primary',
      vertices: bottomFloor,
      depthOffset: -1.7,
      thickness: 0.4,
      layerOrder: 0,
    },
    {
      id: 'cube-strut-up',
      label: 'Vertical Spine',
      tone: 'accent',
      vertices: strutUp,
      depthOffset: 2.9,
      thickness: 0.32,
      layerOrder: 4,
    },
    {
      id: 'cube-strut-left',
      label: 'Port Diagonal',
      tone: 'secondary',
      vertices: strutLeft,
      depthOffset: -2.2,
      thickness: 0.32,
      layerOrder: 3,
    },
    {
      id: 'cube-strut-right',
      label: 'Starboard Diagonal',
      tone: 'accent',
      vertices: strutRight,
      depthOffset: 1.5,
      thickness: 0.32,
      layerOrder: 5,
    },
    {
      id: 'cube-core',
      label: 'Apex Keystone',
      tone: 'highlight',
      vertices: coreDiamond,
      depthOffset: -0.6,
      thickness: 0.35,
      layerOrder: 6,
    },
  ];
};

// Puzzle 3: Celestial Astrolabe — Concentric arc bands, meridian axis, and tilted pointer.
const buildAstrolabeFragments = (): readonly BlueprintFragment[] => [
  {
    id: 'astro-outer-ne',
    label: 'Outer Quadrant I',
    tone: 'primary',
    vertices: buildArcBand(12, 118, 0.56, 0.68, 6),
    depthOffset: -2.9,
    thickness: 0.38,
    layerOrder: 1,
  },
  {
    id: 'astro-outer-sw',
    label: 'Outer Quadrant III',
    tone: 'secondary',
    vertices: buildArcBand(192, 298, 0.56, 0.68, 6),
    depthOffset: 2.7,
    thickness: 0.38,
    layerOrder: 1,
  },
  {
    id: 'astro-inner-nw',
    label: 'Ecliptic Arc North',
    tone: 'accent',
    vertices: buildArcBand(108, 232, 0.32, 0.43, 5),
    depthOffset: 2.1,
    thickness: 0.32,
    layerOrder: 2,
  },
  {
    id: 'astro-inner-se',
    label: 'Ecliptic Arc South',
    tone: 'primary',
    vertices: buildArcBand(288, 412, 0.32, 0.43, 5),
    depthOffset: -2.1,
    thickness: 0.32,
    layerOrder: 2,
  },
  {
    id: 'astro-meridian',
    label: 'Meridian Pillar',
    tone: 'secondary',
    vertices: [
      vec2(-0.045, 0.72),
      vec2(0.045, 0.72),
      vec2(0.045, -0.72),
      vec2(-0.045, -0.72),
    ],
    depthOffset: -1.1,
    thickness: 0.3,
    layerOrder: 3,
  },
  {
    id: 'astro-pointer',
    label: 'Alidade Needle',
    tone: 'highlight',
    vertices: rotatePoly(
      [vec2(-0.54, 0.04), vec2(0.54, 0.04), vec2(0.54, -0.04), vec2(-0.54, -0.04)],
      32
    ),
    depthOffset: 1.4,
    thickness: 0.28,
    layerOrder: 4,
  },
  {
    id: 'astro-core',
    label: 'Polar Pivot',
    tone: 'accent',
    vertices: [
      vec2(0, 0.16),
      vec2(0.16, 0),
      vec2(0, -0.16),
      vec2(-0.16, 0),
    ],
    depthOffset: -3.1,
    thickness: 0.36,
    layerOrder: 5,
  },
];

// Puzzle 4: Chronos Hourglass — Balanced twin-chamber vessel with flowing center prism.
const buildHourglassFragments = (): readonly BlueprintFragment[] => [
  {
    id: 'hg-cap-top',
    label: 'Zenith Plinth',
    tone: 'secondary',
    vertices: [
      vec2(-0.48, 0.66),
      vec2(0.48, 0.66),
      vec2(0.44, 0.54),
      vec2(-0.44, 0.54),
    ],
    depthOffset: -2.8,
    thickness: 0.4,
    layerOrder: 2,
  },
  {
    id: 'hg-upper-left',
    label: 'Upper Chamber Port',
    tone: 'primary',
    vertices: [
      vec2(-0.40, 0.52),
      vec2(-0.02, 0.52),
      vec2(-0.02, 0.04),
      vec2(-0.12, 0.04),
    ],
    depthOffset: 2.5,
    thickness: 0.36,
    layerOrder: 1,
  },
  {
    id: 'hg-upper-right',
    label: 'Upper Chamber Starboard',
    tone: 'accent',
    vertices: [
      vec2(0.02, 0.52),
      vec2(0.40, 0.52),
      vec2(0.12, 0.04),
      vec2(0.02, 0.04),
    ],
    depthOffset: -1.8,
    thickness: 0.36,
    layerOrder: 1,
  },
  {
    id: 'hg-neck-diamond',
    label: 'Aperture Grain',
    tone: 'highlight',
    vertices: [
      vec2(0, 0.14),
      vec2(0.11, 0),
      vec2(0, -0.14),
      vec2(-0.11, 0),
    ],
    depthOffset: 3.0,
    thickness: 0.3,
    layerOrder: 4,
  },
  {
    id: 'hg-lower-chamber',
    label: 'Lower Reservoir',
    tone: 'primary',
    vertices: [
      vec2(-0.12, -0.04),
      vec2(0.12, -0.04),
      vec2(0.40, -0.52),
      vec2(-0.40, -0.52),
    ],
    depthOffset: -2.3,
    thickness: 0.38,
    layerOrder: 0,
  },
  {
    id: 'hg-cap-bottom',
    label: 'Nadir Plinth',
    tone: 'secondary',
    vertices: [
      vec2(-0.44, -0.54),
      vec2(0.44, -0.54),
      vec2(0.48, -0.66),
      vec2(-0.48, -0.66),
    ],
    depthOffset: 1.9,
    thickness: 0.4,
    layerOrder: 2,
  },
];

// Puzzle 5: Origami Crane — Folded geometric bird in flight.
const buildOrigamiCraneFragments = (): readonly BlueprintFragment[] => [
  {
    id: 'crane-body',
    label: 'Folded Torso',
    tone: 'primary',
    vertices: [
      vec2(-0.16, 0.06),
      vec2(0.16, 0.06),
      vec2(0.24, -0.18),
      vec2(-0.22, -0.18),
    ],
    depthOffset: -1.4,
    thickness: 0.38,
    layerOrder: 2,
  },
  {
    id: 'crane-wing-left',
    label: 'North Wing',
    tone: 'accent',
    vertices: [
      vec2(-0.14, 0.08),
      vec2(-0.62, 0.56),
      vec2(-0.46, -0.04),
      vec2(-0.22, -0.14),
    ],
    depthOffset: 2.8,
    thickness: 0.34,
    layerOrder: 3,
  },
  {
    id: 'crane-wing-right',
    label: 'South Wing',
    tone: 'secondary',
    vertices: [
      vec2(0.14, 0.08),
      vec2(0.58, 0.50),
      vec2(0.42, -0.08),
      vec2(0.20, -0.14),
    ],
    depthOffset: -2.9,
    thickness: 0.34,
    layerOrder: 1,
  },
  {
    id: 'crane-neck',
    label: 'Ascending Neck',
    tone: 'primary',
    vertices: [
      vec2(0.14, 0.06),
      vec2(0.36, 0.42),
      vec2(0.44, 0.38),
      vec2(0.24, -0.16),
    ],
    depthOffset: 2.0,
    thickness: 0.32,
    layerOrder: 4,
  },
  {
    id: 'crane-head',
    label: 'Crested Beak',
    tone: 'highlight',
    vertices: [
      vec2(0.36, 0.42),
      vec2(0.62, 0.34),
      vec2(0.42, 0.30),
    ],
    depthOffset: -2.4,
    thickness: 0.3,
    layerOrder: 5,
  },
  {
    id: 'crane-tail',
    label: 'Upturned Tail',
    tone: 'secondary',
    vertices: [
      vec2(-0.22, -0.16),
      vec2(-0.54, 0.24),
      vec2(-0.42, 0.28),
      vec2(-0.16, -0.02),
    ],
    depthOffset: 1.3,
    thickness: 0.32,
    layerOrder: 2,
  },
  {
    id: 'crane-keel',
    label: 'Belly Fold',
    tone: 'accent',
    vertices: [
      vec2(-0.20, -0.18),
      vec2(0.22, -0.18),
      vec2(0.02, -0.44),
    ],
    depthOffset: -3.0,
    thickness: 0.35,
    layerOrder: 0,
  },
];

// Puzzle 6: Beacon Spire — Architectural lighthouse & dual light-beam rays.
const buildBeaconSpireFragments = (): readonly BlueprintFragment[] => [
  {
    id: 'beacon-base',
    label: 'Foundation Pier',
    tone: 'secondary',
    vertices: [
      vec2(-0.34, -0.66),
      vec2(0.34, -0.66),
      vec2(0.26, -0.46),
      vec2(-0.26, -0.46),
    ],
    depthOffset: 2.7,
    thickness: 0.42,
    layerOrder: 1,
  },
  {
    id: 'beacon-lower-shaft',
    label: 'Lower Tower',
    tone: 'primary',
    vertices: [
      vec2(-0.22, -0.46),
      vec2(0.22, -0.46),
      vec2(0.17, -0.08),
      vec2(-0.17, -0.08),
    ],
    depthOffset: -2.5,
    thickness: 0.4,
    layerOrder: 2,
  },
  {
    id: 'beacon-upper-shaft',
    label: 'Upper Tower',
    tone: 'secondary',
    vertices: [
      vec2(-0.17, -0.08),
      vec2(0.17, -0.08),
      vec2(0.13, 0.26),
      vec2(-0.13, 0.26),
    ],
    depthOffset: 1.9,
    thickness: 0.38,
    layerOrder: 3,
  },
  {
    id: 'beacon-gallery',
    label: 'Watch Gallery',
    tone: 'accent',
    vertices: [
      vec2(-0.22, 0.26),
      vec2(0.22, 0.26),
      vec2(0.18, 0.34),
      vec2(-0.18, 0.34),
    ],
    depthOffset: -2.9,
    thickness: 0.36,
    layerOrder: 4,
  },
  {
    id: 'beacon-lantern',
    label: 'Fresnel Core',
    tone: 'highlight',
    vertices: [
      vec2(-0.11, 0.34),
      vec2(0.11, 0.34),
      vec2(0.11, 0.50),
      vec2(-0.11, 0.50),
    ],
    depthOffset: 2.4,
    thickness: 0.32,
    layerOrder: 5,
  },
  {
    id: 'beacon-roof',
    label: 'Cupola Cap',
    tone: 'primary',
    vertices: [
      vec2(-0.14, 0.50),
      vec2(0.14, 0.50),
      vec2(0.0, 0.68),
    ],
    depthOffset: -1.4,
    thickness: 0.34,
    layerOrder: 6,
  },
  {
    id: 'beacon-beam-east',
    label: 'East Sweeping Beam',
    tone: 'highlight',
    vertices: [
      vec2(0.13, 0.45),
      vec2(0.68, 0.64),
      vec2(0.68, 0.24),
      vec2(0.13, 0.39),
    ],
    depthOffset: -3.0,
    thickness: 0.26,
    layerOrder: 0,
  },
];

// Puzzle 7: Escher Stair — Closed ascending architectural stair loop.
const buildEscherStairFragments = (): readonly BlueprintFragment[] => [
  {
    id: 'stair-north-1',
    label: 'Upper Step I',
    tone: 'primary',
    vertices: [
      vec2(-0.54, 0.26),
      vec2(-0.26, 0.42),
      vec2(-0.10, 0.33),
      vec2(-0.38, 0.17),
    ],
    depthOffset: -2.8,
    thickness: 0.38,
    layerOrder: 2,
  },
  {
    id: 'stair-north-2',
    label: 'Upper Step II',
    tone: 'accent',
    vertices: [
      vec2(-0.26, 0.42),
      vec2(0.04, 0.58),
      vec2(0.20, 0.49),
      vec2(-0.10, 0.33),
    ],
    depthOffset: 2.6,
    thickness: 0.38,
    layerOrder: 3,
  },
  {
    id: 'stair-east-1',
    label: 'East Landing',
    tone: 'secondary',
    vertices: [
      vec2(0.04, 0.58),
      vec2(0.56, 0.28),
      vec2(0.40, 0.19),
      vec2(-0.12, 0.49),
    ],
    depthOffset: -2.0,
    thickness: 0.4,
    layerOrder: 4,
  },
  {
    id: 'stair-east-2',
    label: 'East Descent',
    tone: 'primary',
    vertices: [
      vec2(0.56, 0.28),
      vec2(0.56, -0.18),
      vec2(0.40, -0.27),
      vec2(0.40, 0.19),
    ],
    depthOffset: 2.9,
    thickness: 0.4,
    layerOrder: 1,
  },
  {
    id: 'stair-south-1',
    label: 'Lower Step I',
    tone: 'highlight',
    vertices: [
      vec2(0.56, -0.18),
      vec2(0.12, -0.44),
      vec2(-0.04, -0.35),
      vec2(0.40, -0.09),
    ],
    depthOffset: -2.4,
    thickness: 0.38,
    layerOrder: 5,
  },
  {
    id: 'stair-south-2',
    label: 'Lower Step II',
    tone: 'accent',
    vertices: [
      vec2(0.12, -0.44),
      vec2(-0.22, -0.62),
      vec2(-0.38, -0.53),
      vec2(-0.04, -0.35),
    ],
    depthOffset: 1.7,
    thickness: 0.38,
    layerOrder: 6,
  },
  {
    id: 'stair-west-1',
    label: 'West Riser',
    tone: 'secondary',
    vertices: [
      vec2(-0.22, -0.62),
      vec2(-0.54, -0.44),
      vec2(-0.54, 0.26),
      vec2(-0.38, 0.17),
      vec2(-0.38, -0.53),
    ],
    depthOffset: -1.1,
    thickness: 0.42,
    layerOrder: 0,
  },
  {
    id: 'stair-courtyard',
    label: 'Atrium Plinth',
    tone: 'primary',
    vertices: [
      vec2(-0.20, 0.08),
      vec2(0.0, 0.20),
      vec2(0.20, 0.08),
      vec2(0.0, -0.04),
    ],
    depthOffset: 2.2,
    thickness: 0.32,
    layerOrder: 7,
  },
];

/**
 * Handcrafted curated puzzle catalog. Every puzzle is validated by `validation.ts`.
 */
export const PUZZLE_CATALOG: readonly PuzzleDefinition[] = [
  {
    id: 'penrose-tribar',
    number: 1,
    title: 'The Penrose Tribar',
    category: 'Impossible Geometry',
    difficulty: 'Standard',
    description: 'Three beams locked in an impossible continuous triangle.',
    discussionPrompt:
      'Which corner of the Tribar clicked into place first for you?',
    accentHex: '#38BDF8',
    revealStyle: 'pulse-seam',
    solutionPose: { yawDeg: 36, pitchDeg: 18, radius: 10 },
    startPose: { yawDeg: -102, pitchDeg: -24, radius: 10 },
    projection: DEFAULT_PROJECTION,
    tolerance: DEFAULT_ALIGNMENT_TOLERANCE,
    fragments: buildPenroseTribarFragments(),
  },
  {
    id: 'impossible-cube',
    number: 2,
    title: 'The Impossible Cube',
    category: 'Impossible Geometry',
    difficulty: 'Standard',
    description: 'Seven architectural struts hiding a paradoxical wireframe.',
    discussionPrompt:
      'Did the outer hexagon or the interior struts give away the viewpoint?',
    accentHex: '#F59E0B',
    revealStyle: 'prism-sweep',
    solutionPose: { yawDeg: -52, pitchDeg: 26, radius: 10 },
    startPose: { yawDeg: 88, pitchDeg: -28, radius: 10 },
    projection: DEFAULT_PROJECTION,
    tolerance: DEFAULT_ALIGNMENT_TOLERANCE,
    fragments: buildImpossibleCubeFragments(),
  },
  {
    id: 'celestial-astrolabe',
    number: 3,
    title: 'Celestial Astrolabe',
    category: 'Celestial Instrument',
    difficulty: 'Challenging',
    description: 'Drifting orbital arcs concealing a calibrated star instrument.',
    discussionPrompt:
      'How long did it take before you realized the scattered arcs were concentric rings?',
    accentHex: '#2DD4BF',
    revealStyle: 'orbital-glow',
    solutionPose: { yawDeg: 124, pitchDeg: -16, radius: 10 },
    startPose: { yawDeg: -24, pitchDeg: 38, radius: 10 },
    projection: DEFAULT_PROJECTION,
    tolerance: DEFAULT_ALIGNMENT_TOLERANCE,
    fragments: buildAstrolabeFragments(),
  },
  {
    id: 'chronos-hourglass',
    number: 4,
    title: 'Chronos Hourglass',
    category: 'Architectural Motif',
    difficulty: 'Standard',
    description: 'Twin suspended chambers balanced around a single grain of light.',
    discussionPrompt:
      'What did you think the disconnected plinths were before the hourglass emerged?',
    accentHex: '#A78BFA',
    revealStyle: 'pulse-seam',
    solutionPose: { yawDeg: -118, pitchDeg: 14, radius: 10 },
    startPose: { yawDeg: 42, pitchDeg: -36, radius: 10 },
    projection: DEFAULT_PROJECTION,
    tolerance: DEFAULT_ALIGNMENT_TOLERANCE,
    fragments: buildHourglassFragments(),
  },
  {
    id: 'origami-crane',
    number: 5,
    title: 'Origami Crane',
    category: 'Origami Form',
    difficulty: 'Challenging',
    description: 'Seven angular folds suspended at opposing depths mid-flight.',
    discussionPrompt:
      'Which fragment looked completely random until the silhouette snapped?',
    accentHex: '#FB7185',
    revealStyle: 'prism-sweep',
    solutionPose: { yawDeg: 18, pitchDeg: -32, radius: 10 },
    startPose: { yawDeg: -136, pitchDeg: 26, radius: 10 },
    projection: DEFAULT_PROJECTION,
    tolerance: DEFAULT_ALIGNMENT_TOLERANCE,
    fragments: buildOrigamiCraneFragments(),
  },
  {
    id: 'beacon-spire',
    number: 6,
    title: 'Beacon Spire',
    category: 'Architectural Motif',
    difficulty: 'Challenging',
    description: 'A split coastal tower projecting a focused ray across the dark.',
    discussionPrompt:
      'Did you align the tower shaft first or follow the sweeping light beam?',
    accentHex: '#FBBF24',
    revealStyle: 'beacon-ray',
    solutionPose: { yawDeg: -76, pitchDeg: -22, radius: 10 },
    startPose: { yawDeg: 64, pitchDeg: 34, radius: 10 },
    projection: DEFAULT_PROJECTION,
    tolerance: DEFAULT_ALIGNMENT_TOLERANCE,
    fragments: buildBeaconSpireFragments(),
  },
  {
    id: 'escher-stair',
    number: 7,
    title: 'Escher Stair',
    category: 'Impossible Geometry',
    difficulty: 'Master',
    description: 'An endless ascending loop of eight isometric landings.',
    discussionPrompt:
      'What strategy helped you lock in the steep elevation on Escher Stair?',
    accentHex: '#60A5FA',
    revealStyle: 'orbital-glow',
    solutionPose: { yawDeg: 152, pitchDeg: 28, radius: 10 },
    startPose: { yawDeg: -44, pitchDeg: -34, radius: 10 },
    projection: DEFAULT_PROJECTION,
    tolerance: DEFAULT_ALIGNMENT_TOLERANCE,
    fragments: buildEscherStairFragments(),
  },
];
