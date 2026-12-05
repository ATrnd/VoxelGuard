/**
 * The grid floor's arithmetic, in TypeScript, so it can be pinned without a
 * browser.
 *
 * Every number is from `docs/visual-spec/02-grid.md`, whose "shader as maths"
 * section is the normative one — the appendix shader is reference only.
 *
 * This module imports no three, for the same reason `camera-limits.ts` does
 * not: a `WebGLRenderer` cannot be built under Vitest, so anything reachable
 * only through one is unprovable except by hand. The brief asks for this
 * independently (decision 7), and goes one step further than a copy would: the
 * shader in `grid-floor.ts` is **assembled from these exports**, so a value
 * proven here is the value the screen uses. Two copies of a constant is the
 * drift the decision exists to prevent.
 *
 * Distances are in **voxels** unless a name says `UNITS`. One voxel is
 * `VOXEL_SIZE` scene units; the origin is the centre of the gate, on the floor.
 */

import { clamp } from '../shared/index';

import { VOXEL_SIZE } from './camera-limits';

/** Where the gate's pillar centres will stand, either side of the origin. */
export const PILLAR_OFFSET_VOXELS = 142;

/**
 * The cell size: a third of the pillar offset, which is the whole reason for
 * the number. Derived rather than typed, so lines run through both pillar
 * centres by construction and not by coincidence.
 */
export const CELL_VOXELS = PILLAR_OFFSET_VOXELS / 3;

/** Line width, in world units rather than screen pixels: lines grow as the camera nears. */
export const LINE_WIDTH_VOXELS = 1.55;

/** The anti-aliasing band, in screen pixels, from screen-space derivatives. */
export const AA_PIXELS = 1.5;

/** The halo is this many times the line width, at this strength. */
export const HALO_WIDTH_MULTIPLE = 5;
export const HALO_STRENGTH = 0.35;

/** The whole grid's brightness. Dim, so the gate and the agents stand out. */
export const BRIGHTNESS = 0.25;

export const LINE_COLOUR = 0x3ee07a;

/** The glow pool: a round Gaussian at the gate centre, this wide. */
export const POOL_VOXELS = 420;
/** What the pool falls off to, far from the centre — never to nothing. */
export const POOL_FLOOR = 0.3;

/** The wavy edge: this radius, fading over this band, wobbled by this much. */
export const EDGE_RADIUS_VOXELS = 880;
export const EDGE_SOFTNESS_VOXELS = 501;
export const EDGE_WOBBLE = 0.45;

/** The noise is sampled on a circle of this radius about this point. */
export const NOISE_CIRCLE_RADIUS = 1.7;
export const NOISE_OFFSET_X = 3.1;
export const NOISE_OFFSET_Y = 7.7;

/** The sine hash, kept as the brief has it (decision 5). */
export const HASH_DOT_X = 127.1;
export const HASH_DOT_Y = 311.7;
export const HASH_SCALE = 43758.5453;

/** The plane is this much wider than the fade's diameter, so the fade never meets an edge. */
export const PLANE_OVERSHOOT = 1.35;

/** Lifted off the floor against z-fighting, and drawn before everything else. */
export const PLANE_LIFT_UNITS = 0.01;
export const GRID_RENDER_ORDER = -10;

export function voxelsToUnits(voxels: number): number {
  return voxels * VOXEL_SIZE;
}

/** 7.573 units. */
export const CELL_UNITS = voxelsToUnits(CELL_VOXELS);
/** ± 22.72 units: where the pillar centres will stand. */
export const PILLAR_OFFSET_UNITS = voxelsToUnits(PILLAR_OFFSET_VOXELS);
/** 380.16 units: 2 × radius × 1.35, tied to the fade radius rather than typed. */
export const PLANE_SIDE_UNITS = voxelsToUnits(2 * EDGE_RADIUS_VOXELS * PLANE_OVERSHOOT);

/** The line width as a fraction of a cell — the shader's `w`. 0.032746. */
export const LINE_WIDTH_CELLS = LINE_WIDTH_VOXELS / CELL_VOXELS;
/** The halo's width as a fraction of a cell. */
export const HALO_WIDTH_CELLS = LINE_WIDTH_CELLS * HALO_WIDTH_MULTIPLE;

