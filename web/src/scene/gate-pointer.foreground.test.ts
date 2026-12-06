/**
 * What happens when something is drawn in front of the gate.
 *
 * `docs/visual-spec/05-robots.md`: "a robot standing in front of the gate SHALL
 * receive the pointer before the gate behind it", and clicking one never opens
 * the service window. That is an arbitration between two hit tests over one
 * canvas, and it is decided by **distance** rather than by precedence — so a
 * stub foreground is placed both nearer than the gate and further away, and the
 * answer has to change.
 *
 * The gate's own rules are tested in `gate-pointer.test.ts`; this file adds
 * only the cases where a second thing is in play.
 */

import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { FIELD_OF_VIEW, NEAR_PLANE, START_CAMERA_POSITION, START_TARGET } from './camera-limits';
import { type GateState } from './gate-maths';
import {
  createGatePointer,
  type ForegroundHit,
  type GatePointerPlace,
  type PointerSurface,
} from './gate-pointer';

const WIDTH = 1440;
const HEIGHT = 900;

function startCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, WIDTH / HEIGHT, NEAR_PLANE, 1000);
  camera.position.set(START_CAMERA_POSITION.x, START_CAMERA_POSITION.y, START_CAMERA_POSITION.z);
  camera.lookAt(START_TARGET.x, START_TARGET.y, START_TARGET.z);
  camera.updateMatrixWorld();

  return camera;
}

interface Surface extends PointerSurface {
  fire(type: string, offsetX: number, offsetY: number): void;
}

function surface(): Surface {
  const listeners = new Map<string, Set<(event: GatePointerPlace) => void>>();

  return {
    style: { cursor: '' },

    addEventListener(type: string, listener: (event: GatePointerPlace) => void): void {
      const forType = listeners.get(type) ?? new Set();
      forType.add(listener);
      listeners.set(type, forType);
    },

    removeEventListener(type: string, listener: (event: GatePointerPlace) => void): void {
      listeners.get(type)?.delete(listener);
    },

    fire(type: string, offsetX: number, offsetY: number): void {
      for (const listener of listeners.get(type) ?? []) {
        listener({ offsetX, offsetY });
      }
    },
  };
}

interface Harness {
  readonly element: Surface;
  readonly hovers: boolean[];
  readonly clicks: number[];
  readonly frontHovers: (string | null)[];
  readonly frontClicks: string[];
  setState(state: GateState): void;
  /** Put something in front at that distance, or nothing at all. */
  setFront(hit: ForegroundHit | null): void;
}

function harness(initial: GateState = 'free'): Harness {
  const element = surface();
  const camera = startCamera();
  const hovers: boolean[] = [];
  const clicks: number[] = [];
  const frontHovers: (string | null)[] = [];
  const frontClicks: string[] = [];
  let state = initial;
  let front: ForegroundHit | null = null;

  const pointer = createGatePointer({
    element,
    camera,
    state: () => state,
    size: () => ({ width: WIDTH, height: HEIGHT }),
    onHoverChange: (hovered) => hovers.push(hovered),
    onClick: () => clicks.push(1),
    foreground: () => ({ pick: () => front }),
    onForegroundHoverChange: (id) => frontHovers.push(id),
    onForegroundClick: (id) => frontClicks.push(id),
  });

  return {
    element,
    hovers,
    clicks,
    frontHovers,
    frontClicks,

    setState(next: GateState): void {
      state = next;
      pointer.refresh();
    },

    setFront(hit: ForegroundHit | null): void {
      front = hit;
      pointer.refresh();
    },
  };
}

/** The middle of the window, which at the start pose is the gate's opening. */
const OPENING = { x: WIDTH / 2, y: HEIGHT / 2 } as const;
/** The bottom-left corner: floor and background, well clear of the gate. */
const EMPTY = { x: 8, y: HEIGHT - 8 } as const;

/**
 * The camera sits at z 123 and the gate is about the origin, so anything about
 * 100 units out is in front of it and anything about 130 is behind.
 */
const IN_FRONT: ForegroundHit = { id: 'agent-a', distance: 100 };
const BEHIND: ForegroundHit = { id: 'agent-a', distance: 130 };

describe('a robot in front of the gate', () => {
  it('takes the hover, and the gate does not light up', () => {
    const h = harness();

    h.setFront(IN_FRONT);
    h.element.fire('pointermove', OPENING.x, OPENING.y);

    expect(h.frontHovers).toEqual(['agent-a']);
    // The gate's hover light never came on behind it.
    expect(h.hovers).toEqual([]);
    expect(h.element.style.cursor).toBe('pointer');
  });

  it('takes the click, and no gate click is reported', () => {
    const h = harness();

    h.setFront(IN_FRONT);
    h.element.fire('pointerdown', OPENING.x, OPENING.y);
    h.element.fire('pointerup', OPENING.x, OPENING.y);

    expect(h.frontClicks).toEqual(['agent-a']);
    // Which is what stops the service window opening behind the robot.
    expect(h.clicks).toEqual([]);
  });

  it('is selectable during a round, when the gate itself is busy', () => {
    const h = harness('round-running');

    h.setFront(IN_FRONT);
    h.element.fire('pointerdown', OPENING.x, OPENING.y);
    h.element.fire('pointerup', OPENING.x, OPENING.y);

    // A busy gate reports nothing, but the robot in front of it still does —
    // which matters because a round is exactly when agents can be picked.
    expect(h.frontClicks).toEqual(['agent-a']);
    expect(h.clicks).toEqual([]);
  });

  it('is still a drag when the pointer travelled, and selects nothing', () => {
    const h = harness();

    h.setFront(IN_FRONT);
    h.element.fire('pointerdown', OPENING.x, OPENING.y);
    h.element.fire('pointerup', OPENING.x + 40, OPENING.y);

    // The threshold suppresses the selection exactly as it suppresses a gate
    // click: a drag belongs to the camera.
    expect(h.frontClicks).toEqual([]);
    expect(h.clicks).toEqual([]);
  });
});

