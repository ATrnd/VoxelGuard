/**
 * The torii gate's arithmetic, in TypeScript, so it can be pinned without a
 * browser.
 *
 * Every number is from `docs/visual-spec/03-torii-gate.md`, whose "shader as
 * maths" section is the normative one — the appendix shader there is reference
 * only.
 *
 * This module imports no three, for the same reason `camera-limits.ts` and
 * `grid-maths.ts` do not: a `WebGLRenderer` cannot be built under Vitest, so
 * anything reachable only through one is unprovable except by hand. And as with
 * the grid, the shader in `gate-portal.ts` is **assembled from these exports**
 * rather than written out with its own numbers, so a value a test proves here
 * is the value the screen draws.
 *
 * Two constants are **imported rather than declared again**: the voxel size
 * from `camera-limits.ts` and the pillar offset from `grid-maths.ts`. The
 * second is the load-bearing one — the grid's cell size is a third of that
 * offset, so taking it from the same place is what makes a grid line run
 * through each pillar's centre by construction instead of by coincidence.
 *
 * Distances are in **voxels** unless a name says `UNITS`.
 */

import type { ToriiBox } from '../assets/torii';

import { HOVER_EASE_RATE, HOVER_LIGHT_INTENSITY, VOXEL_SIZE } from './camera-limits';
import {
  CELL_VOXELS,
  PILLAR_OFFSET_VOXELS,
  clamp01,
  hexToChannels,
  noise,
  srgbToLinear,
  voxelsToUnits,
  type Channels,
} from './grid-maths';

/**
 * Which state the gate is in, as a plain value.
 *
 * Decision 7: this is what crosses the scene's handle from the page. No three
 * type goes with it. The round flow does not exist yet, so the page never sends
 * `'round-running'` — the amber portal is proven by test.
 *
 * **Anything that is not `'free'` is busy**, and busy is what the hover light
 * and the click both read: `hoverLightTarget` gives 0 and `gate-pointer` leaves
 * the cursor alone. `'service-window-open'` is therefore busy for the pointer
 * without being a round, which is what spec 03b decision 14 asks for — the
 * window's backdrop covers the canvas and swallows every later pointer event,
 * but a pointer already resting on the gate when the window opens would keep its
 * light without this, because no `pointermove` follows.
 *
 * Only a round turns the portal amber. See {@link portalColourHex}.
 */
export type GateState = 'free' | 'round-running' | 'service-window-open';

export const GATE_STATES: readonly GateState[] = Object.freeze([
  'free',
  'round-running',
  'service-window-open',
]);

export function isGateState(value: string): value is GateState {
  return GATE_STATES.includes(value as GateState);
}

/** A point, a size or a scale in scene units — no three type. */
export interface Vector3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

// ---------------------------------------------------------------------------
// The gate's boxes
// ---------------------------------------------------------------------------

/** Where the pillar centres stand, in voxels: ± 142, three grid cells out. */
export const PILLAR_CENTRES_VOXELS: readonly [number, number] = Object.freeze([
  -PILLAR_OFFSET_VOXELS,
  PILLAR_OFFSET_VOXELS,
]);

/** The same in scene units: ± 22.72. */
export const PILLAR_CENTRES_UNITS: readonly [number, number] = Object.freeze([
  voxelsToUnits(-PILLAR_OFFSET_VOXELS),
  voxelsToUnits(PILLAR_OFFSET_VOXELS),
]);

/** How many grid cells from the origin a pillar centre stands: exactly 3. */
export const PILLAR_CELLS_FROM_ORIGIN = PILLAR_OFFSET_VOXELS / CELL_VOXELS;

/**
 * One box, placed: where its centre goes, how big it is, and how far it tips.
 *
 * All three are in scene units and radians, ready for a matrix. `scale` is the
 * size itself because the mesh is built over a **unit** cube — scaling a unit
 * cube by the size in units is the whole conversion, and multiplying by the
 * voxel size anywhere else would do it twice.
 */
export interface BoxPlacement {
  readonly position: Vector3Like;
  readonly scale: Vector3Like;
  readonly rotationX: number;
}

/**
 * A point rotated about a pivot on the x axis, in the y–z plane.
 *
 * The brief is explicit about the direction and about how to catch a wrong
 * sign: the plaque is hinged at its top-back edge and tips **forward**, so its
 * bottom edge must end further toward +z than it began. With the data's
 * −0.105 rad this form does that, and the test says so without a screen.
 */
export function rotateAboutPivotX(
  y: number,
  z: number,
  pivotY: number,
  pivotZ: number,
  angleRad: number,
): { readonly y: number; readonly z: number } {
  const dy = y - pivotY;
  const dz = z - pivotZ;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  return {
    y: pivotY + dy * cos - dz * sin,
    z: pivotZ + dy * sin + dz * cos,
  };
}