/** How much of a cell one pixel covers, per axis. The shader reads it from derivatives. */
export interface CellsPerPixel {
  readonly x: number;
  readonly y: number;
}

export function fract(value: number): number {
  return value - Math.floor(value);
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** GLSL's smoothstep. Always called with `e0 < e1`; see {@link reverseSmoothstep}. */
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * A falling smoothstep, written as `1 − smoothstep(lo, hi, x)`.
 *
 * Decision 6: GLSL leaves `smoothstep(a, b, x)` undefined when `a > b`, so the
 * reversed form is written this way round rather than by swapping the edges.
 */
export function reverseSmoothstep(lo: number, hi: number, x: number): number {
  return 1 - smoothstep(lo, hi, x);
}

/** Distance from the nearest line in a cell: 0 on a line, 1 half a cell away. */
export function distanceWithinCell(uv: number): number {
  return 1 - Math.abs(fract(uv) * 2 - 1);
}

/** One axis of the line term. */
function lineAxis(uv: number, widthCells: number, cellsPerPixel: number): number {
  const drawW = clamp(widthCells, cellsPerPixel, 0.5);
  const aa = AA_PIXELS * cellsPerPixel;
  const g = distanceWithinCell(uv);

  let l = reverseSmoothstep(drawW - aa, drawW + aa, g);
  // A line thinner than a pixel is drawn a pixel wide and faded by how much of
  // that pixel it really covers — which is what keeps it visible without
  // making it look thick.
  l *= clamp01(widthCells / drawW);
  // Past one cell per pixel there is no line left to draw, so the cell blends
  // to its own average brightness. This is what stops the moiré.
  return mix(l, widthCells, clamp01(2 * cellsPerPixel - 1));
}

/** One axis of the halo term. */
function haloAxis(uv: number, haloWidthCells: number, cellsPerPixel: number): number {
  const dw = Math.max(haloWidthCells, 2 * cellsPerPixel);
  const g = distanceWithinCell(uv);

  const f = clamp01(1 - g / dw);
  const h = f * f * (haloWidthCells / dw);
  return mix(h, haloWidthCells / 3, clamp01(2 * cellsPerPixel - 1));
}

/** Two families of lines combined so a crossing does not read as twice as bright. */
function combine(x: number, y: number): number {
  return x + y - x * y;
}

/** The line term at a point, in cell coordinates. */
export function gridLines(
  uvX: number,
  uvY: number,
  widthCells: number,
  cellsPerPixel: CellsPerPixel,
): number {
  return combine(
    lineAxis(uvX, widthCells, cellsPerPixel.x),
    lineAxis(uvY, widthCells, cellsPerPixel.y),
  );
}

/** The halo term at a point, in cell coordinates. */
export function gridHalo(
  uvX: number,
  uvY: number,
  haloWidthCells: number,
  cellsPerPixel: CellsPerPixel,
): number {
  return combine(
    haloAxis(uvX, haloWidthCells, cellsPerPixel.x),
    haloAxis(uvY, haloWidthCells, cellsPerPixel.y),
  );
}

/** The glow pool: 1.0 at the gate centre, falling to 0.3 far out and no further. */
export function glowPool(distanceVoxels: number): number {
  return mix(POOL_FLOOR, 1, Math.exp(-((distanceVoxels / POOL_VOXELS) ** 2)));
}

/** The sine hash. Its exact output may differ slightly between GPUs (decision 5). */
export function hash(x: number, y: number): number {
  return fract(Math.sin(HASH_DOT_X * x + HASH_DOT_Y * y) * HASH_SCALE);
}

/** One octave of 2D value noise. */
export function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  return mix(
    mix(hash(ix, iy), hash(ix + 1, iy), ux),
    mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux),
    uy,
  );
}

/**
 * The wavy radius in a given direction.
 *
 * The noise is sampled on a circle in noise space, so the same direction
 * always gives the same radius and the rim closes on itself with no seam.
 */
