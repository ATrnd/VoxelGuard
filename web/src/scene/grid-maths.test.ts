/**
 * The grid's arithmetic, probed in the failing direction.
 *
 * Expected numbers come from `docs/visual-spec/02-grid.md` rather than from
 * running the code and writing down what came out. Where that was not
 * possible — the wobble's bump count — the test says so and explains what it
 * pins instead.
 */

import { describe, expect, it } from 'vitest';

import { VOXEL_SIZE } from './camera-limits';
import {
  BRIGHTNESS,
  CELL_UNITS,
  CELL_VOXELS,
  type CellsPerPixel,
  EDGE_RADIUS_VOXELS,
  EDGE_SOFTNESS_VOXELS,
  HALO_STRENGTH,
  HALO_WIDTH_CELLS,
  LINE_COLOUR,
  LINE_WIDTH_CELLS,
  MAX_EDGE_RADIUS_VOXELS,
  MIN_EDGE_RADIUS_VOXELS,
  PEAK_INTENSITY,
  PILLAR_OFFSET_UNITS,
  PILLAR_OFFSET_VOXELS,
  PLANE_SIDE_UNITS,
  POOL_FLOOR,
  POOL_VOXELS,
  edgeFade,
  edgeRadius,
  glowPool,
  gridHalo,
  gridIntensity,
  gridLines,
  isPastTheEdge,
  lineColourLinear,
  noise,
  screenColourOver,
} from './grid-maths';

/** A camera close enough that a line is many pixels wide. */
const CLOSE: CellsPerPixel = { x: 0.0005, y: 0.0005 };
/** Far enough that a cell is smaller than a pixel — where moiré would start. */
const BEYOND_A_PIXEL: CellsPerPixel = { x: 2, y: 2 };

const BACKGROUND = 0x14171f;

describe('the scale', () => {
  it('puts lines through both pillar centres, because the cell is a third of the offset', () => {
    // The brief's reason for 47⅓ voxels. Derived, so it cannot drift: three
    // cells from the origin is exactly a pillar.
    expect(CELL_VOXELS * 3).toBe(PILLAR_OFFSET_VOXELS);
    expect(CELL_VOXELS).toBeCloseTo(47.3333, 4);
    expect(PILLAR_OFFSET_UNITS).toBeCloseTo(22.72, 6);
  });

  it("is the brief's sizes in scene units", () => {
    expect(CELL_UNITS).toBeCloseTo(7.573, 3);
    expect(PLANE_SIDE_UNITS).toBeCloseTo(380.16, 6);
    expect(VOXEL_SIZE).toBe(0.16);
  });

  it('makes a line this fraction of a cell', () => {
    // 1.55 / 47.3333 = 0.032746, which is the brief's own rounding of it.
    expect(LINE_WIDTH_CELLS).toBeCloseTo(0.032746, 6);
    // The halo is five times that, exactly — asserted as the relationship
    // rather than against five times a rounded figure, which is not the same
    // number and does not survive six decimal places.
    expect(HALO_WIDTH_CELLS).toBe(LINE_WIDTH_CELLS * 5);
    expect(HALO_WIDTH_CELLS).toBeCloseTo(0.16373, 5);
  });

  it('derives the plane from the fade radius rather than from a typed number', () => {
    // size = 2 × radius × 1.35. If the radius ever moves, the plane follows,
    // so the fade can never reach a hard edge.
    expect(PLANE_SIDE_UNITS).toBeCloseTo(2 * EDGE_RADIUS_VOXELS * 1.35 * VOXEL_SIZE, 9);
  });
});

