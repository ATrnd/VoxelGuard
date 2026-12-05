/**
 * What the frame loop decides, without a renderer to decide it in.
 *
 * `createGameScene` itself cannot be called here: it builds a `WebGLRenderer`,
 * and there is no WebGL under Vitest. So the loop's one judgement — the limits
 * for this frame — is a named export, and this is where it is held to the
 * brief. The loop that applies it is judged by hand in a browser.
 */

import { describe, expect, it } from 'vitest';

import {
  GATE_HEIGHT,
  MAX_DISTANCE,
  MAX_POLAR_ANGLE,
  MIN_DISTANCE,
  PAN_RADIUS,
  START_TARGET,
  radiansToDegrees,
} from './camera-limits';
import { BACKGROUND_COLOUR, cameraFrameLimits } from './game-scene';

/** The frame the page opens on. */
const START_FRAME = {
  targetX: START_TARGET.x,
  targetY: START_TARGET.y,
  targetZ: START_TARGET.z,
  distance: 80.131,
} as const;

describe('the background colour', () => {
  it('is the one the page, the canvas and the scene all share', () => {
    expect(BACKGROUND_COLOUR).toBe(0x14171f);
  });
});

describe('the limits for one frame', () => {
  it('leaves the start pose exactly where the brief puts it', () => {
    const limits = cameraFrameLimits(START_FRAME);

    expect(limits.targetX).toBe(START_TARGET.x);
    expect(limits.targetY).toBe(START_TARGET.y);
    expect(limits.targetZ).toBe(START_TARGET.z);
    expect(limits.far).toBe(1000);
    // The floor already binds tighter than 115° from here.
    expect(radiansToDegrees(limits.maxPolarAngle)).toBeCloseTo(98.6, 1);
  });

  it('changes nothing at all for a frame that is inside every limit', () => {
    // This is the "nothing moves the camera but the player" guarantee in its
    // testable form: an in-bounds frame hands back the same focus point, so
    // the loop has nothing to snap and the view stands still.
    const frame = { targetX: 12, targetY: 20, targetZ: -30, distance: 150 } as const;
    const limits = cameraFrameLimits(frame);

    expect(limits.targetX).toBe(frame.targetX);
    expect(limits.targetY).toBe(frame.targetY);
    expect(limits.targetZ).toBe(frame.targetZ);
  });

  it('pulls a focus point back onto the pan circle, keeping its bearing', () => {
    const limits = cameraFrameLimits({ ...START_FRAME, targetX: 120, targetZ: 120 });

    expect(Math.hypot(limits.targetX, limits.targetZ)).toBeCloseTo(PAN_RADIUS, 9);
    expect(limits.targetX).toBeCloseTo(limits.targetZ, 9);
  });

  it('holds the focus point between the ground and the top of the gate', () => {
    expect(cameraFrameLimits({ ...START_FRAME, targetY: -40 }).targetY).toBe(0);
    expect(cameraFrameLimits({ ...START_FRAME, targetY: 900 }).targetY).toBe(GATE_HEIGHT);
  });

  it('recomputes the polar limit from this frame, not from a constant', () => {
    // Same distance, two focus heights, two different answers — which is the
    // whole reason this is computed per frame.
    const low = cameraFrameLimits({ ...START_FRAME, targetY: 2 });
    const high = cameraFrameLimits({ ...START_FRAME, targetY: 60 });

    expect(low.maxPolarAngle).toBeLessThan(high.maxPolarAngle);
    expect(high.maxPolarAngle).toBe(MAX_POLAR_ANGLE);
    expect(radiansToDegrees(low.maxPolarAngle)).toBeLessThan(91);
  });

  it("never returns a polar limit past the brief's 115°", () => {
    for (const targetY of [0, 1, 13, 40, GATE_HEIGHT]) {
      for (const distance of [MIN_DISTANCE, 80.131, MAX_DISTANCE]) {
        expect(
          cameraFrameLimits({ targetX: 0, targetY, targetZ: 0, distance }).maxPolarAngle,
        ).toBeLessThanOrEqual(MAX_POLAR_ANGLE);
      }
    }
  });

  it('keeps the far plane at 1000 across the whole distance range', () => {
    expect(cameraFrameLimits({ ...START_FRAME, distance: MIN_DISTANCE }).far).toBe(1000);
    expect(cameraFrameLimits({ ...START_FRAME, distance: MAX_DISTANCE }).far).toBe(1000);
    // And still grows if the range is ever opened up.
    expect(cameraFrameLimits({ ...START_FRAME, distance: 2000 }).far).toBe(3000);
  });
});
