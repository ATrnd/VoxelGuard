/**
 * The camera's limits, probed in the failing direction.
 *
 * Every expected number is derived from
 * `docs/visual-spec/01-scene-camera-lighting.md` rather than from running the
 * code and writing down what came out.
 */

import { describe, expect, it } from 'vitest';

import {
  CAMERA_FLOOR_Y,
  GATE_HEIGHT,
  MAX_DISTANCE,
  MAX_PIXEL_RATIO,
  MAX_POLAR_ANGLE,
  MIN_DISTANCE,
  MIN_PIXEL_RATIO,
  MIN_POLAR_ANGLE,
  PAN_RADIUS,
  START_CAMERA_POSITION,
  START_TARGET,
  allowedMaxPolarAngle,
  clampPanTarget,
  clampTargetHeight,
  degreesToRadians,
  distanceBetween,
  easeHoverIntensity,
  farPlaneFor,
  pixelRatioFor,
  polarAngleBetween,
  radiansToDegrees,
} from './camera-limits';

/** Where the camera ends up at a given angle, by the brief's own geometry. */
function cameraHeightAt(targetY: number, distance: number, polarAngle: number): number {
  return targetY + distance * Math.cos(polarAngle);
}

describe('the start pose', () => {
  it('is the distance and polar angle the brief states', () => {
    // The brief gives position, target, distance ≈ 115.4 and polar ≈ 97.2°. The
    // first two imply the second two, so this is a check that the four numbers
    // in the brief agree with each other, not just that we copied them.
    expect(distanceBetween(START_CAMERA_POSITION, START_TARGET)).toBeCloseTo(115.4, 1);
    expect(radiansToDegrees(polarAngleBetween(START_CAMERA_POSITION, START_TARGET))).toBeCloseTo(
      97.2,
      1,
    );
  });

  it('is square on to the gate and looking slightly up', () => {
    // Square on: the camera is on the gate's centre line, so the azimuth is 0
    // and the gate is seen from the front rather than at an angle. Looking up:
    // the polar angle is over 90°, because the camera sits below the point it
    // looks at — the beam is 67 units above the floor.
    expect(START_CAMERA_POSITION.x).toBe(START_TARGET.x);
    expect(START_CAMERA_POSITION.x).toBe(0);
    expect(START_CAMERA_POSITION.z).toBeGreaterThan(START_TARGET.z);
    expect(START_CAMERA_POSITION.y).toBeLessThan(START_TARGET.y);
    expect(polarAngleBetween(START_CAMERA_POSITION, START_TARGET)).toBeGreaterThan(
      degreesToRadians(90),
    );
  });

  it('sits inside every limit, so no frame snaps it back', () => {
    const distance = distanceBetween(START_CAMERA_POSITION, START_TARGET);
    const polar = polarAngleBetween(START_CAMERA_POSITION, START_TARGET);

    // A start pose outside a limit would be pulled in on the first frame, and
    // the pose the brief records would silently not be the one a player sees.
    // Each of the five is probed against the constant that binds it.
    expect(distance).toBeGreaterThanOrEqual(MIN_DISTANCE);
    expect(distance).toBeLessThanOrEqual(MAX_DISTANCE);
    expect(polar).toBeLessThan(MAX_POLAR_ANGLE);
    expect(polar).toBeLessThan(allowedMaxPolarAngle(START_TARGET.y, distance));
    expect(START_CAMERA_POSITION.y).toBeGreaterThan(CAMERA_FLOOR_Y);
    expect(clampPanTarget(START_TARGET.x, START_TARGET.z)).toEqual({
      x: START_TARGET.x,
      z: START_TARGET.z,
    });
    expect(clampTargetHeight(START_TARGET.y)).toBe(START_TARGET.y);
  });
});