describe('the lines', () => {
  it('is at full strength at a line centre', () => {
    expect(gridLines(0, 0.5, LINE_WIDTH_CELLS, CLOSE)).toBeCloseTo(1, 6);
    expect(gridLines(3, 0.5, LINE_WIDTH_CELLS, CLOSE)).toBeCloseTo(1, 6);
  });

  it('is nothing half a cell away from any line', () => {
    expect(gridLines(0.5, 0.5, LINE_WIDTH_CELLS, CLOSE)).toBe(0);
    expect(gridLines(7.5, 12.5, LINE_WIDTH_CELLS, CLOSE)).toBe(0);
  });

  it('does not read a crossing as twice as bright', () => {
    const crossing = gridLines(0, 0, LINE_WIDTH_CELLS, CLOSE);

    // x + y − x·y, so two full lines make one, not two.
    expect(crossing).toBeCloseTo(1, 6);
    expect(crossing).toBeLessThanOrEqual(1);
  });

  it("turns into the cell's average brightness once a cell is under a pixel", () => {
    // This is the moiré guard, and the failing direction is the one that
    // matters: past one cell per pixel there must be no line left to alias.
    const haze = gridLines(0.5, 0.5, LINE_WIDTH_CELLS, BEYOND_A_PIXEL);
    const onALine = gridLines(0, 0, LINE_WIDTH_CELLS, BEYOND_A_PIXEL);

    // Same faint value whether or not a line is nominally there.
    expect(haze).toBeCloseTo(onALine, 6);
    expect(haze).toBeCloseTo(LINE_WIDTH_CELLS * 2 - LINE_WIDTH_CELLS ** 2, 6);
  });

  it('never goes dark where a thin line would otherwise vanish', () => {
    // A sub-pixel line is drawn a pixel wide and faded by coverage, so it
    // stays visible instead of flickering out.
    for (const cells of [0.01, 0.05, 0.2, 0.49]) {
      const atCentre = gridLines(0, 0.5, LINE_WIDTH_CELLS, { x: cells, y: cells });

      expect(atCentre).toBeGreaterThan(0);
      expect(atCentre).toBeLessThanOrEqual(1);
    }
  });
});

describe('the halo', () => {
  it('is at full strength beside a line and nothing far from one', () => {
    expect(gridHalo(0, 0.5, HALO_WIDTH_CELLS, CLOSE)).toBeCloseTo(1, 6);
    expect(gridHalo(0.5, 0.5, HALO_WIDTH_CELLS, CLOSE)).toBe(0);
  });

  it('reaches further than the line it sits beside', () => {
    // Five times the line width, so there is a soft glow either side.
    const justOutsideTheLine = LINE_WIDTH_CELLS * 1.5;

    expect(gridLines(justOutsideTheLine, 0.5, LINE_WIDTH_CELLS, CLOSE)).toBe(0);
    expect(gridHalo(justOutsideTheLine, 0.5, HALO_WIDTH_CELLS, CLOSE)).toBeGreaterThan(0);
  });

  it('falls off quadratically rather than linearly', () => {
    // `g` runs at twice the offset — it is 0 on a line and 1 half a cell away
    // — so the halo reaches zero at half its width, and a quarter of its
    // width out is where `f` is a half.
    const quarterWay = gridHalo(HALO_WIDTH_CELLS / 8, 0.5, HALO_WIDTH_CELLS, CLOSE);
    const halfWay = gridHalo(HALO_WIDTH_CELLS / 4, 0.5, HALO_WIDTH_CELLS, CLOSE);

    expect(quarterWay).toBeCloseTo(0.5625, 6);
    expect(halfWay).toBeCloseTo(0.25, 6);
    // f² with f halved is a quarter, not a half.
    expect(halfWay / quarterWay).toBeCloseTo(0.25 / 0.5625, 6);
  });

  it('is gone half its own width from the line', () => {
    expect(gridHalo(HALO_WIDTH_CELLS / 2, 0.5, HALO_WIDTH_CELLS, CLOSE)).toBe(0);
  });
});