export function edgeRadius(dirX: number, dirZ: number): number {
  const n = noise(
    dirX * NOISE_CIRCLE_RADIUS + NOISE_OFFSET_X,
    dirZ * NOISE_CIRCLE_RADIUS + NOISE_OFFSET_Y,
  );

  return EDGE_RADIUS_VOXELS * (1 + EDGE_WOBBLE * (n - 0.5));
}

/** The smallest and largest the wavy radius can be: 682 and 1078 voxels. */
export const MIN_EDGE_RADIUS_VOXELS = EDGE_RADIUS_VOXELS * (1 - EDGE_WOBBLE / 2);
export const MAX_EDGE_RADIUS_VOXELS = EDGE_RADIUS_VOXELS * (1 + EDGE_WOBBLE / 2);

/** How much is drawn at a distance, given that direction's radius. 0 means nothing at all. */
export function edgeFade(distanceVoxels: number, radiusVoxels: number): number {
  const f = clamp01((radiusVoxels - distanceVoxels) / EDGE_SOFTNESS_VOXELS);
  return f * f * (3 - 2 * f);
}

/** Whether the shader discards this point. */
export function isPastTheEdge(distanceVoxels: number, radiusVoxels: number): boolean {
  return edgeFade(distanceVoxels, radiusVoxels) <= 0;
}

/**
 * The whole fragment, as one number: how much line colour is added here.
 *
 * `(lines + 0.35 × halo) × 0.25 × glow × fade`, the brief's step 7.
 */
export function gridIntensity(
  pVoxelX: number,
  pVoxelZ: number,
  cellsPerPixel: CellsPerPixel,
): number {
  const d = Math.hypot(pVoxelX, pVoxelZ);
  const dirX = d > 0 ? pVoxelX / d : 1;
  const dirZ = d > 0 ? pVoxelZ / d : 0;

  const fade = edgeFade(d, edgeRadius(dirX, dirZ));
  if (fade <= 0) {
    return 0;
  }

  const uvX = pVoxelX / CELL_VOXELS;
  const uvZ = pVoxelZ / CELL_VOXELS;
  const lines = gridLines(uvX, uvZ, LINE_WIDTH_CELLS, cellsPerPixel);
  const halo = gridHalo(uvX, uvZ, HALO_WIDTH_CELLS, cellsPerPixel);

  return (lines + HALO_STRENGTH * halo) * BRIGHTNESS * glowPool(d) * fade;
}

/** The brightest the grid ever gets: a line centre at the gate. 0.3375. */
export const PEAK_INTENSITY = BRIGHTNESS * (1 + HALO_STRENGTH);

/** A colour channel in 0…1. */
export interface Channels {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export function hexToChannels(hex: number): Channels {
  return {
    r: ((hex >> 16) & 0xff) / 255,
    g: ((hex >> 8) & 0xff) / 255,
    b: (hex & 0xff) / 255,
  };
}

function channelsToHex(channels: Channels): number {
  const byte = (value: number): number => Math.round(clamp01(value) * 255);
  return (byte(channels.r) << 16) | (byte(channels.g) << 8) | byte(channels.b);
}

/** sRGB → linear, the transfer function three applies when it reads a hex colour. */
export function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

/**
 * The line colour as three will hold it in the uniform: linear, ≈ (0.048,
 * 0.745, 0.195). `linearToOutputTexel` turns it back into the sRGB hex on the
 * way out, which is what makes the screen value exact.
 */
export function lineColourLinear(): Channels {
  const srgb = hexToChannels(LINE_COLOUR);
  return {
    r: srgbToLinear(srgb.r),
    g: srgbToLinear(srgb.g),
    b: srgbToLinear(srgb.b),
  };
}

/**
 * What a pixel reads on screen: the line colour scaled by its intensity, added
 * to whatever was behind it. Additive, in screen space — adding in linear
 * space would come out brighter and would be wrong.
 */
export function screenColourOver(backgroundHex: number, intensity: number): number {
  const background = hexToChannels(backgroundHex);
  const line = hexToChannels(LINE_COLOUR);

  return channelsToHex({
    r: background.r + line.r * intensity,
    g: background.g + line.g * intensity,
    b: background.b + line.b * intensity,
  });
}
