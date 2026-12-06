/**
 * Every number the agent card is built from, and where it goes on screen, with
 * no DOM in sight.
 *
 * The same arrangement as `service-window-maths.ts`, for the same reason: the
 * figures live here, the tests read them from here, and the stylesheet receives
 * them as custom properties set from {@link AGENT_CARD_CSS_VARIABLES}, so the
 * CSS cannot drift from what the tests check. `agent-card.source.test.ts` is
 * the half that fails if the stylesheet types one of these figures itself.
 *
 * Colours are deliberately **not** here, exactly as they are not there: a
 * colour is judged against a screenshot in a browser, after a Display-P3 → sRGB
 * conversion, and not against a test.
 *
 * {@link placeCard} is the whole of the brief's placement rule, as plain
 * arithmetic over plain numbers. It never reads a camera, a canvas or an
 * element — the anchor arrives already projected into CSS pixels, which is what
 * lets all six of the brief's cases be checked without a browser.
 *
 * See `docs/visual-spec/07-agent-card.md`, "Values".
 */

/** The card's width, border-box. Its height comes from its content. */
export const CARD_WIDTH_PX = 300;

/** How far inside every edge of the viewport the card must stay. */
export const PLACEMENT_MARGIN_PX = 16;

/** The space between the anchor and the card's near edge. */
export const PLACEMENT_GAP_PX = 14;

/**
 * How far the target may move before the card jumps instead of easing.
 *
 * A robot crossing the screen, or a selection moving to another robot, is not
 * something to glide through — it reads as the card being dragged.
 */
export const SNAP_DISTANCE_PX = 120;

/** The tail may sit no closer than this to either end of the card. */
export const TAIL_INSET_PX = 12;

/**
 * How far the card may have drifted from the gap line and still show its tail.
 *
 * The tail points at the anchor, so it may only be drawn while the card is
 * actually beside it. Avoiding a panel moves the card away, and a tail left
 * behind would point at nothing — the brief's sixth placement case is exactly
 * that, and it expects no tail.
 */
export const TAIL_TOUCH_TOLERANCE_PX = 2;

/**
 * The follow easing: `k = 1 − 0.75^(dt / 16.67 ms)`.
 *
 * Time-based rather than per-frame, so the card closes the same share of the
 * gap in the same wall time at 60 Hz and at 120 Hz. The two constants are the
 * share **kept** each reference frame and the length of that frame.
 */
export const FOLLOW_RETAINED_PER_FRAME = 0.75;
export const FOLLOW_REFERENCE_MS = 16.67;

/** The entrance: opacity 0 → 1 over 180 ms. The transform belongs to the follow. */
export const ENTRANCE_MS = 180;

/**
 * The shortest time the checking state is shown, measured from the press.
 *
 * The real answer arrives at once, and a stranger's arrives faster still —
 * it is decided without the registry being asked at all. So how long a check
 * takes would otherwise hint at the answer before the answer. A floor, not a
 * fixed wait: an answer slower than this is shown as soon as it lands.
 */
export const CHECKING_FLOOR_MS = 1200;

/** How long after a failure the pill reads REFUSED. The game's existing timing. */
export const REFUSED_AFTER_MS = 1200;

/** The check rows fade and slide in over this, together rather than one by one. */
export const ROW_APPEAR_MS = 300;
export const ROW_APPEAR_SLIDE_PX = 6;

/** The checking row's dot blinks on this period, in hard steps rather than a fade. */
export const BLINK_MS = 800;

/** A button's hover and press. */
export const BUTTON_TRANSITION_MS = 120;

/**
 * How long an animation lasts under `prefers-reduced-motion: reduce`.
 *
 * 1 ms rather than 0, as the service window has it: the brief asks for 1 ms,
 * and a non-zero duration still fires a `transitionend`.
 */
export const REDUCED_MOTION_MS = 1;