describe('the glow pool', () => {
  it('is full at the gate centre', () => {
    expect(glowPool(0)).toBe(1);
  });

  it('falls to the pool floor far out, and never below it', () => {
    // 0.3 + 0.7·e^(−1) at the pool's own width.
    expect(glowPool(POOL_VOXELS)).toBeCloseTo(0.5575, 4);
    expect(glowPool(EDGE_RADIUS_VOXELS)).toBeCloseTo(0.3087, 4);

    for (const d of [0, 100, POOL_VOXELS, EDGE_RADIUS_VOXELS, 10_000]) {
      expect(glowPool(d)).toBeGreaterThanOrEqual(POOL_FLOOR);
      expect(glowPool(d)).toBeLessThanOrEqual(1);
    }
  });

  it('makes the centre brighter than the rim, which is the point', () => {
    expect(glowPool(0)).toBeGreaterThan(glowPool(POOL_VOXELS));
    expect(glowPool(POOL_VOXELS)).toBeGreaterThan(glowPool(EDGE_RADIUS_VOXELS));
  });
});

describe('the wavy edge', () => {
  it('stays inside the range the wobble allows', () => {
    // 880 × (1 ± 0.225) = 682 … 1078 voxels.
    expect(MIN_EDGE_RADIUS_VOXELS).toBeCloseTo(682, 0);
    expect(MAX_EDGE_RADIUS_VOXELS).toBeCloseTo(1078, 0);

    for (let i = 0; i < 720; i += 1) {
      const angle = (i / 720) * 2 * Math.PI;
      const radius = edgeRadius(Math.cos(angle), Math.sin(angle));

      expect(radius).toBeGreaterThanOrEqual(MIN_EDGE_RADIUS_VOXELS);
      expect(radius).toBeLessThanOrEqual(MAX_EDGE_RADIUS_VOXELS);
    }
  });

  it('closes on itself, so the rim has no seam', () => {
    // The noise is a function of direction only, sampled on a circle.
    expect(edgeRadius(1, 0)).toBe(edgeRadius(Math.cos(2 * Math.PI), Math.sin(2 * Math.PI)));
  });

  it('is uneven rather than round', () => {
    const radii = Array.from({ length: 720 }, (_, i) => {
      const angle = (i / 720) * 2 * Math.PI;
      return edgeRadius(Math.cos(angle), Math.sin(angle));
    });

    // A flat noise would give a perfect circle, which is edge type A — the
    // one decision 4 says not to build.
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(100);
  });

  it('makes a few broad lobes, not a fine ripple', () => {
    // The brief's prose says "about 10 bumps around the circle"; its own
    // formula gives four, stable at every sampling density from 360 to 7200,
    // and `02-grid-top-down.png` shows a few broad lobes rather than ten
    // ripples. The formula and the screenshot agree, so the formula is built
    // and this pins what it does. See the change's proposal.
    const radii = Array.from({ length: 720 }, (_, i) => {
      const angle = (i / 720) * 2 * Math.PI;
      return edgeRadius(Math.cos(angle), Math.sin(angle));
    });

    let lobes = 0;
    for (let i = 0; i < radii.length; i += 1) {
      const previous = radii[(i - 1 + radii.length) % radii.length] ?? 0;
      const current = radii[i] ?? 0;
      const next = radii[(i + 1) % radii.length] ?? 0;
      if (current > previous && current >= next) {
        lobes += 1;
      }
    }

    expect(lobes).toBe(4);
  });

  it('fades over the softness band and is gone at the radius', () => {
    const radius = 880;

    expect(edgeFade(radius - EDGE_SOFTNESS_VOXELS, radius)).toBe(1);
    expect(edgeFade(0, radius)).toBe(1);
    expect(edgeFade(radius, radius)).toBe(0);
    expect(edgeFade(radius + 1, radius)).toBe(0);
    // Smoothstep's midpoint sits halfway across the band.
    expect(edgeFade(radius - EDGE_SOFTNESS_VOXELS / 2, radius)).toBeCloseTo(0.5, 6);
  });

  it('draws nothing at all past the edge, rather than something faint', () => {
    expect(isPastTheEdge(880, 880)).toBe(true);
    expect(isPastTheEdge(1200, 880)).toBe(true);
    expect(isPastTheEdge(879, 880)).toBe(false);
    expect(gridIntensity(5000, 5000, CLOSE)).toBe(0);
  });
});

