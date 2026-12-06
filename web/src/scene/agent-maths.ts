/**
 * Every number the agent robots are built from, and no three.
 *
 * `docs/visual-spec/05-robots.md` is the authority for all of it. This module
 * exists for the same reason `gate-maths.ts` and `grid-maths.ts` do: a
 * `WebGLRenderer` cannot be built under Vitest, so the drawing code in
 * `agent-robots.ts` is **assembled from these exports** rather than typing the
 * numbers again, and `agent-robots.source.test.ts` reads that file as text to
 * say so. A value pinned in a test and written out again where it is drawn is
 * the failure this arrangement prevents.
 *
 * `voxelsToUnits` is imported from `grid-maths.ts` rather than redeclared, so
 * there is one voxel size in the scene.
 *
 * Distances are in **voxels** unless a name says `UNITS`. Two frames are in
 * play and the brief names both:
 *
 * - the **gate frame** — origin at the gate centre on the floor, +z toward the
 *   camera. Spawn and the three slots are in it.
 * - the **robot frame** — origin on the ground under the robot, +z the robot's
 *   front. The marker and the flame mount are in it.
 *
 * The palettes are not restated here. They are read from
 * `assets/agent-model.ts`, which validates the briefed data; this module maps a
 * look onto that data and `agent-maths.test.ts` pins every hex the brief's
 * table states against what comes back. That way the colours exist once.
 */

import { AGENT_ROBOT, QUEST_MARKER } from '../assets/index';
import type { RobotTheme, RobotVector } from '../assets/agent-model';

import { voxelsToUnits } from './grid-maths';

// ---------------------------------------------------------------------------
// Looks
// ---------------------------------------------------------------------------

/**
 * The three looks the brief draws. "Unverified" is the data's `stranger`
 * theme — the brief says so, and every agent wears it until its check
 * finishes, whatever it really is.
 */
export const LOOKS = Object.freeze(['unverified', 'verified', 'villain'] as const);

export type AgentLook = (typeof LOOKS)[number];

/** Which theme in the data each look wears. */
export const LOOK_THEME_IDS: Readonly<Record<AgentLook, string>> = Object.freeze({
  unverified: 'stranger',
  verified: 'verified',
  villain: 'villain',
});

function themeFor(look: AgentLook): RobotTheme {
  const theme = AGENT_ROBOT.themes[LOOK_THEME_IDS[look]];

  if (theme === undefined) {
    throw new Error(`[voxel-guard/web] no theme for the ${look} look`);
  }

  return theme;
}

/** The hex a palette role takes in a look. */
export function lookColour(look: AgentLook, role: string): string {
  const hex = themeFor(look).palette[role];

  if (hex === undefined) {
    throw new Error(`[voxel-guard/web] the ${look} look has no ${role}`);
  }

  return hex;
}

/** Which face overlay a look wears: neutral, smile or the X eyes. */
export function lookFace(look: AgentLook): string {
  return themeFor(look).face;
}

/**
 * How a look lights the 18 light voxels: the hex, and whether they glow.
 *
 * Unverified lights are the secondary grey and do **not** glow, which is what
 * keeps a waiting robot from hinting at anything.
 */
export function lookLights(look: AgentLook): {
  readonly colour: string;
  readonly glowing: boolean;
} {
  const theme = themeFor(look);
  const role = theme.lights.role;

  if (role === null) {
    throw new Error(`[voxel-guard/web] the ${look} look sets no light role`);
  }

  return Object.freeze({
    colour: lookColour(look, role),
    glowing: theme.lights.emissive,
  });
}

/** The flame's core and edge colours for a look. */
export function flameColours(look: AgentLook): {
  readonly core: string;
  readonly edge: string;
} {
  return Object.freeze({
    core: lookColour(look, 'glow'),
    edge: lookColour(look, 'glowEdge'),
  });
}

/** The X eyes always glow, whatever the lighting. */
export const FACE_LIGHT_ROLES: readonly string[] = Object.freeze(
  AGENT_ROBOT.faceLights['Orbit face x-eyes'] ?? [],
);

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

/** The body: tone mapped, flat shaded, recoloured per instance. */
export const BODY_ROUGHNESS = 0.75;
export const BODY_METALNESS = 0;
/** Pure white, so the per-instance colour is the colour. */
export const BODY_MATERIAL_COLOUR = 0xffffff;

// ---------------------------------------------------------------------------
// Slots and the walk
// ---------------------------------------------------------------------------

/** Three agents a round, one of each kind (decision 4). */
export const SLOT_COUNT = 3;