/**
 * Where one of the data file's boxes goes.
 *
 * The tilt is applied **after placing**, which is what the data file says and
 * what the order below does: the centre is rotated about the pivot in voxels,
 * then converted, and the box keeps the same rotation about its own x axis so
 * its faces tip with it.
 */
export function placeBox(box: ToriiBox): BoxPlacement {
  const [x, y, z] = box.position;
  const [width, height, depth] = box.size;
  const tilt = box.tiltX;

  let centreY = y;
  let centreZ = z;
  let rotationX = 0;

  if (tilt !== undefined) {
    const [, pivotY, pivotZ] = tilt.pivot;
    const turned = rotateAboutPivotX(y, z, pivotY, pivotZ, tilt.angleRad);
    centreY = turned.y;
    centreZ = turned.z;
    rotationX = tilt.angleRad;
  }

  return {
    position: {
      x: voxelsToUnits(x),
      y: voxelsToUnits(centreY),
      z: voxelsToUnits(centreZ),
    },
    scale: {
      x: voxelsToUnits(width),
      y: voxelsToUnits(height),
      z: voxelsToUnits(depth),
    },
    rotationX,
  };
}

// ---------------------------------------------------------------------------
// The portal wall
// ---------------------------------------------------------------------------

/** The opening the portal fills: the gap between the pillars' inner faces. */
export const PORTAL_WIDTH_VOXELS = 224;
export const PORTAL_HEIGHT_VOXELS = 244;
export const PORTAL_CENTRE_VOXELS: Vector3Like = Object.freeze({ x: 0, y: 122, z: 0 });

/** 35.84 × 39.04 units, centred at (0, 19.52, 0). */
export const PORTAL_WIDTH_UNITS = voxelsToUnits(PORTAL_WIDTH_VOXELS);
export const PORTAL_HEIGHT_UNITS = voxelsToUnits(PORTAL_HEIGHT_VOXELS);
export const PORTAL_CENTRE_UNITS: Vector3Like = Object.freeze({
  x: voxelsToUnits(PORTAL_CENTRE_VOXELS.x),
  y: voxelsToUnits(PORTAL_CENTRE_VOXELS.y),
  z: voxelsToUnits(PORTAL_CENTRE_VOXELS.z),
});

/** Drawn last. The grid is −10, so the portal is always over it. */
export const PORTAL_RENDER_ORDER = 10;

/** The light amount is scaled into alpha by this much. */
export const PORTAL_OPACITY = 0.75;

export const PORTAL_FREE_COLOUR = 0x3ee07a;
export const PORTAL_ROUND_RUNNING_COLOUR = 0xf5b041;

/** Shader time is elapsed seconds × this. */
export const PORTAL_SPEED = 1.2;

/**
 * How often the clock behind the portal returns to zero, in seconds.
 *
 * Decision 8, and the one place the brief's two sentences have to be read
 * together: the time is "seconds × 1.2, wrapped every 3600 s", and the spec
 * says it "returns to zero every 3600 seconds … one jump an hour". Both are
 * true only if the **elapsed seconds** wrap and the speed is applied after —
 * wrapping the product at 3600 would return to zero every 3000 seconds, which
 * is not an hour. So the clock wraps hourly and the shader's time runs to
 * 4320 within the hour.
 */
export const PORTAL_TIME_WRAP_SECONDS = 3600;

/** The portal's shader time for a page that has been open this long. */
export function portalTime(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
    return 0;
  }

  return (elapsedSeconds % PORTAL_TIME_WRAP_SECONDS) * PORTAL_SPEED;
}

/**
 * The portal's colour for a state, linear, as the uniform holds it.
 *
 * Linear because the shader re-encodes to the output colour space at the end,
 * which is what makes the screen receive the hex exactly. Free is
 * (0.04817, 0.74540, 0.19462) and round running (0.91310, 0.43415, 0.05286) —
 * the brief's own triples, computed here from the hex rather than typed, so
 * there is one definition of sRGB → linear in this codebase and not three.
 *
 * An unknown state throws. Decision 4 switches between exactly two colours,
 * and a default would quietly show a round as free.
 *
 * **Amber belongs to the round, not to being busy.** Spec 03b decision 10 keeps
 * the portal green while the service window is open: the window is a question
 * being asked, and a round has not started until a service is chosen. So a
 * third state means a third case here rather than a wider amber — which is why
 * `openspec/specs/game-scene/spec.md`'s "Portal colour per state" had to be
 * re-worded rather than merely extended.
 */