/**
 * How far above the quest marker the card's anchor sits, in voxels.
 *
 * The brief gives both the height (82 voxels) and the offset (22 above the
 * marker). Only the offset is stated here: the marker's own height lives in the
 * scene, which is also the only layer that can project anything, so the
 * absolute height is derived there rather than typed twice.
 */
export const CARD_ANCHOR_ABOVE_MARKER_VOXELS = 22;

/** The figures the stylesheet reads, so it can hold none of them itself. */
export const AGENT_CARD_CSS_VARIABLES: Readonly<Record<string, string>> = Object.freeze({
  '--vg-ac-width': `${CARD_WIDTH_PX}px`,
  '--vg-ac-entrance-ms': `${ENTRANCE_MS}ms`,
  '--vg-ac-row-appear-ms': `${ROW_APPEAR_MS}ms`,
  '--vg-ac-row-slide': `${ROW_APPEAR_SLIDE_PX}px`,
  '--vg-ac-blink-ms': `${BLINK_MS}ms`,
  '--vg-ac-button-ms': `${BUTTON_TRANSITION_MS}ms`,
  '--vg-ac-reduced-motion-ms': `${REDUCED_MOTION_MS}ms`,
});

// `TAIL_INSET_PX` is deliberately **not** above. It decides whether a tail is
// drawn at all, which is `placeCard`'s business and never the stylesheet's —
// the CSS only needs the tail's own 12 × 12 size, which is a different figure
// that happens to share a number. The source test caught it being exported
// here and never used, which is exactly what that assertion is for.

/**
 * The brief's clamp, including its unusual upper bound.
 *
 * `clamp(v, lo, hi) = min(max(v, lo), max(lo, hi))` — the second `max` is what
 * makes a viewport narrower than the card collapse to `lo` rather than invert.
 * Written as the brief writes it rather than as the obvious two-argument clamp,
 * because the difference only shows in the case that matters.
 */
export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), Math.max(lo, hi));
}

/** Where the card's anchor is, in CSS pixels, and whether it is in view at all. */
export interface CardAnchor {
  readonly x: number;
  readonly y: number;
  /** False when the robot is behind the camera or not drawn. */
  readonly onScreen: boolean;
}