/** The portal centre on the floor, in the gate frame. Robots spawn here. */
export const SPAWN_VOXELS: RobotVector = Object.freeze([0, 0, 0] as const);

/**
 * The three slots, the first row in front of the portal, in the gate frame.
 * Which agent takes which is shuffled every round, so a slot never hints at a
 * role; the grid's other slots stay unused.
 */
export const SLOTS_VOXELS: readonly RobotVector[] = Object.freeze([
  Object.freeze([-40, 0, 96] as const),
  Object.freeze([0, 0, 96] as const),
  Object.freeze([40, 0, 96] as const),
]);

export const SPAWN_UNITS: RobotVector = Object.freeze([
  voxelsToUnits(SPAWN_VOXELS[0]),
  voxelsToUnits(SPAWN_VOXELS[1]),
  voxelsToUnits(SPAWN_VOXELS[2]),
] as const);

export const SLOTS_UNITS: readonly RobotVector[] = Object.freeze(
  SLOTS_VOXELS.map((slot) =>
    Object.freeze([
      voxelsToUnits(slot[0]),
      voxelsToUnits(slot[1]),
      voxelsToUnits(slot[2]),
    ] as const),
  ),
);

/** Ease-out cubic, the brief's `e(p) = 1 − (1 − p)³`, used everywhere. */
export function easeOutCubic(p: number): number {
  const clamped = Math.min(1, Math.max(0, p));

  return 1 - (1 - clamped) ** 3;
}

/** Robot 0 takes 900 ms, robot 1 1,350 and robot 2 1,800. All start together. */
export const WALK_IN_BASE_MS = 900;
export const WALK_IN_PER_SLOT_MS = 450;

export function walkInDurationMs(order: number): number {
  return WALK_IN_BASE_MS + WALK_IN_PER_SLOT_MS * order;
}

/** Leaving takes the same line back, over 800 ms. */
export const LEAVE_MS = 800;

/**
 * While the eased progress is this low the robot is inside or behind the
 * portal and nothing of it is drawn. There is no fade — it is hidden, then it
 * is not.
 */
export const HIDDEN_AT_PORTAL = 0.02;

export function hiddenAtPortal(easedProgress: number): boolean {
  return easedProgress <= HIDDEN_AT_PORTAL;
}

/**
 * Where a robot is along a straight line, eased. `from` and `to` are in the
 * same frame and the result is too.
 */
export function walkPosition(from: RobotVector, to: RobotVector, progress: number): RobotVector {
  const e = easeOutCubic(progress);

  return Object.freeze([
    from[0] + (to[0] - from[0]) * e,
    from[1] + (to[1] - from[1]) * e,
    from[2] + (to[2] - from[2]) * e,
  ] as const);
}

// ---------------------------------------------------------------------------
// The bob
// ---------------------------------------------------------------------------

/** `y = 0.12 × sin(2t + x_slot)` units, with `x_slot` in voxels. */
export const BOB_AMPLITUDE_UNITS = 0.12;
export const BOB_RATE = 2;

/**
 * The bob is always on, including while walking, and its phase comes from the
 * slot's x in voxels — which is what puts the three robots out of step without
 * anything random.
 */
export function bobUnits(seconds: number, slotXVoxels: number): number {
  return BOB_AMPLITUDE_UNITS * Math.sin(BOB_RATE * seconds + slotXVoxels);
}

/**
 * A slot's x in voxels, which is the bob's phase for the robot standing there.
 *
 * A convenience over {@link SLOTS_VOXELS} so the drawing code never has to
 * index the slots itself — and so a slot's x is never written out beside it.
 */
export function slotXVoxels(slot: number): number {
  return SLOTS_VOXELS[slot]?.[0] ?? SPAWN_VOXELS[0];
}

// ---------------------------------------------------------------------------
// The flame
// ---------------------------------------------------------------------------

/** One flame cell is 1.8 voxels. */
export const FLAME_CELL_VOXELS = 1.8;
/** A flame-frame y of 0 sits 9.9 voxels up the robot. */
export const FLAME_MOUNT_Y_VOXELS = 9.9;
export const FLAME_CUBE_COUNT = 57;
export const FLAME_LEVELS = 5;

/** A flame-frame point as a robot-frame voxel: `(1.8x, 9.9 + 1.8y, 1.8z)`. */
export function flameCellToRobotVoxels(cell: RobotVector): RobotVector {
  return Object.freeze([
    FLAME_CELL_VOXELS * cell[0],
    FLAME_MOUNT_Y_VOXELS + FLAME_CELL_VOXELS * cell[1],
    FLAME_CELL_VOXELS * cell[2],
  ] as const);
}