export function portalColourLinear(state: GateState): Channels {
  const hex = portalColourHex(state);
  const srgb = hexToChannels(hex);

  return {
    r: srgbToLinear(srgb.r),
    g: srgbToLinear(srgb.g),
    b: srgbToLinear(srgb.b),
  };
}

export function portalColourHex(state: GateState): number {
  switch (state) {
    case 'free':
    case 'service-window-open': {
      return PORTAL_FREE_COLOUR;
    }
    case 'round-running': {
      return PORTAL_ROUND_RUNNING_COLOUR;
    }
    default: {
      throw new Error(
        `[voxel-guard/web] the gate has no colour for state ${JSON.stringify(state)}`,
      );
    }
  }
}

// The flowing light, term by term from the brief's "shader as maths". Each one
// is interpolated into the GLSL rather than typed there, so the shader and the
// mirror below cannot drift.

/** sway = 1.8 × sin(p.y/60 + 0.35·t) */
export const SWAY_AMPLITUDE = 1.8;
export const SWAY_WAVELENGTH = 60;
export const SWAY_SPEED = 0.35;

/** folds = 0.5 + 0.5 × sin(p.x/26 + 0.4·t + sway) */
export const FOLD_WAVELENGTH = 26;
export const FOLD_SPEED = 0.4;

/** folds2 = 0.5 + 0.5 × sin(p.x/11 − 0.6·t + 0.6·sway) */
export const FOLD2_WAVELENGTH = 11;
export const FOLD2_SPEED = 0.6;
export const FOLD2_SWAY_SHARE = 0.6;

/** streak = 0.6 + 0.4 × noise(p.x/6, p.y/90 − 0.3·t) */
export const STREAK_BASE = 0.6;
export const STREAK_AMPLITUDE = 0.4;
export const STREAK_CELL_WIDTH = 6;
export const STREAK_CELL_HEIGHT = 90;
export const STREAK_SPEED = 0.3;

/** vmask = 0.45 + 0.55 × p.y/244 */
export const RAMP_FLOOR = 0.45;
export const RAMP_SPAN = 0.55;

/** I = 0.05 + (0.5·folds⁴ + 0.22·folds2⁶) × streak × vmask */
export const INTERIOR_FLOOR = 0.05;
export const FOLD_WEIGHT = 0.5;
export const FOLD_POWER = 4;
export const FOLD2_WEIGHT = 0.22;
export const FOLD2_POWER = 6;

/** edgeGlow = 0.9·exp(−d/7) + 0.25·exp(−d/28) */
export const RIM_NEAR_STRENGTH = 0.9;
export const RIM_NEAR_FALLOFF = 7;
export const RIM_FAR_STRENGTH = 0.25;
export const RIM_FAR_FALLOFF = 28;

/**
 * The rim's distance term: the nearest of the two pillars and the beam.
 *
 * The floor edge is deliberately absent — the brief says the rim runs along
 * both pillars and the beam, and not along the bottom, which is what lets the
 * wall fade into the grid instead of ending on a line.
 */
export function portalRimDistance(pX: number, pY: number): number {
  return Math.min(pX, PORTAL_WIDTH_VOXELS - pX, PORTAL_HEIGHT_VOXELS - pY);
}

export function portalRimGlow(pX: number, pY: number): number {
  const d = portalRimDistance(pX, pY);

  return (
    RIM_NEAR_STRENGTH * Math.exp(-d / RIM_NEAR_FALLOFF) +
    RIM_FAR_STRENGTH * Math.exp(-d / RIM_FAR_FALLOFF)
  );
}

/**
 * The whole fragment as one number: how much light the portal shows at a point
 * on the wall, in voxels from its bottom-left corner seen from +z.
 *
 * The mirror of the GLSL, not a second definition of it: the shader is built
 * from the same exports. It exists so the brief's own claims about the result —
 * about 0.0375 alpha in the darkest interior, about 0.58 in a bright fold, 1 at
 * the rim — are checkable without a GPU.
 */
export function portalLight(pX: number, pY: number, time: number): number {
  const sway = SWAY_AMPLITUDE * Math.sin(pY / SWAY_WAVELENGTH + SWAY_SPEED * time);
  const folds = 0.5 + 0.5 * Math.sin(pX / FOLD_WAVELENGTH + FOLD_SPEED * time + sway);
  const folds2 =
    0.5 + 0.5 * Math.sin(pX / FOLD2_WAVELENGTH - FOLD2_SPEED * time + FOLD2_SWAY_SHARE * sway);
  const streak =
    STREAK_BASE +
    STREAK_AMPLITUDE * noise(pX / STREAK_CELL_WIDTH, pY / STREAK_CELL_HEIGHT - STREAK_SPEED * time);
  const ramp = RAMP_FLOOR + RAMP_SPAN * (pY / PORTAL_HEIGHT_VOXELS);

  const interior =
    INTERIOR_FLOOR +
    (FOLD_WEIGHT * folds ** FOLD_POWER + FOLD2_WEIGHT * folds2 ** FOLD2_POWER) * streak * ramp;

  return interior + portalRimGlow(pX, pY);
}

