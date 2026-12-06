/**
 * The gate's arithmetic, pinned without a browser.
 *
 * `docs/visual-spec/03-torii-gate.md` lists what to prove here under "Tests
 * without a browser", and the reason is the same as for the grid: a
 * `WebGLRenderer` cannot be built under Vitest, so the only part of the gate a
 * test can reach is the part that never meets one. What the arithmetic decides
 * is checked here; what the GPU draws is checked by hand.
 *
 * Several of these are written so a **wrong sign or a doubled conversion**
 * fails rather than merely looks odd — the tilt's direction and the voxel
 * scaling especially, because both are invisible in a number and obvious on a
 * screen too late.
 */

import { describe, expect, it } from 'vitest';

import { TORII_GATE, type ToriiBox } from '../assets/torii';

import { HOVER_LIGHT_INTENSITY, VOXEL_SIZE } from './camera-limits';
import {
  CLICK_THRESHOLD_CSS_PIXELS,
  COLLIDER_CENTRE_UNITS,
  COLLIDER_SIZE_UNITS,
  GATE_STATES,
  PILLAR_CELLS_FROM_ORIGIN,
  PILLAR_CENTRES_UNITS,
  PILLAR_CENTRES_VOXELS,
  PORTAL_CENTRE_UNITS,
  PORTAL_FREE_COLOUR,
  PORTAL_HEIGHT_UNITS,
  PORTAL_HEIGHT_VOXELS,
  PORTAL_OPACITY,
  PORTAL_RENDER_ORDER,
  PORTAL_ROUND_RUNNING_COLOUR,
  PORTAL_SPEED,
  PORTAL_TIME_WRAP_SECONDS,
  PORTAL_WIDTH_UNITS,
  PORTAL_WIDTH_VOXELS,
  hoverEaseFactor,
  hoverLightTarget,
  isClickRelease,
  isGateState,
  placeBox,
  pointerToNdc,
  portalAlpha,
  portalColourHex,
  portalColourLinear,
  portalLight,
  portalRimDistance,
  portalTime,
  rotateAboutPivotX,
  type GateState,
} from './gate-maths';
import { CELL_VOXELS, GRID_RENDER_ORDER, PILLAR_OFFSET_VOXELS } from './grid-maths';

const TILTED = TORII_GATE.boxes.filter((box) => box.tiltX !== undefined);
const GLYPHS = TORII_GATE.boxes.filter((box) => box.role === 'glyph');

function firstBox(): ToriiBox {
  const box = TORII_GATE.boxes[0];
  expect(box).toBeDefined();

  return box as ToriiBox;
}

describe('the pillars stand on the grid', () => {
  it('centres them at ± 142 voxels, which is ± 22.72 units', () => {
    expect(PILLAR_CENTRES_VOXELS).toEqual([-142, 142]);
    expect(PILLAR_CENTRES_UNITS[0]).toBeCloseTo(-22.72, 10);
    expect(PILLAR_CENTRES_UNITS[1]).toBeCloseTo(22.72, 10);
  });

  it('takes the offset from the constant the grid draws its lines from', () => {
    // Not a coincidence and not a copy: the grid's cell is a third of this
    // offset, so a line runs through each pillar centre by construction. If
    // one moved without the other, this is where it would show.
    expect(PILLAR_CENTRES_VOXELS[1]).toBe(PILLAR_OFFSET_VOXELS);
    expect(PILLAR_CELLS_FROM_ORIGIN).toBe(3);
    expect(CELL_VOXELS * PILLAR_CELLS_FROM_ORIGIN).toBe(PILLAR_OFFSET_VOXELS);
  });

  it('agrees with where the data file puts the pillar boxes', () => {
    const pillars = TORII_GATE.boxes.filter((box) => box.role === 'primary');
    const centres = [...new Set(pillars.map((box) => box.position[0]))].sort((a, b) => a - b);

    expect(centres).toEqual([-142, 0, 142]);
  });
});