export interface CardSize {
  readonly width: number;
  readonly height: number;
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** A panel the card must keep out of, in CSS pixels. */
export interface AvoidRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type CardSide = 'above' | 'below';

export interface CardPlacement {
  readonly x: number;
  readonly y: number;
  readonly side: CardSide;
  /**
   * Where the tail sits along the card's top or bottom edge, or `null` when no
   * tail is drawn at all.
   */
  readonly tailX: number | null;
  /** True when the anchor is not in view, so the card is parked at an edge. */
  readonly pinned: boolean;
}

function overlaps(x: number, y: number, size: CardSize, rect: AvoidRect, margin: number): boolean {
  const grownLeft = rect.x - margin;
  const grownTop = rect.y - margin;
  const grownRight = rect.x + rect.width + margin;
  const grownBottom = rect.y + rect.height + margin;

  return (
    x < grownRight && x + size.width > grownLeft && y < grownBottom && y + size.height > grownTop
  );
}

/**
 * Where the card goes, by the brief's eight steps in their order.
 *
 * The order is the rule rather than an implementation detail: the anchor is
 * clamped into the viewport *before* a side is chosen, so an off-screen robot
 * parks the card at the nearest edge instead of placing it outside; the avoid
 * rectangles are applied *after* a side is chosen, so dodging a panel moves the
 * card without flipping it; and the final clamp runs last, so nothing any
 * earlier step did can leave the card hanging over an edge.
 */
export function placeCard(
  anchor: CardAnchor,
  size: CardSize,
  viewport: Viewport,
  margin: number = PLACEMENT_MARGIN_PX,
  gap: number = PLACEMENT_GAP_PX,
  avoid: readonly AvoidRect[] = [],
): CardPlacement {
  // 1. On screen, and inside the viewport's own bounds.
  const inside =
    anchor.onScreen &&
    anchor.x >= 0 &&
    anchor.x <= viewport.width &&
    anchor.y >= 0 &&
    anchor.y <= viewport.height;

  // 2. The anchor, pulled inside the margins.
  const ax = clamp(anchor.x, margin, viewport.width - margin);
  const ay = clamp(anchor.y, margin, viewport.height - margin);

  // 3. Above by preference; below when there is no room above.
  const above = ay - gap - size.height;
  const side: CardSide = above < margin ? 'below' : 'above';
  let y = side === 'above' ? above : ay + gap;

  // 4. Centred on the anchor, inside the horizontal margins.
  let x = clamp(ax - size.width / 2, margin, viewport.width - margin - size.width);

  // 5. Each panel in turn: lift above it if there is room, else go round it.
  for (const rect of avoid) {
    if (!overlaps(x, y, size, rect, margin)) {
      continue;
    }

    const aboveRect = rect.y - margin - size.height;
    if (aboveRect >= margin) {
      y = Math.min(y, aboveRect);
      continue;
    }

    const toTheRight = rect.x + rect.width + margin;
    x =
      toTheRight + size.width <= viewport.width - margin
        ? toTheRight
        : Math.max(margin, rect.x - margin - size.width);
  }

  // 6. Last word: inside every margin, whatever the steps above decided.
  x = clamp(x, margin, viewport.width - margin - size.width);
  y = clamp(y, margin, viewport.height - margin - size.height);

  // 7. A tail only while the card is really beside its anchor.
  const gapLine = side === 'above' ? ay - gap : ay + gap;
  const nearEdge = side === 'above' ? y + size.height : y;
  const touching = Math.abs(nearEdge - gapLine) <= TAIL_TOUCH_TOLERANCE_PX;
  const t = ax - x;
  const tailX =
    inside && touching && t >= TAIL_INSET_PX && t <= size.width - TAIL_INSET_PX ? t : null;

  // 8.
  return Object.freeze({ x, y, side, tailX, pinned: !inside });
}

/**
 * The share of the remaining gap the card closes over `dt`.
 *
 * `1 − 0.75^(dt / 16.67)`. At the reference frame length this is 0.25, and over
 * two such frames it is the same as applying 0.25 twice — which is the property
 * that makes 60 Hz and 120 Hz feel identical, and is what the test asserts.
 *
 * A non-positive or non-finite `dt` closes nothing rather than throwing: a
 * frame can report 0 ms, and a stalled tab can report nonsense.
 */
export function followFactor(dtMs: number): number {
  if (!Number.isFinite(dtMs) || dtMs <= 0) {
    return 0;
  }
  return 1 - Math.pow(FOLLOW_RETAINED_PER_FRAME, dtMs / FOLLOW_REFERENCE_MS);
}

/** Why a placement is taken at once rather than eased towards. */
export interface SnapReasons {
  /** Nothing has been placed yet, so there is no position to ease from. */
  readonly first: boolean;
  /** The card has moved to another agent. */
  readonly newCard: boolean;
  /** The anchor is gone, so the card is hidden rather than eased anywhere. */
  readonly missingAnchor: boolean;
  /** The card's own size changed, which moves its target without the robot moving. */
  readonly sizeChanged: boolean;
  readonly reducedMotion: boolean;
}

/**
 * Whether this frame jumps to the target instead of easing towards it.
 *
 * Every reason is a case where easing would draw the card travelling across
 * something it was never beside.
 */
export function shouldSnap(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  reasons: SnapReasons,
): boolean {
  if (
    reasons.first ||
    reasons.newCard ||
    reasons.missingAnchor ||
    reasons.sizeChanged ||
    reasons.reducedMotion
  ) {
    return true;
  }

  return Math.hypot(to.x - from.x, to.y - from.y) > SNAP_DISTANCE_PX;
}