/** What the portal writes to alpha: the light amount scaled and clamped. */
export function portalAlpha(pX: number, pY: number, time: number): number {
  return clamp01(PORTAL_OPACITY * portalLight(pX, pY, time));
}

// ---------------------------------------------------------------------------
// Hover and click
// ---------------------------------------------------------------------------

/**
 * The hit area: the whole gate, not only the opening.
 *
 * Decision 3 wants a bigger target for newcomers, and a box test rather than an
 * invisible mesh — so nothing is added to the scene that could be drawn, picked
 * by something else or disposed wrongly. 504 × 420 voxels is the beam's span by
 * the height to its tips; the depth is the brief's 14 units rather than the
 * gate's own, which reaches further back.
 */
export const COLLIDER_WIDTH_VOXELS = 504;
export const COLLIDER_HEIGHT_VOXELS = 420;
export const COLLIDER_WIDTH_UNITS = voxelsToUnits(COLLIDER_WIDTH_VOXELS);
export const COLLIDER_HEIGHT_UNITS = voxelsToUnits(COLLIDER_HEIGHT_VOXELS);
export const COLLIDER_DEPTH_UNITS = 14;

/** Centred at half its height, so it stands on the floor: (0, 33.6, 0). */
export const COLLIDER_CENTRE_UNITS: Vector3Like = Object.freeze({
  x: 0,
  y: COLLIDER_HEIGHT_UNITS / 2,
  z: 0,
});

export const COLLIDER_SIZE_UNITS: Vector3Like = Object.freeze({
  x: COLLIDER_WIDTH_UNITS,
  y: COLLIDER_HEIGHT_UNITS,
  z: COLLIDER_DEPTH_UNITS,
});

/**
 * How bright the hover light is asked to be.
 *
 * Decision 5: the pointer on a **free** gate is the only thing that asks for
 * it. A busy gate gives 0 however the pointer is resting, which is what turns
 * the light off when a round starts without the pointer moving — and, since
 * spec 03b decision 14, when the service window opens over it. The test needs no
 * new branch for that: the condition is `state === 'free'` and never a list of
 * the states that are not.
 */
export function hoverLightTarget(hovered: boolean, state: GateState): number {
  return hovered && state === 'free' ? HOVER_LIGHT_INTENSITY : 0;
}

/**
 * The ease factor for one frame: `min(1, dt × 8)`, the brief's own.
 *
 * Taken from `camera-limits.ts`'s rate rather than re-typed — the step itself
 * is `easeHoverIntensity` there, built in `game-scene` against the day a caller
 * arrived. This is that day.
 */
export function hoverEaseFactor(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) {
    return 0;
  }

  return Math.min(1, dt * HOVER_EASE_RATE);
}

/**
 * How far the pointer may travel between press and release and still be a
 * click, in **CSS pixels**.
 *
 * CSS pixels rather than device pixels on purpose: a dense screen would
 * otherwise make clicks fussier for no reason the player could see.
 */
export const CLICK_THRESHOLD_CSS_PIXELS = 6;

/** Whether a release that far from the press is a click, or was a drag. */
export function isClickRelease(dxCssPixels: number, dyCssPixels: number): boolean {
  return Math.hypot(dxCssPixels, dyCssPixels) <= CLICK_THRESHOLD_CSS_PIXELS;
}

/** A pointer position in normalised device coordinates — no three type. */
export interface NdcPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * A pointer position inside an element, in normalised device coordinates.
 *
 * x runs −1 (left) to +1 (right) and y runs +1 (**top**) to −1 (bottom), which
 * is the flip that makes this worth testing: the DOM measures down from the
 * top and the camera does not.
 */
export function pointerToNdc(
  offsetX: number,
  offsetY: number,
  width: number,
  height: number,
): NdcPoint {
  if (!(width > 0) || !(height > 0)) {
    return { x: 0, y: 0 };
  }

  return {
    x: (offsetX / width) * 2 - 1,
    y: -((offsetY / height) * 2 - 1),
  };
}

/** Re-exported so the gate's modules take the voxel size from one place. */
export { VOXEL_SIZE, voxelsToUnits };