describe('placing a box', () => {
  it('puts the first box where the brief says, in units', () => {
    const box = firstBox();
    // The +x pillar: centre (142, 206, 0) voxels, 60 × 236 × 60.
    expect(box.position).toEqual([142, 206, 0]);

    const placed = placeBox(box);
    expect(placed.position.x).toBeCloseTo(22.72, 10);
    expect(placed.position.y).toBeCloseTo(32.96, 10);
    expect(placed.position.z).toBeCloseTo(0, 10);
    expect(placed.scale.x).toBeCloseTo(9.6, 10);
    expect(placed.scale.y).toBeCloseTo(37.76, 10);
    expect(placed.scale.z).toBeCloseTo(9.6, 10);
    expect(placed.rotationX).toBe(0);
  });

  it('scales by the voxel size exactly once', () => {
    const placed = placeBox(firstBox());

    // The mesh is a unit cube, so the scale *is* the size in units. Scaling
    // twice would give 1.536 for a 60-voxel pillar — a gate a tenth of its
    // size, which is the kind of mistake that reads as "the camera is wrong".
    expect(placed.scale.x).not.toBeCloseTo(60 * VOXEL_SIZE * VOXEL_SIZE, 6);
    expect(placed.scale.x / VOXEL_SIZE).toBeCloseTo(60, 10);
    expect(placed.position.x / VOXEL_SIZE).toBeCloseTo(142, 10);
  });

  it('leaves an untilted box unrotated', () => {
    const untilted = TORII_GATE.boxes.filter((box) => box.tiltX === undefined);

    expect(untilted).toHaveLength(TORII_GATE.boxes.length - TILTED.length);
    expect(untilted.every((box) => placeBox(box).rotationX === 0)).toBe(true);
  });

  it("places every box inside the gate's own bounding box", () => {
    const halfWidth = (TORII_GATE.boundingBox.max[0] - TORII_GATE.boundingBox.min[0]) / 2;

    // A cheap whole-of-data check that no placement is wildly off: everything
    // lands within the gate's own span, converted.
    for (const box of TORII_GATE.boxes) {
      const placed = placeBox(box);
      expect(Math.abs(placed.position.x)).toBeLessThanOrEqual(halfWidth * VOXEL_SIZE);
    }
  });
});

describe('the plaque tips forward', () => {
  it('tilts 51 boxes by −0.105 rad about (0, 352, 36)', () => {
    expect(TILTED).toHaveLength(51);

    for (const box of TILTED) {
      expect(box.tiltX?.angleRad).toBe(-0.105);
      expect(box.tiltX?.pivot).toEqual([0, 352, 36]);
      expect(placeBox(box).rotationX).toBe(-0.105);
    }
  });

  it('carries 49 glyph dots in a 7 × 7 grid at 8-voxel pitch', () => {
    expect(GLYPHS).toHaveLength(49);
    expect(GLYPHS.every((box) => box.tiltX !== undefined)).toBe(true);

    const xs = [...new Set(GLYPHS.map((box) => box.position[0]))].sort((a, b) => a - b);
    const ys = [...new Set(GLYPHS.map((box) => box.position[1]))].sort((a, b) => a - b);

    expect(xs).toEqual([-24, -16, -8, 0, 8, 16, 24]);
    expect(ys).toEqual([274, 282, 290, 298, 306, 314, 322]);
    // Seven by seven is 49 only if every pairing is present.
    expect(xs.length * ys.length).toBe(GLYPHS.length);
    for (const [index, x] of xs.entries()) {
      if (index > 0) {
        expect(x - (xs[index - 1] ?? 0)).toBe(8);
      }
    }
  });

  it("moves the plaque's lowest box toward +z, which catches a wrong sign", () => {
    const lowest = TILTED.reduce((low, box) => (box.position[1] < low.position[1] ? box : low));

    const before = lowest.position[2];
    const after = placeBox(lowest).position.z / VOXEL_SIZE;

    // The brief is explicit: the plaque is hinged at its top-back edge and
    // tips forward, toward the camera. A sign flip would move this box toward
    // −z instead, and no test of the angle alone would notice.
    expect(after).toBeGreaterThan(before);
    expect(after).toBeCloseTo(54.12, 2);
  });

  it('rotates about the pivot and not about the origin', () => {
    // A point at the pivot cannot move, whatever the angle.
    const fixed = rotateAboutPivotX(352, 36, 352, 36, -0.105);
    expect(fixed.y).toBeCloseTo(352, 10);
    expect(fixed.z).toBeCloseTo(36, 10);
  });
});

