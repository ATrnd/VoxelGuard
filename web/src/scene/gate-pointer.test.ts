/**
 * The collider, and the hover and click rules it decides.
 *
 * `Raycaster`, `Box3` and `PerspectiveCamera` need no WebGL context, and the
 * listeners are driven through a stub surface rather than a real canvas — so
 * everything the brief asks for under hover and click is tested here, including
 * the two cases a browser makes awkward to reach by hand: a gate that becomes
 * busy under a resting pointer, and a release six pixels from its press.
 *
 * The camera is the brief's own start pose, so "a ray through the opening" and
 * "a ray past the beam" mean what they mean on screen.
 */

import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { FIELD_OF_VIEW, NEAR_PLANE, START_CAMERA_POSITION, START_TARGET } from './camera-limits';
import {
  COLLIDER_CENTRE_UNITS,
  COLLIDER_SIZE_UNITS,
  pointerToNdc,
  type GateState,
} from './gate-maths';
import {
  createGateCollider,
  createGatePointer,
  rayHitsGate,
  type GatePointerPlace,
  type PointerSurface,
} from './gate-pointer';

const WIDTH = 1440;
const HEIGHT = 900;

/** The brief's start pose: (0, 17.5, 123) looking at (0, 32, 8.5), 40° vertical. */
function startCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, WIDTH / HEIGHT, NEAR_PLANE, 1000);
  camera.position.set(START_CAMERA_POSITION.x, START_CAMERA_POSITION.y, START_CAMERA_POSITION.z);
  camera.lookAt(START_TARGET.x, START_TARGET.y, START_TARGET.z);
  camera.updateMatrixWorld();

  return camera;
}

interface Surface extends PointerSurface {
  readonly listeners: Map<string, Set<(event: GatePointerPlace) => void>>;
  fire(type: string, offsetX: number, offsetY: number): void;
  count(): number;
}

/** A canvas, as far as this module is concerned. */
function surface(): Surface {
  const listeners = new Map<string, Set<(event: GatePointerPlace) => void>>();

  return {
    listeners,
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

    count(): number {
      let total = 0;
      for (const forType of listeners.values()) {
        total += forType.size;
      }

      return total;
    },
  };
}

interface Harness {
  readonly element: Surface;
  readonly pointer: ReturnType<typeof createGatePointer>;
  readonly hovers: boolean[];
  readonly clicks: number[];
  setState(state: GateState): void;
}

function harness(initial: GateState = 'free'): Harness {
  const element = surface();
  const camera = startCamera();
  const hovers: boolean[] = [];
  const clicks: number[] = [];
  let state = initial;

  const pointer = createGatePointer({
    element,
    camera,
    state: () => state,
    size: () => ({ width: WIDTH, height: HEIGHT }),
    onHoverChange: (hovered) => hovers.push(hovered),
    onClick: () => clicks.push(1),
  });

  return {
    element,
    pointer,
    hovers,
    clicks,

    setState(next: GateState): void {
      state = next;
      // What the scene does when the page changes the state: re-decide the
      // hover without waiting for the pointer to move.
      pointer.refresh();
    },
  };
}

/** The middle of the window, which at the start pose is the gate's opening. */
const OPENING = { x: WIDTH / 2, y: HEIGHT / 2 } as const;
/** The bottom-left corner: floor and background, well clear of the gate. */
const EMPTY = { x: 8, y: HEIGHT - 8 } as const;
/** The top-left corner: sky, clear above the beam. */
const PAST_THE_BEAM = { x: 8, y: 8 } as const;