describe('the height floor', () => {
  it('stops the camera exactly on the floor when the floor is what binds', () => {
    const targetY = 32;
    const distance = 115.4;

    const angle = allowedMaxPolarAngle(targetY, distance);

    expect(cameraHeightAt(targetY, distance, angle)).toBeCloseTo(CAMERA_FLOOR_Y, 9);
  });

  it('outranks the 115° limit, and is tighter than it at the start pose', () => {
    const angle = allowedMaxPolarAngle(
      START_TARGET.y,
      distanceBetween(START_CAMERA_POSITION, START_TARGET),
    );

    // ≈ 105.6°: acos((1 − 32) / 115.41). The brief's 115° would put the camera
    // below the floor from here, so the floor has to win.
    expect(radiansToDegrees(angle)).toBeCloseTo(105.6, 1);
    expect(angle).toBeLessThan(MAX_POLAR_ANGLE);
  });

  it('never allows more than 115°, even when the floor is out of reach', () => {
    // Looking high up from close in, the camera cannot reach the floor at any
    // angle — so the brief's own cap is the only thing left to stop it.
    expect(allowedMaxPolarAngle(30, MIN_DISTANCE)).toBe(MAX_POLAR_ANGLE);
    expect(allowedMaxPolarAngle(GATE_HEIGHT, MIN_DISTANCE)).toBe(MAX_POLAR_ANGLE);
  });

  it('holds for a target already under the floor', () => {
    // A low focus point leaves the camera almost no room to swing down.
    const angle = allowedMaxPolarAngle(0.5, 50);

    expect(cameraHeightAt(0.5, 50, angle)).toBeCloseTo(CAMERA_FLOOR_Y, 9);
    expect(radiansToDegrees(angle)).toBeLessThan(90);
  });

  it("stays inside the brief's two bounds at every height and distance", () => {
    for (const targetY of [0, 0.5, 1, 13, 32, 33.6, GATE_HEIGHT]) {
      for (const distance of [MIN_DISTANCE, 50, 80.1, 115.4, 200, MAX_DISTANCE]) {
        const angle = allowedMaxPolarAngle(targetY, distance);

        expect(angle).toBeGreaterThanOrEqual(MIN_POLAR_ANGLE);
        expect(angle).toBeLessThanOrEqual(MAX_POLAR_ANGLE);
        // And it never permits a pose that breaks the floor.
        expect(cameraHeightAt(targetY, distance, angle)).toBeGreaterThanOrEqual(
          CAMERA_FLOOR_Y - 1e-9,
        );
      }
    }
  });

  it('answers for a camera sitting on its focus point', () => {
    // Degenerate, and reachable only if the distance limits were ever lifted:
    // the angle moves the camera nowhere, so it is the focus point's own
    // height that decides.
    expect(allowedMaxPolarAngle(13, 0)).toBe(MAX_POLAR_ANGLE);
    expect(allowedMaxPolarAngle(0.5, 0)).toBe(MIN_POLAR_ANGLE);
  });
});

describe('the pan circle', () => {
  it('leaves a focus point inside it alone', () => {
    expect(clampPanTarget(10, 20)).toEqual({ x: 10, z: 20 });
    expect(clampPanTarget(START_TARGET.x, START_TARGET.z)).toEqual({ x: 0, z: 8.5 });
  });

  it('leaves a focus point exactly on the circle alone', () => {
    expect(clampPanTarget(PAN_RADIUS, 0)).toEqual({ x: PAN_RADIUS, z: 0 });
  });

  it('scales the whole vector, so a diagonal pan cannot reach past the circle', () => {
    const panned = clampPanTarget(60, 60);

    // Clamping x and z separately would square the circle: (60, 60) would pass
    // through unchanged at 84.9 units out. This is that failure, named.
    expect(panned).not.toEqual({ x: 60, z: 60 });
    expect(Math.hypot(panned.x, panned.z)).toBeCloseTo(PAN_RADIUS, 9);
    // The direction survives: equal parts in, equal parts out.
    expect(panned.x).toBeCloseTo(panned.z, 9);
  });

  it('keeps the direction of a pan in any quarter', () => {
    const pans: readonly (readonly [number, number])[] = [
      [-200, 0],
      [0, -200],
      [-90, 30],
      [150, -75],
    ];

    for (const [x, z] of pans) {
      const panned = clampPanTarget(x, z);

      expect(Math.hypot(panned.x, panned.z)).toBeCloseTo(PAN_RADIUS, 9);
      expect(Math.sign(panned.x)).toBe(Math.sign(x));
      expect(Math.sign(panned.z)).toBe(Math.sign(z));
      // Same bearing, shorter reach.
      expect(Math.atan2(panned.z, panned.x)).toBeCloseTo(Math.atan2(z, x), 9);
    }
  });
});

describe("the focus point's height", () => {
  it('is held between the ground and the top of the gate', () => {
    expect(clampTargetHeight(-5)).toBe(0);
    expect(clampTargetHeight(0)).toBe(0);
    expect(clampTargetHeight(13)).toBe(13);
    expect(clampTargetHeight(GATE_HEIGHT)).toBe(GATE_HEIGHT);
    expect(clampTargetHeight(1000)).toBe(GATE_HEIGHT);
  });

  it("tops out at the gate's height and not at some other ceiling", () => {
    // 67.2 units is 420 voxels — the gate. A wrong ceiling here would let the
    // player look at nothing from above the world.
    expect(clampTargetHeight(Number.MAX_SAFE_INTEGER)).toBe(67.2);
  });
});

