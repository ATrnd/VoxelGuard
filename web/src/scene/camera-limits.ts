/**
 * The camera's limits, as arithmetic.
 *
 * Every number here is from `docs/visual-spec/01-scene-camera-lighting.md`.
 *
 * This module imports no three on purpose. A WebGL context cannot be created
 * under Vitest, so anything reachable only through a renderer is unprovable
 * except by hand — and the limits are the part of the scene most worth proving,
 * because the brief asks for hard stops and one of them cannot be expressed as
 * a constant at all. Keeping the arithmetic here leaves the browser only what a
 * browser can judge.
 */

import { clamp } from '../shared/index';

/** Scene units per voxel, and the gate's height — the brief's units. */
export const VOXEL_SIZE = 0.16;
export const GATE_HEIGHT = 67.2;

/**
 * The start pose: the camera's position, and the point it looks at.
 *
 * Square on to the gate and looking slightly up at it — distance ≈ 115.41,
 * polar ≈ 97.22°, azimuth 0. Decided by hand on 2026-12-05 once the gate was
 * standing: front-on, the gate reads as a gate and the opening reads as a way
 * through, which is what a player has to understand before anything else on
 * the page means anything. The brief's original three-quarter pose
 * — `(34, 22, 86)` → `(0, 13, 14)` — is the better photograph of the model and
 * the worse first frame. `docs/handoff/decisions.md` has the reasoning.
 */
export const START_CAMERA_POSITION = { x: 0, y: 17.5, z: 123 } as const;
export const START_TARGET = { x: 0, y: 32, z: 8.5 } as const;

/** Vertical field of view, in degrees. */
export const FIELD_OF_VIEW = 40;

export const NEAR_PLANE = 0.1;
export const BASE_FAR_PLANE = 1000;
/** How far beyond the camera's distance the far plane is pushed, when it is. */
export const FAR_PLANE_FACTOR = 1.5;

export const MIN_DISTANCE = 20;
export const MAX_DISTANCE = 400;

/** Polar angle 0° looks straight down; the brief stops at 115°, looking up. */
export const MIN_POLAR_ANGLE = 0;
export const MAX_POLAR_ANGLE = degreesToRadians(115);

/** The camera never goes below this height, whatever the angle would allow. */
export const CAMERA_FLOOR_Y = 1;

/** The focus point stays inside this many units of the gate centre. */
export const PAN_RADIUS = 60;
export const MIN_TARGET_Y = 0;
export const MAX_TARGET_Y = GATE_HEIGHT;

export const MIN_PIXEL_RATIO = 1;
export const MAX_PIXEL_RATIO = 1.5;

/** How hard the glide after an input is damped: the brief's 0.05. */
export const DAMPING_FACTOR = 0.05;

/** The gate hover light: dark at rest, this bright when asked, in candela. */
export const HOVER_LIGHT_INTENSITY = 2500;
/**
 * The ease rate. `dt × 8` means the light covers most of the gap in about an
 * eighth of a second — the brief's ≈ 125 ms each way.
 */
export const HOVER_EASE_RATE = 8;

export function degreesToRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function radiansToDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

/**
 * The greatest polar angle that keeps the camera above the floor.
 *
 * A plain maximum is not enough, which is the one place the brief is explicit
 * that a constant will not do: the camera sits at `targetY + distance × cos φ`,
 * so how far it may swing down before it reaches the floor depends on both how
 * high it is looking and how far away it is. Recomputed every frame.
 *
 * Reads as: solve `targetY + distance × cos φ = floorY` for φ, then hold the
 * answer inside the brief's own 0°–115°.
 */
export function allowedMaxPolarAngle(
  targetY: number,
  distance: number,
  floorY: number = CAMERA_FLOOR_Y,
): number {
  if (!(distance > 0)) {
    // Degenerate: the camera is at the focus point, so the angle changes
    // nothing. Allow everything if that point is above the floor, nothing if
    // it is not.
    return targetY >= floorY ? MAX_POLAR_ANGLE : MIN_POLAR_ANGLE;
  }

  const ratio = clamp((floorY - targetY) / distance, -1, 1);
  return clamp(Math.acos(ratio), MIN_POLAR_ANGLE, MAX_POLAR_ANGLE);
}

/**
 * The focus point held inside the pan circle, keeping its direction.
 *
 * Clamping x and z separately would square the circle and let a diagonal pan
 * reach 84 units out, so the whole vector is scaled instead.
 */
export function clampPanTarget(
  x: number,
  z: number,
  radius: number = PAN_RADIUS,
): { x: number; z: number } {
  const reach = Math.hypot(x, z);
  if (!(reach > radius)) {
    return { x, z };
  }

  const scale = radius / reach;
  return { x: x * scale, z: z * scale };
}

/** The focus point's height, held between the floor and the gate's top. */
export function clampTargetHeight(y: number): number {
  return clamp(y, MIN_TARGET_Y, MAX_TARGET_Y);
}

/**
 * The far plane. It only grows: pulling it in at close range would clip the
 * scene, so 1000 is the floor and distance only ever pushes it out.
 */
export function farPlaneFor(distance: number): number {
  return Math.max(BASE_FAR_PLANE, distance * FAR_PLANE_FACTOR);
}

/**
 * The device pixel ratio, clamped to 1–1.5.
 *
 * A dense screen renders four times the pixels for a difference few would see,
 * and a continuous frame loop pays for it every frame. Anything unreadable
 * falls back to 1 rather than to a guess.
 */
export function pixelRatioFor(devicePixelRatio: number): number {
  if (!Number.isFinite(devicePixelRatio)) {
    return MIN_PIXEL_RATIO;
  }

  return clamp(devicePixelRatio, MIN_PIXEL_RATIO, MAX_PIXEL_RATIO);
}

/**
 * One step of the hover light's ease, from the brief verbatim:
 * `intensity += (target − intensity) × min(1, dt × 8)`.
 *
 * The `min(1, …)` is what keeps a long frame — a tab coming back to life, a
 * breakpoint — from overshooting: the step can reach the target but never pass
 * it.
 */
export function easeHoverIntensity(current: number, target: number, dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) {
    return current;
  }

  return current + (target - current) * Math.min(1, dt * HOVER_EASE_RATE);
}

/** The distance from a camera position to the point it is looking at. */
export function distanceBetween(
  camera: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
): number {
  return Math.hypot(camera.x - target.x, camera.y - target.y, camera.z - target.z);
}

/** The polar angle of a camera position about the point it is looking at. */
export function polarAngleBetween(
  camera: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
): number {
  const distance = distanceBetween(camera, target);
  if (!(distance > 0)) {
    return 0;
  }

  return Math.acos(clamp((camera.y - target.y) / distance, -1, 1));
}