describe('the collider', () => {
  it('is a box, built fresh, and never added to anything', () => {
    const first = createGateCollider();
    const second = createGateCollider();

    expect(first).not.toBe(second);
    expect(first.min.x).toBeCloseTo(-COLLIDER_SIZE_UNITS.x / 2, 10);
    expect(first.max.x).toBeCloseTo(COLLIDER_SIZE_UNITS.x / 2, 10);
    expect(first.min.y).toBeCloseTo(0, 10);
    expect(first.max.y).toBeCloseTo(COLLIDER_SIZE_UNITS.y, 10);
    expect(first.min.z).toBeCloseTo(-COLLIDER_SIZE_UNITS.z / 2, 10);
    expect(first.max.z).toBeCloseTo(COLLIDER_SIZE_UNITS.z / 2, 10);
    expect((first.min.y + first.max.y) / 2).toBeCloseTo(COLLIDER_CENTRE_UNITS.y, 10);
  });

  it('is hit by a ray through the opening', () => {
    const camera = startCamera();
    const collider = createGateCollider();
    const ndc = pointerToNdc(OPENING.x, OPENING.y, WIDTH, HEIGHT);

    expect(rayHitsGate(camera, ndc.x, ndc.y, collider)).toBe(true);
  });

  it('is missed by a ray past the beam, and by one into the empty floor', () => {
    const camera = startCamera();
    const collider = createGateCollider();

    const above = pointerToNdc(PAST_THE_BEAM.x, PAST_THE_BEAM.y, WIDTH, HEIGHT);
    expect(rayHitsGate(camera, above.x, above.y, collider)).toBe(false);

    const floor = pointerToNdc(EMPTY.x, EMPTY.y, WIDTH, HEIGHT);
    expect(rayHitsGate(camera, floor.x, floor.y, collider)).toBe(false);
  });

  it('counts the whole gate and not only the opening', () => {
    const camera = startCamera();
    const collider = createGateCollider();

    // A point on the pillar, to one side of the opening's centre. The brief
    // wants the pillars, the beam and the opening all to count.
    const onPillar = pointerToNdc(OPENING.x - 260, OPENING.y, WIDTH, HEIGHT);
    expect(rayHitsGate(camera, onPillar.x, onPillar.y, collider)).toBe(true);

    // And it is wider than the opening: the collider spans the beam.
    expect(COLLIDER_SIZE_UNITS.x).toBeGreaterThan(35.84);
  });
});

describe('hovering a free gate', () => {
  it('reports the hover once and sets a pointer cursor', () => {
    const { element, hovers, pointer } = harness();

    element.fire('pointermove', OPENING.x, OPENING.y);

    expect(hovers).toEqual([true]);
    expect(element.style.cursor).toBe('pointer');

    // Moving within the gate says nothing new: the change is reported, not
    // the position.
    element.fire('pointermove', OPENING.x + 4, OPENING.y + 4);
    expect(hovers).toEqual([true]);

    pointer.dispose();
  });

  it('gives the cursor back when the pointer leaves the gate', () => {
    const { element, hovers, pointer } = harness();

    element.fire('pointermove', OPENING.x, OPENING.y);
    element.fire('pointermove', EMPTY.x, EMPTY.y);

    expect(hovers).toEqual([true, false]);
    expect(element.style.cursor).toBe('');

    pointer.dispose();
  });

  it('gives it back when the pointer leaves the canvas entirely', () => {
    const { element, hovers, pointer } = harness();

    element.fire('pointermove', OPENING.x, OPENING.y);
    element.fire('pointerleave', 0, 0);

    expect(hovers).toEqual([true, false]);
    expect(element.style.cursor).toBe('');

    pointer.dispose();
  });

  it('asks for nothing while a round is running', () => {
    const { element, hovers, pointer } = harness('round-running');

    element.fire('pointermove', OPENING.x, OPENING.y);

    expect(hovers).toEqual([]);
    expect(element.style.cursor).toBe('');

    pointer.dispose();
  });

  it('turns off when the gate becomes busy under a resting pointer', () => {
    const gate = harness();

    gate.element.fire('pointermove', OPENING.x, OPENING.y);
    expect(gate.hovers).toEqual([true]);

    // Decision 5, and the case a browser makes awkward to reach: the pointer
    // does not move at all.
    gate.setState('round-running');

    expect(gate.hovers).toEqual([true, false]);
    expect(gate.element.style.cursor).toBe('');

    // And back on when the round ends, still without the pointer moving.
    gate.setState('free');
    expect(gate.hovers).toEqual([true, false, true]);
    expect(gate.element.style.cursor).toBe('pointer');

    gate.pointer.dispose();
  });

  it('turns off when the service window opens under a resting pointer', () => {
    const gate = harness();

    gate.element.fire('pointermove', OPENING.x, OPENING.y);
    expect(gate.hovers).toEqual([true]);

    // Spec 03b decision 14, and the only case the backdrop cannot cover: it
    // swallows every pointer event from the moment it exists, so a pointer
    // already resting on the gate gets no `pointermove` to re-decide it. The
    // light would simply stay on behind the dim.
    gate.setState('service-window-open');

    expect(gate.hovers).toEqual([true, false]);
    expect(gate.element.style.cursor).toBe('');

    // And hoverable again the moment the window closes, still without moving.
    gate.setState('free');
    expect(gate.hovers).toEqual([true, false, true]);
    expect(gate.element.style.cursor).toBe('pointer');

    gate.pointer.dispose();
  });

  it('asks for nothing while the service window is open', () => {
    const { element, hovers, pointer } = harness('service-window-open');

    element.fire('pointermove', OPENING.x, OPENING.y);

    expect(hovers).toEqual([]);
    expect(element.style.cursor).toBe('');

    pointer.dispose();
  });
});

