/**
 * The card's figures, and where it lands.
 *
 * The six placement cases are the brief's own, copied with their expected
 * answers rather than recomputed here — which is the point of them: they were
 * measured from the prototype, so they catch a rule that was implemented
 * plausibly and wrongly.
 */

import { describe, expect, it } from 'vitest';

import {
  AGENT_CARD_CSS_VARIABLES,
  BLINK_MS,
  CARD_ANCHOR_ABOVE_MARKER_VOXELS,
  CARD_WIDTH_PX,
  CHECKING_FLOOR_MS,
  clamp,
  ENTRANCE_MS,
  followFactor,
  FOLLOW_REFERENCE_MS,
  FOLLOW_RETAINED_PER_FRAME,
  placeCard,
  PLACEMENT_GAP_PX,
  PLACEMENT_MARGIN_PX,
  REFUSED_AFTER_MS,
  shouldSnap,
  SNAP_DISTANCE_PX,
  TAIL_INSET_PX,
  type AvoidRect,
} from './agent-card-maths';

const SIZE = { width: 300, height: 200 };
const VIEWPORT = { width: 1280, height: 720 };

/** On screen unless a case says otherwise. */
function at(x: number, y: number, onScreen = true) {
  return { x, y, onScreen };
}

describe('the figures the brief states', () => {
  it('holds the ones the card is drawn from', () => {
    expect(CARD_WIDTH_PX).toBe(300);
    expect(PLACEMENT_MARGIN_PX).toBe(16);
    expect(PLACEMENT_GAP_PX).toBe(14);
    expect(ENTRANCE_MS).toBe(180);
    expect(CHECKING_FLOOR_MS).toBe(1200);
    expect(REFUSED_AFTER_MS).toBe(1200);
    expect(SNAP_DISTANCE_PX).toBe(120);
    expect(TAIL_INSET_PX).toBe(12);
    expect(BLINK_MS).toBe(800);
  });

  it('puts the anchor 22 voxels above the quest marker', () => {
    // 82 voxels in the brief, of which this is the part that is the card's own
    // business; the marker's 60 belongs to the scene.
    expect(CARD_ANCHOR_ABOVE_MARKER_VOXELS).toBe(22);
  });

  it('offers every figure the stylesheet needs as a custom property', () => {
    for (const [name, value] of Object.entries(AGENT_CARD_CSS_VARIABLES)) {
      expect(name).toMatch(/^--vg-ac-[a-z-]+$/);
      expect(value).not.toBe('');
    }
  });
});

describe('the brief’s clamp', () => {
  it('keeps a value inside its range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('collapses to the low bound when the range is inverted', () => {
    // A viewport narrower than the card: `max(lo, hi)` is what stops this
    // returning a position to the left of the margin.
    expect(clamp(5, 16, 10)).toBe(16);
  });
});

describe('the six placement cases from the brief', () => {
  it('centres above with a tail: (640, 400)', () => {
    expect(placeCard(at(640, 400), SIZE, VIEWPORT)).toMatchObject({
      x: 490,
      y: 186,
      side: 'above',
      tailX: 150,
      pinned: false,
    });
  });

  it('drops below when there is no room above: (640, 100)', () => {
    expect(placeCard(at(640, 100), SIZE, VIEWPORT)).toMatchObject({
      y: 114,
      side: 'below',
      tailX: 150,
    });
  });

  it('loses its tail when pushed off the anchor by the right edge: (1270, 400)', () => {
    expect(placeCard(at(1270, 400), SIZE, VIEWPORT)).toMatchObject({ x: 964, tailX: null });
  });

  it('keeps a short tail at the left edge: (60, 400)', () => {
    expect(placeCard(at(60, 400), SIZE, VIEWPORT)).toMatchObject({ x: 16, tailX: 44 });
  });

  it('parks with no tail when the anchor is off screen: (2000, 300)', () => {
    expect(placeCard(at(2000, 300, false), SIZE, VIEWPORT)).toMatchObject({
      x: 964,
      y: 86,
      tailX: null,
      pinned: true,
    });
  });

  it('lifts above a panel, and drops the tail that would point at nothing', () => {
    const avoid: AvoidRect[] = [{ x: 16, y: 540, width: 830, height: 164 }];

    expect(placeCard(at(400, 700), SIZE, VIEWPORT, 16, 14, avoid)).toMatchObject({
      y: 324,
      tailX: null,
    });
  });
});