/** The same the other way, so the data's voxels can be read as flame cells. */
export function robotVoxelsToFlameCell(voxels: RobotVector): RobotVector {
  return Object.freeze([
    voxels[0] / FLAME_CELL_VOXELS,
    (voxels[1] - FLAME_MOUNT_Y_VOXELS) / FLAME_CELL_VOXELS,
    voxels[2] / FLAME_CELL_VOXELS,
  ] as const);
}

/**
 * The flame's seed is fixed per agent from its slot index, in [0, 10), so
 * screenshots and tests repeat exactly (decision 9). The brief fixes the range
 * and the source; spreading the three slots evenly across it is this module's
 * choice, and the only one, so it is stated here rather than at each use.
 */
export const FLAME_SEED_RANGE = 10;

export function flameSeed(slotIndex: number): number {
  return (slotIndex * FLAME_SEED_RANGE) / SLOT_COUNT;
}

/** `n = 0.5 + 0.5 × sin(5t + 1.9i + seed) × sin(5.1t + 0.7i + seed)`. */
export const FLAME_N_RATE_A = 5;
export const FLAME_N_INDEX_A = 1.9;
export const FLAME_N_RATE_B = 5.1;
export const FLAME_N_INDEX_B = 0.7;

export function flameN(seconds: number, index: number, seed: number): number {
  return (
    0.5 +
    0.5 *
      Math.sin(FLAME_N_RATE_A * seconds + FLAME_N_INDEX_A * index + seed) *
      Math.sin(FLAME_N_RATE_B * seconds + FLAME_N_INDEX_B * index + seed)
  );
}

/** `out = level / 4` — how far up the flame a level is, 0 at the nozzle. */
export function flameOut(level: number): number {
  return level / (FLAME_LEVELS - 1);
}

/** `heat = min(1, out + 0.35 × (1 − n))`. */
export const FLAME_HEAT_FROM_N = 0.35;

export function flameHeat(out: number, n: number): number {
  return Math.min(1, out + FLAME_HEAT_FROM_N * (1 - n));
}

/** Levels 0–2 keep their full cube; 3 and 4 shrink and wobble. */
export const FLAME_TAPER_FROM_LEVEL = 3;
export const FLAME_K_OUT = 0.35;
export const FLAME_K_BASE = 0.85;
export const FLAME_K_N = 0.24;
export const FLAME_W_OUT = 0.3;
export const FLAME_W_BASE = 0.9;
export const FLAME_W_N = 0.1;

/** The cube's height in cells: `k`. */
export function flameK(level: number, n: number): number {
  if (level < FLAME_TAPER_FROM_LEVEL) return 1;

  const out = flameOut(level);

  return (1 - FLAME_K_OUT * out) * (FLAME_K_BASE + FLAME_K_N * n);
}

/** The cube's width and depth in cells: `w`. */
export function flameW(level: number, n: number): number {
  if (level < FLAME_TAPER_FROM_LEVEL) return 1;

  const out = flameOut(level);

  return (1 - FLAME_W_OUT * out) * (FLAME_W_BASE + FLAME_W_N * n);
}

/**
 * The animated cube centre in the flame frame: `(x, y + 0.5 − k/2, z)`. The
 * shift keeps the cube's **top** at the nozzle side as it shrinks, so the
 * flame thins downward instead of floating away from the robot.
 */
export function flameCubeCentre(cell: RobotVector, k: number): RobotVector {
  return Object.freeze([cell[0], cell[1] + 0.5 - k / 2, cell[2]] as const);
}

// ---------------------------------------------------------------------------
// Colour mixing, for the flame
// ---------------------------------------------------------------------------

/** `#rrggbb` as three 0–1 channels. */
export function hexToRgb(hex: string): readonly [number, number, number] {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);

  if (match === null) {
    throw new Error(`[voxel-guard/web] ${hex} is not a #rrggbb colour`);
  }

  const value = Number.parseInt(match[1] ?? '', 16);

  return Object.freeze([
    ((value >> 16) & 0xff) / 0xff,
    ((value >> 8) & 0xff) / 0xff,
    (value & 0xff) / 0xff,
  ] as const);
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Straight-line interpolation between two colours, channel by channel. */
export function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): readonly [number, number, number] {
  return Object.freeze([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] as const);
}