describe('clicking a free gate', () => {
  it('reports one click for a press and release in the same place', () => {
    const { element, clicks, pointer } = harness();

    element.fire('pointerdown', OPENING.x, OPENING.y);
    element.fire('pointerup', OPENING.x, OPENING.y);

    expect(clicks).toHaveLength(1);

    pointer.dispose();
  });

  it('reports one click for a release within six pixels', () => {
    const { element, clicks, pointer } = harness();

    element.fire('pointerdown', OPENING.x, OPENING.y);
    element.fire('pointerup', OPENING.x + 4, OPENING.y - 3);

    expect(clicks).toHaveLength(1);

    pointer.dispose();
  });

  it('reports nothing for a drag, which the camera takes instead', () => {
    const { element, clicks, pointer } = harness();

    element.fire('pointerdown', OPENING.x, OPENING.y);
    element.fire('pointermove', OPENING.x + 60, OPENING.y);
    element.fire('pointerup', OPENING.x + 60, OPENING.y);

    // The threshold suppresses the click, never the orbit: nothing here
    // prevents a default or stops propagation, so the controls still see every
    // event.
    expect(clicks).toHaveLength(0);

    pointer.dispose();
  });

  it('reports nothing while a round is running', () => {
    const gate = harness();

    gate.element.fire('pointermove', OPENING.x, OPENING.y);
    gate.setState('round-running');
    gate.element.fire('pointerdown', OPENING.x, OPENING.y);
    gate.element.fire('pointerup', OPENING.x, OPENING.y);

    expect(gate.clicks).toHaveLength(0);

    gate.pointer.dispose();
  });

  it('reports nothing while the service window is open', () => {
    const gate = harness();

    gate.element.fire('pointermove', OPENING.x, OPENING.y);
    gate.setState('service-window-open');
    gate.element.fire('pointerdown', OPENING.x, OPENING.y);
    gate.element.fire('pointerup', OPENING.x, OPENING.y);

    // So a click cannot open a second window even if one reached the canvas,
    // which is what makes the service window's "gate busy" scenario hold at the
    // scene's own level rather than only behind the backdrop.
    expect(gate.clicks).toHaveLength(0);

    gate.pointer.dispose();
  });

  it('reports nothing for a click off the gate', () => {
    const { element, clicks, pointer } = harness();

    element.fire('pointerdown', EMPTY.x, EMPTY.y);
    element.fire('pointerup', EMPTY.x, EMPTY.y);

    expect(clicks).toHaveLength(0);

    pointer.dispose();
  });

  it('reports nothing for a release with no press before it', () => {
    const { element, clicks, pointer } = harness();

    // A pointer that went down outside the window and came up inside it.
    element.fire('pointerup', OPENING.x, OPENING.y);

    expect(clicks).toHaveLength(0);

    pointer.dispose();
  });

  it('forgets the press when the gesture is cancelled', () => {
    const { element, clicks, pointer } = harness();

    element.fire('pointerdown', OPENING.x, OPENING.y);
    element.fire('pointercancel', OPENING.x, OPENING.y);
    element.fire('pointerup', OPENING.x, OPENING.y);

    expect(clicks).toHaveLength(0);

    pointer.dispose();
  });
});

describe('giving the pointer up', () => {
  it('removes every listener it added', () => {
    const { element, pointer, hovers } = harness();

    expect(element.count()).toBe(5);

    pointer.dispose();

    expect(element.count()).toBe(0);
    // And nothing it left behind can still fire.
    element.fire('pointermove', OPENING.x, OPENING.y);
    expect(hovers).toEqual([]);
  });

  it('gives the cursor back, so a disposed scene leaves no pointer behind', () => {
    const { element, pointer } = harness();

    element.fire('pointermove', OPENING.x, OPENING.y);
    expect(element.style.cursor).toBe('pointer');

    pointer.dispose();

    expect(element.style.cursor).toBe('');
  });

  it('reads the state fresh rather than remembering it', () => {
    const state = vi.fn<() => GateState>(() => 'free');
    const element = surface();
    const pointer = createGatePointer({
      element,
      camera: startCamera(),
      state,
      size: () => ({ width: WIDTH, height: HEIGHT }),
      onHoverChange: () => undefined,
      onClick: () => undefined,
    });

    element.fire('pointermove', OPENING.x, OPENING.y);

    // The state lives with the page, not here, so a stale copy is impossible.
    expect(state).toHaveBeenCalled();

    pointer.dispose();
  });
});
