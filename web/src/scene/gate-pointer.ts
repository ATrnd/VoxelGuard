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

  function overGate(x: number, y: number): boolean {
    const { width, height } = ports.size();
    const ndc = pointerToNdc(x, y, width, height);

    return rayHitsGate(ports.camera, ndc.x, ndc.y, collider);
  }

  function applyHover(next: boolean): void {
    if (next === hovering) {
      return;
    }

    hovering = next;
    // The cursor and the light move together, by the same rule: over the gate
    // and the gate free.
    ports.element.style.cursor = next ? 'pointer' : '';
    ports.onHoverChange(next);
  }

  function decide(): void {
    if (last === null) {
      applyHover(false);
      return;
    }

    applyHover(ports.state() === 'free' && overGate(last.x, last.y));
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

    // A busy gate reports nothing at all. The "gate is busy" message belongs
    // to a later change.
    if (ports.state() !== 'free') {
      return;
    }

    if (overGate(event.offsetX, event.offsetY)) {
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