/**
 * A flame cube's colour at a given heat: core at the nozzle, through the
 * halfway mix, to the edge colour at the tip. The brief's two-leg mix, so the
 * midpoint is reached exactly at `heat` 0.5 rather than approached.
 */
export function flameColourAt(look: AgentLook, heat: number): readonly [number, number, number] {
  const { core, edge } = flameColours(look);
  const coreRgb = hexToRgb(core);
  const edgeRgb = hexToRgb(edge);
  const midRgb = mixRgb(coreRgb, edgeRgb, 0.5);

  if (heat < 0.5) return mixRgb(coreRgb, midRgb, 2 * heat);

  return mixRgb(midRgb, edgeRgb, 2 * heat - 1);
}

// ---------------------------------------------------------------------------
// The quest marker
// ---------------------------------------------------------------------------

/** The states a marker is hidden in: paying, settled and dismissed. */
export const MARKER_HIDDEN_STATES: readonly string[] = QUEST_MARKER.hiddenWhen;

export const MARKER_CUBE_SIZE_UNITS = voxelsToUnits(QUEST_MARKER.cubes[0]?.size ?? 0);

/** The "!" rests 9.6 units above the robot's origin, centred on it. */
export const MARKER_BASE_VOXELS = 60;
export const MARKER_BASE_UNITS = voxelsToUnits(MARKER_BASE_VOXELS);

/**
 * Where an agent's card hangs: 22 voxels above the marker, so 82 above the
 * floor — 13.12 units.
 *
 * `docs/visual-spec/07-agent-card.md` gives both figures, and only the offset
 * is written here: the absolute height is derived from the marker's own, so a
 * change to where the "!" sits takes the card with it rather than leaving the
 * two to drift. The robot's bob is deliberately **not** part of it — the card
 * must not float up and down.
 */
export const CARD_ANCHOR_ABOVE_MARKER_VOXELS = 22;
export const CARD_ANCHOR_VOXELS = MARKER_BASE_VOXELS + CARD_ANCHOR_ABOVE_MARKER_VOXELS;
export const CARD_ANCHOR_UNITS = voxelsToUnits(CARD_ANCHOR_VOXELS);

/** `y = 9.6 + 0.25 × sin(2.2t)`, on top of the robot's own bob. */
export const MARKER_BOB_UNITS = 0.25;
export const MARKER_BOB_RATE = 2.2;
/** `0.9t` radians — about seven seconds a turn. */
export const MARKER_SPIN_RATE = 0.9;

export function markerHeightUnits(seconds: number): number {
  return MARKER_BASE_UNITS + MARKER_BOB_UNITS * Math.sin(MARKER_BOB_RATE * seconds);
}

export function markerSpinRadians(seconds: number): number {
  return MARKER_SPIN_RATE * seconds;
}

/** Each cube's height above the marker's base, in units. */
export const MARKER_CELL_HEIGHTS_UNITS: readonly number[] = Object.freeze(
  QUEST_MARKER.cubes
    .map((cube) => voxelsToUnits(cube.position[1] - MARKER_BASE_VOXELS))
    .sort((a, b) => a - b),
);

/** The stem's pitch in units: 0.6696, one empty cell between dot and stem. */
export const MARKER_PITCH_UNITS = voxelsToUnits(4.185);

export type MarkerColour = 'silver' | 'gold' | 'red';

export function markerColour(name: MarkerColour): string {
  const hex = QUEST_MARKER.colors[name];

  if (hex === undefined) {
    throw new Error(`[voxel-guard/web] no ${name} marker colour`);
  }

  return hex;
}

// ---------------------------------------------------------------------------
// The selection ring
// ---------------------------------------------------------------------------

export const RING_INNER_UNITS = voxelsToUnits(QUEST_MARKER.ring.innerRadius);
export const RING_OUTER_UNITS = voxelsToUnits(QUEST_MARKER.ring.outerRadius);
/** Just off the floor, so it never fights the grid for the same pixels. */
export const RING_HEIGHT_UNITS = voxelsToUnits(QUEST_MARKER.ring.y);
export const RING_SEGMENTS = QUEST_MARKER.ring.segments;
export const RING_COLOUR = QUEST_MARKER.ring.color;
export const RING_OPACITY = QUEST_MARKER.ring.opacity;

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

/**
 * A press and release moving less than this many CSS pixels is a click; more
 * is a drag that orbits the camera. The gate already uses the same threshold,
 * and measuring in CSS pixels rather than device pixels is what makes the hand
 * movement the same on a dense screen.
 */
export const CLICK_SLOP_CSS_PIXELS = 6;