describe('the portal plane', () => {
  it('is 224 × 244 voxels centred at (0, 122, 0)', () => {
    expect(PORTAL_WIDTH_VOXELS).toBe(224);
    expect(PORTAL_HEIGHT_VOXELS).toBe(244);
    expect(PORTAL_WIDTH_UNITS).toBeCloseTo(35.84, 10);
    expect(PORTAL_HEIGHT_UNITS).toBeCloseTo(39.04, 10);
    expect(PORTAL_CENTRE_UNITS.x).toBe(0);
    expect(PORTAL_CENTRE_UNITS.y).toBeCloseTo(19.52, 10);
    expect(PORTAL_CENTRE_UNITS.z).toBe(0);
  });

  it('fills the opening exactly, from the floor up', () => {
    // Its bottom edge sits on the floor and its top at the nuki's underside,
    // which is what "224 wide × 244 clear" means in the data.
    expect(PORTAL_CENTRE_UNITS.y - PORTAL_HEIGHT_UNITS / 2).toBeCloseTo(0, 10);
    expect(PORTAL_HEIGHT_VOXELS).toBe(244);
  });

  it('is drawn after the grid', () => {
    expect(PORTAL_RENDER_ORDER).toBe(10);
    expect(PORTAL_RENDER_ORDER).toBeGreaterThan(GRID_RENDER_ORDER);
  });
});

describe("the portal's colour", () => {
  it('is #3ee07a free and #f5b041 while a round is running', () => {
    expect(PORTAL_FREE_COLOUR).toBe(0x3ee07a);
    expect(PORTAL_ROUND_RUNNING_COLOUR).toBe(0xf5b041);
    expect(portalColourHex('free')).toBe(0x3ee07a);
    expect(portalColourHex('round-running')).toBe(0xf5b041);
  });

  it("holds the brief's linear triples, computed rather than typed", () => {
    const free = portalColourLinear('free');
    expect(free.r).toBeCloseTo(0.04817, 5);
    expect(free.g).toBeCloseTo(0.7454, 4);
    expect(free.b).toBeCloseTo(0.19462, 5);

    const running = portalColourLinear('round-running');
    expect(running.r).toBeCloseTo(0.9131, 4);
    expect(running.g).toBeCloseTo(0.43415, 5);
    expect(running.b).toBeCloseTo(0.05286, 5);
  });

  it('picks between the two with nothing in between', () => {
    // Decision 4: it switches, it does not tween. Three states, two colours,
    // and no third colour reachable by any argument.
    const colours = new Set(GATE_STATES.map((state) => portalColourHex(state)));

    expect(colours.size).toBe(2);
    expect(isGateState('free')).toBe(true);
    expect(isGateState('round-running')).toBe(true);
    expect(isGateState('service-window-open')).toBe(true);
    expect(isGateState('idle')).toBe(false);
  });

  it('stays green while the service window is open, because amber means a round', () => {
    // Spec 03b decision 10, and the reason `game-scene`'s "Portal colour per
    // state" needed re-wording rather than extending: the window is a question
    // being asked, and a round has not started until a service is chosen. Only
    // a round is amber.
    expect(portalColourHex('service-window-open')).toBe(0x3ee07a);
    expect(portalColourHex('service-window-open')).toBe(portalColourHex('free'));
    expect(portalColourLinear('service-window-open')).toStrictEqual(portalColourLinear('free'));

    const amber = GATE_STATES.filter((state) => portalColourHex(state) === 0xf5b041);

    expect(amber).toStrictEqual(['round-running']);
  });

  it('refuses an unknown state rather than defaulting to free', () => {
    // A default here would show a running round as free, which is the one
    // thing the colour exists to tell apart.
    expect(() => portalColourHex('busy' as GateState)).toThrow(/no colour for state/);
    expect(() => portalColourLinear('' as GateState)).toThrow(/no colour for state/);
  });
});