describe('the tail’s limits', () => {
  it('is dropped when it would sit within 12 px of an end', () => {
    // The anchor 11 px from the card's left edge: inside the inset, so no tail
    // rather than one hanging off the corner.
    const placement = placeCard(at(PLACEMENT_MARGIN_PX + 11, 400), SIZE, VIEWPORT);

    expect(placement.tailX).toBeNull();
  });

  it('is kept at exactly the inset', () => {
    const placement = placeCard(at(PLACEMENT_MARGIN_PX + TAIL_INSET_PX, 400), SIZE, VIEWPORT);

    expect(placement.tailX).toBe(TAIL_INSET_PX);
  });

  it('is never drawn while the anchor is off screen, however well placed', () => {
    const placement = placeCard(at(640, 400, false), SIZE, VIEWPORT);

    expect(placement).toMatchObject({ x: 490, tailX: null, pinned: true });
  });
});

describe('placement never leaves the viewport', () => {
  it.each([
    ['far above', at(640, -500)],
    ['far below', at(640, 2000)],
    ['far left', at(-900, 400)],
    ['far right', at(4000, 400)],
  ])('keeps the card inside every margin: %s', (_label, anchor) => {
    const placement = placeCard(anchor, SIZE, VIEWPORT);

    expect(placement.x).toBeGreaterThanOrEqual(PLACEMENT_MARGIN_PX);
    expect(placement.y).toBeGreaterThanOrEqual(PLACEMENT_MARGIN_PX);
    expect(placement.x + SIZE.width).toBeLessThanOrEqual(VIEWPORT.width - PLACEMENT_MARGIN_PX);
    expect(placement.y + SIZE.height).toBeLessThanOrEqual(VIEWPORT.height - PLACEMENT_MARGIN_PX);
  });

  it('collapses to the margin in a viewport narrower than the card', () => {
    const placement = placeCard(at(100, 400), SIZE, { width: 200, height: 720 });

    expect(placement.x).toBe(PLACEMENT_MARGIN_PX);
  });
});

describe('the follow easing feels the same at any refresh rate', () => {
  it('closes a quarter of the gap in one reference frame', () => {
    expect(followFactor(FOLLOW_REFERENCE_MS)).toBeCloseTo(1 - FOLLOW_RETAINED_PER_FRAME, 10);
  });

  it('closes the same share in the same time at 60 Hz and 120 Hz', () => {
    const gap = 100;

    // One 60 Hz frame.
    const slow = gap * (1 - followFactor(1000 / 60));

    // Two 120 Hz frames covering the same wall time.
    const step = followFactor(1000 / 120);
    const fast = gap * (1 - step) * (1 - step);

    expect(fast).toBeCloseTo(slow, 10);
  });

  it('closes nothing over a frame of no time, or of nonsense', () => {
    expect(followFactor(0)).toBe(0);
    expect(followFactor(-5)).toBe(0);
    expect(followFactor(Number.NaN)).toBe(0);
  });
});

describe('when the card jumps instead of easing', () => {
  const still: Parameters<typeof shouldSnap>[2] = {
    first: false,
    newCard: false,
    missingAnchor: false,
    sizeChanged: false,
    reducedMotion: false,
  };
  const here = { x: 100, y: 100 };

  it('eases a small move', () => {
    expect(shouldSnap(here, { x: 150, y: 100 }, still)).toBe(false);
  });

  it('jumps a move over 120 px', () => {
    expect(shouldSnap(here, { x: 100 + SNAP_DISTANCE_PX + 1, y: 100 }, still)).toBe(true);
  });

  it('eases a move of exactly 120 px', () => {
    expect(shouldSnap(here, { x: 100 + SNAP_DISTANCE_PX, y: 100 }, still)).toBe(false);
  });

  it.each(['first', 'newCard', 'missingAnchor', 'sizeChanged', 'reducedMotion'] as const)(
    'jumps whatever the distance when %s',
    (reason) => {
      expect(shouldSnap(here, { x: 101, y: 100 }, { ...still, [reason]: true })).toBe(true);
    },
  );
});
