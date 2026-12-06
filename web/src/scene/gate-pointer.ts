/**
 * Hover and click over the whole gate.
 *
 * Decision 3 of `docs/visual-spec/03-torii-gate.md`: the hit area is the gate,
 * not only the opening — a bigger target for newcomers — and it is a **box
 * test**, not an invisible mesh. Nothing is added to the scene, so nothing can
 * accidentally be drawn, picked by something else, or disposed wrongly. The box
 * is built from `gate-maths.ts` and the arithmetic that decides a hit from a
 * miss, a click from a drag, lives there too, where a test can reach it without
 * a camera or a DOM.
 *
 * Two listeners share the canvas with `OrbitControls`, and that was checked
 * against the installed three 0.187 rather than assumed. The controls register
 * `pointerdown` on the canvas and put `pointermove` and `pointerup` on
 * `ownerDocument` only while a drag is live; they call `preventDefault()` on
 * key, wheel and context-menu events and **never** on a pointer event, and they
 * call `stopPropagation()` nowhere. So a second listener on the same canvas
 * sees every event. Their `setPointerCapture` retargets later events to that
 * same canvas, which is why `pointerup` is listened for there.
 *
 * The cursor needs one care, recorded here because it is version-sensitive:
 * `OrbitControls` writes `domElement.style.cursor` only when its `cursorStyle`
 * is `'grab'`, and the default is `'auto'`. So `cursor = 'pointer'` survives
 * **provided nothing ever sets `controls.cursorStyle`** — which
 * `game-scene.source.test.ts` guards.
 */

