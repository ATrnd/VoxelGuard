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
import {
  BACKGROUND_COLOUR,
  type CameraFramePorts,
  cameraFrameLimits,
  runCameraFrame,
} from './game-scene';

/** The frame the page opens on. */
const START_FRAME = {
  targetX: START_TARGET.x,
  targetY: START_TARGET.y,
  targetZ: START_TARGET.z,
  distance: 115.414,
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
    expect(radiansToDegrees(limits.maxPolarAngle)).toBeCloseTo(105.6, 1);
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
    for (const targetY of [0, 1, 13, 32, 40, GATE_HEIGHT]) {
      for (const distance of [MIN_DISTANCE, 115.414, MAX_DISTANCE]) {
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

/**
 * A stand-in for the controls and the camera.
 *
 * `pan` is what the controls' own step does to the focus point when the player
 * is dragging — the part that used to land after the clamp instead of before
 * it. Every call is recorded, because in this frame the order is the
 * behaviour.
 */
function fakePorts(start: {
  targetX: number;
  targetY: number;
  targetZ: number;
  distance: number;
  pan?: { dx: number; dy: number; dz: number };
}): {
  ports: CameraFramePorts;
  calls: string[];
  state: {
    targetX: number;
    targetY: number;
    targetZ: number;
    slideX: number;
    slideY: number;
    slideZ: number;
  };
  maxPolarAngle: () => number;
} {
  const state = {
    targetX: start.targetX,
    targetY: start.targetY,
    targetZ: start.targetZ,
    slideX: 0,
    slideY: 0,
    slideZ: 0,
  };
  const calls: string[] = [];
  let angle = Number.NaN;

  const ports: CameraFramePorts = {
    readFrame: () => ({
      targetX: state.targetX,
      targetY: state.targetY,
      targetZ: state.targetZ,
      distance: start.distance,
    }),
    setMaxPolarAngle(next: number): void {
      calls.push('setMaxPolarAngle');
      angle = next;
    },
    setFarPlane(): void {
      calls.push('setFarPlane');
    },
    update(): void {
      calls.push('update');
      // The player's drag lands here, and nowhere else.
      state.targetX += start.pan?.dx ?? 0;
      state.targetY += start.pan?.dy ?? 0;
      state.targetZ += start.pan?.dz ?? 0;
    },
    slide(dx: number, dy: number, dz: number): void {
      calls.push('slide');
      state.targetX += dx;
      state.targetY += dy;
      state.targetZ += dz;
      state.slideX += dx;
      state.slideY += dy;
      state.slideZ += dz;
    },
  };

  return { ports, calls, state, maxPolarAngle: () => angle };
}

describe('one frame of camera work', () => {
  it('sets the angle limit before the step and pulls the focus point back after it', () => {
    const { ports, calls } = fakePorts({ ...START_FRAME });

    runCameraFrame(ports);

    // The controls clamp the polar angle inside their own step, so the limit
    // has to be there before it runs. The pan arrives during that step, so the
    // snap-back has to come after it.
    expect(calls).toEqual(['setMaxPolarAngle', 'update', 'slide', 'setFarPlane']);
    expect(calls.indexOf('setMaxPolarAngle')).toBeLessThan(calls.indexOf('update'));
    expect(calls.indexOf('slide')).toBeGreaterThan(calls.indexOf('update'));
  });

  it('ends a frame inside the height limit, however far that frame panned', () => {
    // The finding, by hand: a pan reached a target height of 67.5 against a
    // limit of 67.2, because the clamp ran before the step that moved it.
    const { ports, state } = fakePorts({
      ...START_FRAME,
      targetY: 67,
      pan: { dx: 0, dy: 0.5, dz: 0 },
    });

    runCameraFrame(ports);

    expect(state.targetY).toBe(GATE_HEIGHT);
    expect(state.targetY).toBeLessThanOrEqual(GATE_HEIGHT);
  });

  it('ends a frame inside the ground limit too', () => {
    // And the other end of it: a logged target height of −0.1.
    const { ports, state } = fakePorts({
      ...START_FRAME,
      targetY: 0.05,
      pan: { dx: 0, dy: -0.15, dz: 0 },
    });

    runCameraFrame(ports);

    expect(state.targetY).toBe(0);
  });

  it('ends a frame inside the pan circle, however far that frame panned', () => {
    // And the third: a pan radius of 60.1 against a limit of 60.
    const { ports, state } = fakePorts({
      ...START_FRAME,
      targetX: 59.9,
      targetZ: 0,
      pan: { dx: 0.2, dy: 0, dz: 0 },
    });

    runCameraFrame(ports);

    expect(Math.hypot(state.targetX, state.targetZ)).toBeCloseTo(PAN_RADIUS, 9);
    expect(Math.hypot(state.targetX, state.targetZ)).toBeLessThanOrEqual(PAN_RADIUS + 1e-9);
  });

  it('slides the camera by exactly what it took off the focus point', () => {
    const { ports, state } = fakePorts({
      ...START_FRAME,
      targetY: 67,
      pan: { dx: 0, dy: 5, dz: 0 },
    });

    runCameraFrame(ports);

    // Same delta on both, so the orbit does not rotate: the view slides to a
    // stop rather than swinging round the limit.
    expect([state.slideX, state.slideY, state.slideZ]).toEqual([0, GATE_HEIGHT - 72, 0]);
  });

  it('touches nothing when the frame stayed inside every limit', () => {
    const { ports, state } = fakePorts({ ...START_FRAME, pan: { dx: 1, dy: 1, dz: 1 } });

    runCameraFrame(ports);

    // The pan is kept in full and the camera does not move on its own.
    expect(state.targetX).toBe(START_TARGET.x + 1);
    expect(state.targetY).toBe(START_TARGET.y + 1);
    expect(state.targetZ).toBe(START_TARGET.z + 1);
    expect([state.slideX, state.slideY, state.slideZ]).toEqual([0, 0, 0]);
  });

  it('sets the angle limit from the frame the player is actually in', () => {
    const high = fakePorts({ ...START_FRAME, targetY: 60, distance: MIN_DISTANCE });
    const low = fakePorts({ ...START_FRAME, targetY: 2, distance: MIN_DISTANCE });

    runCameraFrame(high.ports);
    runCameraFrame(low.ports);

    expect(high.maxPolarAngle()).toBe(MAX_POLAR_ANGLE);
    expect(low.maxPolarAngle()).toBeLessThan(MAX_POLAR_ANGLE);
  });
});