describe('something behind the gate', () => {
  it('does not steal the pointer', () => {
    const h = harness();

    h.setFront(BEHIND);
    h.element.fire('pointermove', OPENING.x, OPENING.y);

    // Further from the camera than the gate, so the gate wins — the rule is
    // about which is nearer, not about who asked first.
    expect(h.hovers).toEqual([true]);
    expect(h.frontHovers).toEqual([]);
  });

  it('does not take the click either', () => {
    const h = harness();

    h.setFront(BEHIND);
    h.element.fire('pointerdown', OPENING.x, OPENING.y);
    h.element.fire('pointerup', OPENING.x, OPENING.y);

    expect(h.clicks).toEqual([1]);
    expect(h.frontClicks).toEqual([]);
  });
});

describe('a robot clear of the gate', () => {
  it('still takes the pointer where the gate is not', () => {
    const h = harness();

    h.setFront(IN_FRONT);
    h.element.fire('pointermove', EMPTY.x, EMPTY.y);

    // A robot standing against the background, not over the gate: the gate
    // missing entirely leaves it holding the pointer on its own.
    expect(h.frontHovers).toEqual(['agent-a']);
    expect(h.element.style.cursor).toBe('pointer');
  });
});

describe('the cursor when both are in play', () => {
  it('survives moving from the gate onto a robot', () => {
    const h = harness();

    h.element.fire('pointermove', OPENING.x, OPENING.y);
    expect(h.element.style.cursor).toBe('pointer');

    // The gate hands over to the robot. Both want a pointer cursor and both
    // write the same property, so the order they are applied in must not
    // leave it cleared — this is the case that caught that.
    h.setFront(IN_FRONT);
    expect(h.hovers).toEqual([true, false]);
    expect(h.frontHovers).toEqual(['agent-a']);
    expect(h.element.style.cursor).toBe('pointer');
  });

  it('goes back to the default when a hovered robot disappears', () => {
    const h = harness();

    h.setFront(IN_FRONT);
    h.element.fire('pointermove', EMPTY.x, EMPTY.y);
    expect(h.element.style.cursor).toBe('pointer');

    // The robot leaves under a resting pointer. Nothing moved, so only the
    // refresh can put the cursor back.
    h.setFront(null);

    expect(h.frontHovers).toEqual(['agent-a', null]);
    expect(h.element.style.cursor).toBe('');
  });

  it('keeps the pointer cursor when a robot goes but the gate is under it', () => {
    const h = harness();

    h.setFront(IN_FRONT);
    h.element.fire('pointermove', OPENING.x, OPENING.y);
    expect(h.frontHovers).toEqual(['agent-a']);

    // The robot goes and the gate is revealed beneath: the cursor stays a
    // pointer, but now it is the gate's, and its hover light comes up.
    h.setFront(null);

    expect(h.hovers).toEqual([true]);
    expect(h.element.style.cursor).toBe('pointer');
  });

  it('leaves the cursor alone when the pointer leaves the canvas', () => {
    const h = harness();

    h.setFront(IN_FRONT);
    h.element.fire('pointermove', OPENING.x, OPENING.y);
    h.element.fire('pointerleave', 0, 0);

    expect(h.element.style.cursor).toBe('');
    expect(h.frontHovers).toEqual(['agent-a', null]);
  });
});

describe('a scene with nothing in front', () => {
  it('behaves exactly as the gate always did', () => {
    const element = surface();
    const camera = startCamera();
    const hovers: boolean[] = [];
    const clicks: number[] = [];

    // No `foreground` port at all, which is every scene the gate had to
    // itself — and the shape `game-scene.ts` used before the robots existed.
    createGatePointer({
      element,
      camera,
      state: () => 'free',
      size: () => ({ width: WIDTH, height: HEIGHT }),
      onHoverChange: (hovered) => hovers.push(hovered),
      onClick: () => clicks.push(1),
    });

    element.fire('pointermove', OPENING.x, OPENING.y);
    element.fire('pointerdown', OPENING.x, OPENING.y);
    element.fire('pointerup', OPENING.x, OPENING.y);

    expect(hovers).toEqual([true]);
    expect(clicks).toEqual([1]);
    expect(element.style.cursor).toBe('pointer');
  });
});