describe("the portal's clock", () => {
  it('runs at 1.2 and returns to zero every 3600 seconds', () => {
    expect(PORTAL_SPEED).toBe(1.2);
    expect(PORTAL_TIME_WRAP_SECONDS).toBe(3600);

    expect(portalTime(0)).toBe(0);
    expect(portalTime(10)).toBeCloseTo(12, 10);
    expect(portalTime(1800)).toBeCloseTo(2160, 10);
  });

  it('jumps once, either side of an hour', () => {
    const before = portalTime(3599.9);
    const after = portalTime(3600.1);

    expect(before).toBeCloseTo(4319.88, 6);
    expect(after).toBeCloseTo(0.12, 6);
    // One jump, downward, and then it carries on exactly as it did in the
    // first hour.
    expect(after).toBeLessThan(before);
    expect(portalTime(3600 + 10)).toBeCloseTo(portalTime(10), 10);
    expect(portalTime(7200 + 10)).toBeCloseTo(portalTime(10), 10);
  });

  it('never goes backward inside an hour, and never goes negative', () => {
    let last = 0;
    for (let seconds = 0; seconds < 3600; seconds += 137) {
      const now = portalTime(seconds);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }

    expect(portalTime(-5)).toBe(0);
    expect(portalTime(Number.NaN)).toBe(0);
    expect(portalTime(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("the portal's flowing light", () => {
  it('is faint in the interior and bright along the rim', () => {
    // The brief's figure for the darkest interior is about 0.0375 alpha, which
    // is 0.75 × the 0.05 floor. Measured here at 0.041: the floor plus what
    // the far rim term still contributes in the middle of the wall.
    const middle = PORTAL_WIDTH_VOXELS / 2;
    let darkest = 1;
    let brightest = 0;
    for (let x = 40; x < PORTAL_WIDTH_VOXELS - 40; x += 1) {
      for (let y = 40; y < PORTAL_HEIGHT_VOXELS - 40; y += 1) {
        const alpha = portalAlpha(x, y, 0);
        darkest = Math.min(darkest, alpha);
        brightest = Math.max(brightest, alpha);
      }
    }

    expect(darkest).toBeGreaterThan(0.037);
    expect(darkest).toBeLessThan(0.05);
    // A bright fold reaches about 0.39 away from the rim; the 0.58 the brief
    // quotes is the ceiling of the fold terms, reached only where both layers
    // peak together on a bright streak.
    expect(brightest).toBeGreaterThan(0.3);
    expect(brightest).toBeLessThan(0.58);
    // Never zero anywhere: the wall is always on, from the first frame.
    expect(portalAlpha(middle, 1, 0)).toBeGreaterThan(0);
  });

  it('holds the rim at full brightness all the way up both pillars', () => {
    let lowest = 1;
    let full = 0;
    for (let y = 0; y <= PORTAL_HEIGHT_VOXELS; y += 1) {
      const alpha = portalAlpha(0, y, 0);
      lowest = Math.min(lowest, alpha);
      full += alpha === 1 ? 1 : 0;
    }

    // 0.9 is 0.75 × the rim's own 1.15 with nothing added; where a fold lands
    // on the rim it clamps at 1. Either way the rim never dims.
    expect(lowest).toBeGreaterThanOrEqual(0.9);
    expect(full).toBeGreaterThan(0);
    // And it is brighter than the interior beside it, which is what makes it
    // read as a rim rather than as an edge of the plane.
    expect(portalAlpha(0, 150, 0)).toBeGreaterThan(portalAlpha(60, 150, 0));
  });

  it('is brighter toward the beam than toward the floor', () => {
    // The vertical ramp, 0.45 at the floor to 1.0 at the beam. Averaged across
    // the width so a fold does not decide it.
    const rowAverage = (y: number): number => {
      let total = 0;
      for (let x = 40; x < PORTAL_WIDTH_VOXELS - 40; x += 1) {
        total += portalLight(x, y, 0);
      }

      return total / (PORTAL_WIDTH_VOXELS - 80);
    };

    expect(rowAverage(200)).toBeGreaterThan(rowAverage(60));
  });

  it('runs its rim along the pillars and the beam, and not the floor', () => {
    // The floor edge is absent on purpose: it is what lets the wall fade into
    // the grid instead of ending on a line.
    expect(portalRimDistance(0, 120)).toBe(0);
    expect(portalRimDistance(PORTAL_WIDTH_VOXELS, 120)).toBe(0);
    expect(portalRimDistance(112, PORTAL_HEIGHT_VOXELS)).toBe(0);
    // At the bottom edge the rim distance is the nearest *pillar*, not zero.
    expect(portalRimDistance(112, 0)).toBe(112);
  });

  it('keeps moving, and never pulses to nothing', () => {
    const point = [112, 150] as const;
    const samples = [0, 0.5, 1, 1.5, 2, 2.5, 3].map((t) =>
      portalLight(point[0], point[1], t * PORTAL_SPEED),
    );

    expect(new Set(samples).size).toBe(samples.length);
    expect(samples.every((value) => value > 0)).toBe(true);
  });

  it('scales the light into alpha by 0.75', () => {
    expect(PORTAL_OPACITY).toBe(0.75);

    const light = portalLight(112, 150, 0);
    expect(portalAlpha(112, 150, 0)).toBeCloseTo(Math.min(1, 0.75 * light), 10);
  });
});

describe("the hover light's switch", () => {
  it('asks for 2500 only while hovered and free', () => {
    expect(hoverLightTarget(true, 'free')).toBe(HOVER_LIGHT_INTENSITY);
    expect(hoverLightTarget(true, 'free')).toBe(2500);
    expect(hoverLightTarget(false, 'free')).toBe(0);
  });

  it('asks for nothing while a round is running, pointer or no pointer', () => {
    // Decision 5, and the reason it is a rule rather than the prototype's
    // quirk: a round starting under a resting pointer must turn the light off
    // without the pointer moving.
    expect(hoverLightTarget(true, 'round-running')).toBe(0);
    expect(hoverLightTarget(false, 'round-running')).toBe(0);
  });

  it('asks for nothing while the service window is open either', () => {
    // Spec 03b decision 14. The backdrop swallows every later pointer event, so
    // this is the case that cannot be reached any other way: the pointer is
    // already resting on the gate when the window opens, and no `pointermove`
    // follows to re-decide it.
    expect(hoverLightTarget(true, 'service-window-open')).toBe(0);
    expect(hoverLightTarget(false, 'service-window-open')).toBe(0);
  });

  it('asks for the light in exactly one of its three states', () => {
    // The failing direction, over the whole vocabulary rather than one state at
    // a time: a fourth state added later without thought would fail here.
    const lit = GATE_STATES.filter((state) => hoverLightTarget(true, state) > 0);

    expect(lit).toStrictEqual(['free']);
  });

  it('eases by min(1, dt × 8)', () => {
    expect(hoverEaseFactor(0.016)).toBeCloseTo(0.128, 10);
    expect(hoverEaseFactor(0.125)).toBeCloseTo(1, 10);
    // A long frame can reach the target but never pass it.
    expect(hoverEaseFactor(1)).toBe(1);
    expect(hoverEaseFactor(0)).toBe(0);
    expect(hoverEaseFactor(-1)).toBe(0);
    expect(hoverEaseFactor(Number.NaN)).toBe(0);
  });
});

describe('a click, told from a drag', () => {
  it('counts a release within 6 CSS pixels', () => {
    expect(CLICK_THRESHOLD_CSS_PIXELS).toBe(6);
    expect(isClickRelease(0, 0)).toBe(true);
    expect(isClickRelease(5, 0)).toBe(true);
    expect(isClickRelease(0, -5)).toBe(true);
    // Exactly six is within, which is what "within 6" says.
    expect(isClickRelease(6, 0)).toBe(true);
  });

  it('counts anything further as the drag it was', () => {
    expect(isClickRelease(7, 0)).toBe(false);
    expect(isClickRelease(0, 7)).toBe(false);
    // Measured as a distance, not per axis: 5 across and 5 down is 7.07 and a
    // drag, where clamping each axis would have called it a click.
    expect(isClickRelease(5, 5)).toBe(false);
  });

  it('is measured in CSS pixels, so a dense screen behaves the same', () => {
    // 5 across and 2 down is a click. The threshold is compared against CSS
    // pixels and nothing multiplies them by a device pixel ratio, so the same
    // hand movement is the same decision on every screen.
    expect(isClickRelease(5, 2)).toBe(true);

    // What it would cost to get this wrong: the same movement measured in
    // device pixels on a ratio-2 screen is 10 × 4, which is a drag. Every
    // click would be lost on a dense display.
    for (const ratio of [2, 3]) {
      expect(isClickRelease(5 * ratio, 2 * ratio)).toBe(false);
    }
  });
});

describe('the pointer in normalised device coordinates', () => {
  it('maps the centre to the origin', () => {
    const centre = pointerToNdc(720, 450, 1440, 900);

    // Compared as numbers rather than as an object: the y flip produces a
    // negative zero at the exact centre, which is the same point and a
    // different value.
    expect(centre.x).toBeCloseTo(0, 12);
    expect(centre.y).toBeCloseTo(0, 12);
  });

  it('maps the corners, flipping y', () => {
    // The DOM measures down from the top; the camera measures up.
    expect(pointerToNdc(0, 0, 1440, 900)).toEqual({ x: -1, y: 1 });
    expect(pointerToNdc(1440, 0, 1440, 900)).toEqual({ x: 1, y: 1 });
    expect(pointerToNdc(0, 900, 1440, 900)).toEqual({ x: -1, y: -1 });
    expect(pointerToNdc(1440, 900, 1440, 900)).toEqual({ x: 1, y: -1 });
  });

  it('answers the origin for a window with no size, rather than infinity', () => {
    expect(pointerToNdc(10, 10, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(pointerToNdc(10, 10, 1440, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('the collider', () => {
  it('is the whole gate: 504 × 420 voxels, 14 units deep, standing on the floor', () => {
    expect(COLLIDER_SIZE_UNITS.x).toBeCloseTo(80.64, 10);
    expect(COLLIDER_SIZE_UNITS.y).toBeCloseTo(67.2, 10);
    expect(COLLIDER_SIZE_UNITS.z).toBe(14);
    expect(COLLIDER_CENTRE_UNITS.x).toBe(0);
    expect(COLLIDER_CENTRE_UNITS.y).toBeCloseTo(33.6, 10);
    expect(COLLIDER_CENTRE_UNITS.z).toBe(0);
    // Standing on the floor, not floating above it or sunk into it.
    expect(COLLIDER_CENTRE_UNITS.y - COLLIDER_SIZE_UNITS.y / 2).toBeCloseTo(0, 10);
  });

  it('spans the beam, which is wider than the opening', () => {
    const span = TORII_GATE.boundingBox.max[0] - TORII_GATE.boundingBox.min[0];

    // 504 voxels is the top beam's span, taken from the data's own bounding
    // box — so the hit area is the gate and not the gap between the pillars.
    expect(COLLIDER_SIZE_UNITS.x / VOXEL_SIZE).toBeCloseTo(span, 10);
    expect(COLLIDER_SIZE_UNITS.x).toBeGreaterThan(PORTAL_WIDTH_UNITS);
  });

  it("reaches the height of the beam's upturned tips", () => {
    // 420 voxels, not the 552 of the antenna above it: the brief sizes the hit
    // area to the gate a player sees as the gate.
    expect(COLLIDER_SIZE_UNITS.y / VOXEL_SIZE).toBeCloseTo(420, 10);
    expect(
      TORII_GATE.boxes.filter((box) => box.position[1] + box.size[1] / 2 === 420),
    ).toHaveLength(2);
    expect(COLLIDER_SIZE_UNITS.y / VOXEL_SIZE).toBeLessThan(TORII_GATE.boundingBox.max[1]);
  });
});