describe('the far plane', () => {
  it('is 1000 until the camera is far enough out to need more', () => {
    expect(farPlaneFor(MIN_DISTANCE)).toBe(1000);
    expect(farPlaneFor(80.1)).toBe(1000);
    // 400 × 1.5 is 600, which is less than 1000, so the floor still holds —
    // the brief's whole distance range sits inside the base far plane.
    expect(farPlaneFor(MAX_DISTANCE)).toBe(1000);
  });

  it('grows with distance once distance × 1.5 passes 1000', () => {
    expect(farPlaneFor(1000)).toBe(1500);
    expect(farPlaneFor(700)).toBe(1050);
  });

  it('never pulls in, which would clip the scene', () => {
    for (const distance of [0, 1, MIN_DISTANCE, 666, MAX_DISTANCE, 5000]) {
      expect(farPlaneFor(distance)).toBeGreaterThanOrEqual(1000);
    }
  });
});

describe('the pixel ratio', () => {
  it('is clamped to 1 and 1.5', () => {
    expect(pixelRatioFor(0.5)).toBe(MIN_PIXEL_RATIO);
    expect(pixelRatioFor(1)).toBe(1);
    expect(pixelRatioFor(1.25)).toBe(1.25);
    expect(pixelRatioFor(1.5)).toBe(MAX_PIXEL_RATIO);
    expect(pixelRatioFor(2)).toBe(MAX_PIXEL_RATIO);
    expect(pixelRatioFor(3)).toBe(MAX_PIXEL_RATIO);
  });

  it('falls back to 1 when the screen does not say', () => {
    expect(pixelRatioFor(Number.NaN)).toBe(MIN_PIXEL_RATIO);
    expect(pixelRatioFor(Number.POSITIVE_INFINITY)).toBe(MIN_PIXEL_RATIO);
    expect(pixelRatioFor(0)).toBe(MIN_PIXEL_RATIO);
    expect(pixelRatioFor(-2)).toBe(MIN_PIXEL_RATIO);
  });
});

describe("the hover light's ease", () => {
  /** Run the ease for `ms` milliseconds in 1 ms steps. */
  function easeFor(from: number, to: number, ms: number): number {
    let intensity = from;
    for (let step = 0; step < ms; step += 1) {
      intensity = easeHoverIntensity(intensity, to, 0.001);
    }
    return intensity;
  }

  it('covers about half the gap in 90 ms', () => {
    // 1 − e^(−8 × 0.09) ≈ 0.51.
    expect(easeFor(0, 2500, 90) / 2500).toBeCloseTo(0.51, 2);
  });

  it("covers about two thirds of the gap in the brief's 125 ms", () => {
    // 1 − e^(−8 × 0.125) = 1 − e^(−1) ≈ 0.63. An eighth of a second is the
    // ease's time constant, not the moment it arrives — which is why the brief
    // says "≈ 125 ms each way" and not "125 ms and done".
    expect(easeFor(0, 2500, 125) / 2500).toBeCloseTo(0.63, 2);
  });

  it('is within a few percent of the target after three of those', () => {
    expect(easeFor(0, 2500, 375)).toBeGreaterThan(2500 * 0.94);
    expect(easeFor(0, 2500, 375)).toBeLessThan(2500);
  });

  it('eases back down the same way', () => {
    expect(easeFor(2500, 0, 125) / 2500).toBeCloseTo(1 - 0.63, 2);
    expect(easeFor(2500, 0, 375)).toBeLessThan(2500 * 0.06);
  });

  it('never overshoots, however long the frame was', () => {
    // A tab waking up, or a breakpoint: `min(1, dt × 8)` is what stops a long
    // frame from sailing past the target and back.
    expect(easeHoverIntensity(0, 2500, 1)).toBe(2500);
    expect(easeHoverIntensity(0, 2500, 60)).toBe(2500);
    expect(easeHoverIntensity(2500, 0, 60)).toBe(0);
    // 0.125 s is exactly where `dt × 8` reaches 1, so a single frame that long
    // lands on the target and not past it. Anything shorter is still easing.
    expect(easeHoverIntensity(0, 2500, 0.125)).toBe(2500);
    expect(easeHoverIntensity(0, 2500, 0.1)).toBe(2000);
  });

  it('stands still for a frame that took no time, or an unreadable one', () => {
    expect(easeHoverIntensity(1200, 2500, 0)).toBe(1200);
    expect(easeHoverIntensity(1200, 2500, -1)).toBe(1200);
    expect(easeHoverIntensity(1200, 2500, Number.NaN)).toBe(1200);
  });

  it('settles at rest, not near it', () => {
    // The light at rest is 0 and nothing in this change turns it on, so the
    // ease must actually arrive rather than leave a sliver of green glowing.
    expect(easeHoverIntensity(0.0001, 0, 1)).toBe(0);
  });
});