import { Box3, Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';

import {
  COLLIDER_CENTRE_UNITS,
  COLLIDER_SIZE_UNITS,
  isClickRelease,
  pointerToNdc,
  type GateState,
} from './gate-maths';

/**
 * The collider: a box that is never drawn and never added to anything.
 *
 * Built fresh per call so a caller cannot mutate the one everybody else tests
 * against.
 */
export function createGateCollider(): Box3 {
  return new Box3().setFromCenterAndSize(
    new Vector3(COLLIDER_CENTRE_UNITS.x, COLLIDER_CENTRE_UNITS.y, COLLIDER_CENTRE_UNITS.z),
    new Vector3(COLLIDER_SIZE_UNITS.x, COLLIDER_SIZE_UNITS.y, COLLIDER_SIZE_UNITS.z),
  );
}

/** Whether a ray from the camera through that point on screen meets the gate. */
export function rayHitsGate(
  camera: PerspectiveCamera,
  ndcX: number,
  ndcY: number,
  collider: Box3,
): boolean {
  const caster = new Raycaster();
  caster.setFromCamera(new Vector2(ndcX, ndcY), camera);

  return caster.ray.intersectsBox(collider);
}

/**
 * How far from the camera a ray meets the gate, or `null` for a miss.
 *
 * The same test as {@link rayHitsGate} with the distance kept, so the gate can
 * be compared with something drawn in front of it rather than merely beaten by
 * it.
 */
export function gateHitDistance(
  camera: PerspectiveCamera,
  ndcX: number,
  ndcY: number,
  collider: Box3,
): number | null {
  const caster = new Raycaster();
  caster.setFromCamera(new Vector2(ndcX, ndcY), camera);

  const point = caster.ray.intersectBox(collider, new Vector3());

  if (point === null) return null;

  return caster.ray.origin.distanceTo(point);
}

/**
 * The part of a pointer event this needs: where it is inside the element, in
 * CSS pixels.
 *
 * Named rather than taking a whole `PointerEvent` so the listeners can be
 * driven by a test without a DOM — which is the only way the hover and click
 * rules get tested at all, since the canvas they really live on belongs to a
 * renderer that cannot be built under Vitest.
 */
export interface GatePointerPlace {
  readonly offsetX: number;
  readonly offsetY: number;
}

/**
 * The element, as this module uses it: somewhere to listen and a cursor to set.
 *
 * A real canvas satisfies it. So does a stub, which is the point.
 */
export interface PointerSurface {
  addEventListener(type: string, listener: (event: GatePointerPlace) => void): void;
  removeEventListener(type: string, listener: (event: GatePointerPlace) => void): void;
  readonly style: { cursor: string };
}

/**
 * Something selectable drawn in front of the gate, and how far away it is.
 *
 * The distance is what decides, rather than the mere fact of a hit: "a robot
 * standing in front of the gate receives the pointer before the gate behind
 * it" is a statement about which is nearer, and the agents' slots being in
 * front of the portal is a fact about this scene rather than a rule the
 * arbitration should assume.
 */
export interface ForegroundHit {
  readonly id: string;
  /** Units from the camera to the hit, so the nearer of two can win. */
  readonly distance: number;
}

/**
 * Whatever is drawn in front of the gate and can be picked.
 *
 * Deliberately not "the agents": this module arbitrates a pointer over a
 * canvas and knows nothing about what a round is or what an agent is. The
 * robots satisfy this; so does a stub.
 */
export interface Foreground {
  pick(ndcX: number, ndcY: number): ForegroundHit | null;
}

/** What the pointer needs from the page, so neither a canvas nor a camera is assumed. */
export interface GatePointerPorts {
  /** The element the controls are on. Listeners go here, and the cursor too. */
  readonly element: PointerSurface;
  /** The camera the ray starts from. */
  readonly camera: PerspectiveCamera;
  /** Which state the gate is in, read fresh — never remembered here. */
  state(): GateState;
  /** The size of the element in CSS pixels. */
  size(): { readonly width: number; readonly height: number };
  /** Called when the pointer moves onto or off the gate while it is free. */
  onHoverChange(hovered: boolean): void;
  /** Called once per click on a free gate. */
  onClick(): void;
  /**
   * Anything selectable in front of the gate, read fresh. Absent while nothing
   * stands there, which is every scene the gate had to itself.
   */
  foreground?: () => Foreground | null;
  /** Called when the pointer moves onto or off such a thing. */
  onForegroundHoverChange?: (id: string | null) => void;
  /** Called once per click on one. */
  onForegroundClick?: (id: string) => void;
}

export interface GatePointer {
  /**
   * Re-decide the hover from where the pointer last was.
   *
   * Decision 5: the gate becoming busy under a resting pointer has to turn the
   * light and the cursor off **without the pointer moving**, so the state's
   * owner calls this when the state changes.
   */
  refresh(): void;
  dispose(): void;
}

export function createGatePointer(ports: GatePointerPorts): GatePointer {
  const collider = createGateCollider();

  /** Where the pointer last was, in CSS pixels inside the element. */
  let last: { readonly x: number; readonly y: number } | null = null;
  /** Where a press went down, or null if no button is down. */
  let pressedAt: { readonly x: number; readonly y: number } | null = null;
  let hovering = false;
  /** Which selectable thing in front is under the pointer, if any. */
  let foregroundHovered: string | null = null;

  /**
   * What the pointer is over: the nearer of the gate and anything drawn in
   * front of it. One decision, made once, so hover and click can never
   * disagree about who won.
   */
  function targetAt(x: number, y: number): { gate: boolean; foreground: string | null } {
    const { width, height } = ports.size();
    const ndc = pointerToNdc(x, y, width, height);

    const front = ports.foreground?.()?.pick(ndc.x, ndc.y) ?? null;
    const gateDistance = gateHitDistance(ports.camera, ndc.x, ndc.y, collider);

    if (front === null) {
      return { gate: gateDistance !== null, foreground: null };
    }

    // A miss on the gate leaves the thing in front holding the pointer on its
    // own; a hit on both goes to whichever is nearer the camera.
    if (gateDistance === null || front.distance <= gateDistance) {
      return { gate: false, foreground: front.id };
    }

    return { gate: true, foreground: null };
  }

  /**
   * One cursor, decided from both answers at once.
   *
   * The gate's hover light and a robot's pointer cursor are separate
   * behaviours that share one `style.cursor`, so each writing its own would
   * let the later call undo the earlier one — moving from the gate onto a
   * robot would set `pointer` and then immediately clear it. The cursor is
   * therefore derived here, after both have been decided, and nowhere else.
   */
  function applyCursor(): void {
    ports.element.style.cursor = hovering || foregroundHovered !== null ? 'pointer' : '';
  }

  function applyHover(next: boolean): void {
    if (next === hovering) {
      return;
    }

    hovering = next;
    ports.onHoverChange(next);
  }

  /** A pointer cursor, and no highlight on the thing itself (decision 6). */
  function applyForegroundHover(next: string | null): void {
    if (next === foregroundHovered) {
      return;
    }

    foregroundHovered = next;
    ports.onForegroundHoverChange?.(next);
  }

  function decide(): void {
    if (last === null) {
      applyForegroundHover(null);
      applyHover(false);
      applyCursor();
      return;
    }

    const target = targetAt(last.x, last.y);

    // The thing in front first: a robot under the pointer takes it whatever
    // the gate is doing, and a busy gate does not stop a robot being hovered.
    applyForegroundHover(target.foreground);
    applyHover(ports.state() === 'free' && target.gate);
    applyCursor();
  }

  const onPointerMove = (event: GatePointerPlace): void => {
    last = { x: event.offsetX, y: event.offsetY };
    decide();
  };

  const onPointerDown = (event: GatePointerPlace): void => {
    pressedAt = { x: event.offsetX, y: event.offsetY };
    last = pressedAt;
    decide();
  };

  const onPointerUp = (event: GatePointerPlace): void => {
    const pressed = pressedAt;
    pressedAt = null;
    last = { x: event.offsetX, y: event.offsetY };
    decide();

    if (pressed === null) {
      return;
    }

    // A release further than the threshold was a drag, and a drag is the
    // camera's: the threshold suppresses the **click**, never the orbit.
    if (!isClickRelease(event.offsetX - pressed.x, event.offsetY - pressed.y)) {
      return;
    }

    const target = targetAt(event.offsetX, event.offsetY);

    // Something in front of the gate takes the click, and takes it whatever
    // the gate's state is: an agent is selectable during a round, which is
    // exactly when the gate is busy.
    if (target.foreground !== null) {
      ports.onForegroundClick?.(target.foreground);
      return;
    }

    // A busy gate reports nothing at all. The "gate is busy" message belongs
    // to a later change.
    if (ports.state() !== 'free') {
      return;
    }

    if (target.gate) {
      ports.onClick();
    }
  };

  const onPointerLeave = (): void => {
    last = null;
    pressedAt = null;
    decide();
  };

  ports.element.addEventListener('pointermove', onPointerMove);
  ports.element.addEventListener('pointerdown', onPointerDown);
  ports.element.addEventListener('pointerup', onPointerUp);
  ports.element.addEventListener('pointerleave', onPointerLeave);
  // A cancelled pointer — a gesture taken over by the browser — is a release
  // that is not a click, and must not leave the gate lit.
  ports.element.addEventListener('pointercancel', onPointerLeave);

  return {
    refresh: decide,

    dispose(): void {
      ports.element.removeEventListener('pointermove', onPointerMove);
      ports.element.removeEventListener('pointerdown', onPointerDown);
      ports.element.removeEventListener('pointerup', onPointerUp);
      ports.element.removeEventListener('pointerleave', onPointerLeave);
      ports.element.removeEventListener('pointercancel', onPointerLeave);
      // The cursor is given back, so a disposed scene cannot leave the page
      // pointing at nothing.
      ports.element.style.cursor = '';
    },
  };
}