describe('the whole fragment', () => {
  it('is 0.3375 at the centre of a line at the gate', () => {
    // The brief's headline: brightness 0.25 × (1 + halo 0.35). Both terms are
    // full at the origin, the glow pool is 1.0 there and the fade is 1.0.
    expect(PEAK_INTENSITY).toBeCloseTo(0.3375, 6);
    expect(PEAK_INTENSITY).toBeCloseTo(BRIGHTNESS * (1 + HALO_STRENGTH), 9);
    expect(gridIntensity(0, 0, CLOSE)).toBeCloseTo(PEAK_INTENSITY, 6);
  });

  it('reads about #296348 on the background', () => {
    expect(screenColourOver(BACKGROUND, PEAK_INTENSITY)).toBe(0x296348);
  });

  it('is dimmer out at the rim than at the centre, for the same line', () => {
    const atCentre = gridIntensity(0, 0, CLOSE);
    // A line centre six cells out along each axis: still exactly on a
    // crossing, and 402 voxels from the gate, which is inside the smallest
    // the wavy radius can be — so the fade cannot be what dims it, and the
    // glow pool is.
    const sixCells = CELL_VOXELS * 6;
    const outThere = gridIntensity(sixCells, sixCells, CLOSE);

    expect(outThere).toBeGreaterThan(0);
    expect(outThere).toBeLessThan(atCentre);
  });

  it('is nothing in the middle of a cell near the centre', () => {
    const halfACell = CELL_VOXELS / 2;

    expect(gridIntensity(halfACell, halfACell, CLOSE)).toBe(0);
  });

  it('never exceeds its own peak, anywhere on the floor', () => {
    for (let x = -900; x <= 900; x += 37) {
      for (let z = -900; z <= 900; z += 53) {
        expect(gridIntensity(x, z, CLOSE)).toBeLessThanOrEqual(PEAK_INTENSITY + 1e-9);
      }
    }
  });
});

describe('the colour', () => {
  it('is the linear triple three will hold in the uniform', () => {
    const linear = lineColourLinear();

    // The brief's ≈ (0.048, 0.745, 0.195). `linearToOutputTexel` turns this
    // back into the sRGB hex on the way out, which is what makes the screen
    // value exact rather than approximately right.
    expect(linear.r).toBeCloseTo(0.048, 3);
    expect(linear.g).toBeCloseTo(0.745, 3);
    expect(linear.b).toBeCloseTo(0.195, 3);
  });

  it('is #3ee07a and nothing else', () => {
    expect(LINE_COLOUR).toBe(0x3ee07a);
    expect(screenColourOver(0x000000, 1)).toBe(LINE_COLOUR);
  });

  it('adds in screen space, not in linear space', () => {
    // Adding in linear space would come out brighter and would be wrong. The
    // check: half intensity over black is half the sRGB value, not the
    // linear-space half that would read far brighter once encoded.
    const half = screenColourOver(0x000000, 0.5);

    expect((half >> 16) & 0xff).toBe(Math.round(0.243137 * 0.5 * 255));
    expect((half >> 8) & 0xff).toBe(Math.round(0.878431 * 0.5 * 255));
  });

  it('leaves the background alone where it draws nothing', () => {
    expect(screenColourOver(BACKGROUND, 0)).toBe(BACKGROUND);
  });
});

describe('the noise', () => {
  it('stays inside 0 and 1', () => {
    for (let i = 0; i < 200; i += 1) {
      const value = noise(i * 0.37, i * 0.91);

      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('is the same every time for the same point', () => {
    expect(noise(3.1, 7.7)).toBe(noise(3.1, 7.7));
  });

  it('is continuous across a cell boundary', () => {
    // Value noise interpolated with smoothstep has no step at an integer.
    const justBefore = noise(4 - 1e-7, 7.5);
    const justAfter = noise(4 + 1e-7, 7.5);

    expect(Math.abs(justAfter - justBefore)).toBeLessThan(1e-5);
  });
});
