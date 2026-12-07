/**
 * The tab icon, pinned to the gate it is derived from.
 *
 * `openspec/specs/page-chrome/spec.md` asks for three things a test can hold: a
 * gate whose pillars and top beam stay separate at 16 px with the opening still
 * an opening, two colours and nothing else, and geometry on whole cells so no
 * bar is thinner than a pixel. The fourth — whether it actually reads in a tab
 * — is the by-hand step, because only a browser draws it.
 *
 * The committed file is checked against the generator rather than eyeballed.
 * That is the point of generating it: `web/public/favicon.svg` is output, and an
 * output nobody compares is a copy that drifts, exactly as `torii-boxes.test.ts`
 * says of the box list itself.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  ICON_BACKGROUND_COLOUR,
  ICON_GATE_COLOUR,
  ICON_SIDE,
  buildFaviconSvg,
  buildIconGrid,
  isGateStructure,
} from './favicon-icon';
import { TORII_GATE, type ToriiBox } from './torii';

const COMMITTED = fileURLToPath(new URL('../../public/favicon.svg', import.meta.url));

const GRID = buildIconGrid(TORII_GATE.boxes);
const SVG = buildFaviconSvg(TORII_GATE.boxes);

/** A box, written the way the data file writes one. */
function box(x: number, y: number, width: number, height: number): ToriiBox {
  return { position: [x, y, 0], size: [width, height, 60], material: '#f0f0f0', role: 'primary' };
}

/** The runs of gate cells in a row, as [start, width] pairs. */
function runs(row: readonly boolean[]): [number, number][] {
  const found: [number, number][] = [];
  let start: number | undefined;

  for (let column = 0; column <= row.length; column += 1) {
    if (row[column] === true && start === undefined) {
      start = column;
    } else if (row[column] !== true && start !== undefined) {
      found.push([start, column - start]);
      start = undefined;
    }
  }

  return found;
}

function rowsOf(grid: readonly (readonly boolean[])[]): readonly boolean[][] {
  return grid.map((row) => [...row]);
}

/** Every row holding gate, so "the pillars" and "the beam" can be named. */
const FILLED = GRID.map((row, index) => ({ index, runs: runs(row) })).filter(
  (row) => row.runs.length > 0,
);

describe('the icon, from the real gate', () => {
  it('is a square grid of the stated side', () => {
    expect(GRID).toHaveLength(ICON_SIDE);
    for (const row of GRID) {
      expect(row).toHaveLength(ICON_SIDE);
    }
  });

  it('keeps the top beam as one run across nearly the whole width', () => {
    const beam = FILLED.filter((row) => row.runs.length === 1);

    expect(beam.length).toBeGreaterThan(0);
    for (const row of beam) {
      expect(row.runs[0]?.[1]).toBeGreaterThanOrEqual(ICON_SIDE - 4);
    }
  });

  it('leaves the opening open under the beam, with a pillar each side', () => {
    const beamRow = Math.max(...FILLED.filter((row) => row.runs.length === 1).map((r) => r.index));
    const pillars = FILLED.filter((row) => row.index > beamRow);

    // Every row below the beam is two pillars and a gap — never one run, which
    // is the head filling the opening, and never three.
    expect(pillars.length).toBeGreaterThanOrEqual(8);
    for (const row of pillars) {
      expect(row.runs).toHaveLength(2);

      const [left, right] = row.runs;
      const gap = (right?.[0] ?? 0) - ((left?.[0] ?? 0) + (left?.[1] ?? 0));
      expect(gap).toBeGreaterThanOrEqual(4);
    }
  });

  it('stands the pillars on the floor', () => {
    expect(runs(GRID[ICON_SIDE - 1] ?? [])).toHaveLength(2);
  });

  it('keeps the beam above the pillars, not at the very top', () => {
    // The antenna reaches y 552 and the beam tips only y 420, so the frame is
    // taller than the beam: the top rows are empty, and that is the gate's own
    // proportion rather than padding.
    const first = FILLED[0]?.index ?? 0;
    expect(first).toBeGreaterThan(0);
    expect(runs(GRID[0] ?? [])).toHaveLength(0);
  });
});

describe('what the icon keeps', () => {
  it('keeps a pillar and the beam, and drops the head between them', () => {
    // The three are the data file's own: pillars at x ±142, the beam run 472
    // wide, and the 160 × 128 head at x 0 that fills the opening at this size.
    expect(isGateStructure(box(142, 206, 60, 236))).toBe(true);
    expect(isGateStructure(box(0, 361, 472, 14))).toBe(true);
    expect(isGateStructure(box(0, 324, 160, 128))).toBe(false);
  });

  it('drops the glyph boxes, every one of them', () => {
    const glyph = TORII_GATE.boxes.filter((candidate) => candidate.role === 'glyph');

    expect(glyph).toHaveLength(49);
    expect(glyph.filter(isGateStructure)).toHaveLength(0);
  });

  it('paints nothing a dropped box would have painted', () => {
    const pillarsAndBeam = [box(-142, 200, 60, 400), box(142, 200, 60, 400), box(0, 420, 472, 40)];
    const withHead = [...pillarsAndBeam, box(0, 240, 160, 200)];

    // Same frame either way — the head is inside the gate's extent — so any
    // difference in the grid would be the head having been painted.
    expect(rowsOf(buildIconGrid(withHead))).toEqual(rowsOf(buildIconGrid(pillarsAndBeam)));
  });

  it('frames from every box, including the ones it drops', () => {
    const gate = [box(-142, 200, 60, 400), box(142, 200, 60, 400), box(0, 420, 472, 40)];
    const mast = box(0, 700, 8, 600);

    // The mast is dropped from the painting but not from the frame, so adding
    // it pushes the gate down the icon rather than leaving it where it was.
    const framed = buildIconGrid([...gate, mast]);
    expect(rowsOf(framed)).not.toEqual(rowsOf(buildIconGrid(gate)));
    expect(runs(framed[0] ?? [])).toHaveLength(0);
  });

  it('is unmoved by a tilt, which is below this grid', () => {
    const upright = [box(-142, 200, 60, 400), box(142, 200, 60, 400), box(0, 420, 472, 40)];
    const tilted = upright.map((placed, index) =>
      index === 2 ? { ...placed, tiltX: { angleRad: 0.12, pivot: [0, 420, 0] as const } } : placed,
    );

    expect(rowsOf(buildIconGrid(tilted))).toEqual(rowsOf(buildIconGrid(upright)));
  });
});

describe('the SVG it emits', () => {
  it('is square, at the stated side', () => {
    expect(SVG).toContain(`viewBox="0 0 ${String(ICON_SIDE)} ${String(ICON_SIDE)}"`);
    expect(SVG).toContain(`width="${String(ICON_SIDE)}" height="${String(ICON_SIDE)}"`);
  });

  it('holds exactly two colours', () => {
    const fills = new Set([...SVG.matchAll(/fill="([^"]+)"/g)].map((match) => match[1]));

    expect(fills).toEqual(new Set([ICON_BACKGROUND_COLOUR, ICON_GATE_COLOUR]));
  });

  it('puts every rect on whole cells, inside the frame', () => {
    const rects = [...SVG.matchAll(/<rect ([^/]+)\/>/g)];

    expect(rects.length).toBeGreaterThan(1);
    for (const [, attributes = ''] of rects) {
      for (const [, value = ''] of attributes.matchAll(/(?:x|y|width|height)="([^"]+)"/g)) {
        expect(value).toMatch(/^\d+$/);
        expect(Number(value)).toBeLessThanOrEqual(ICON_SIDE);
      }
    }
  });

  it('holds nothing a 16 px raster would lose', () => {
    for (const lost of ['<text', 'Gradient', 'gradient', 'filter', 'stroke', 'opacity', 'blur']) {
      expect(SVG).not.toContain(lost);
    }
  });

  it('has one rect per run and no more', () => {
    const gate = [...SVG.matchAll(new RegExp(`fill="${ICON_GATE_COLOUR}"`, 'g'))];
    const bands: string[] = [];
    let previous = '';

    for (const row of GRID) {
      const signature = row.map((cell) => (cell ? '#' : '.')).join('');
      if (signature !== previous && signature.includes('#')) {
        bands.push(signature);
      }

      previous = signature;
    }

    const expected = bands.reduce((total, band) => total + (band.match(/#+/g)?.length ?? 0), 0);
    expect(gate).toHaveLength(expected);
  });
});

describe('the committed file', () => {
  it('is what the generator produces now', async () => {
    // Byte-for-byte: `npm run favicon -w web` regenerates it, and a gate change
    // that is not followed by that command fails here rather than in a tab.
    expect(await readFile(COMMITTED, 'utf8')).toBe(SVG);
  });

  it('sits where the pages ask for it', () => {
    // `web/public` is Vite's default static directory, so the committed file is
    // served at the address below with no configuration to keep in step.
    expect(COMMITTED).toContain('/public/favicon.svg');
  });
});

describe('every page names the icon', () => {
  const ADDRESS = '/favicon.svg';

  for (const name of ['index.html', 'dev.html']) {
    it(`${name} links it, at the one address`, async () => {
      const html = await readFile(fileURLToPath(new URL(`../../${name}`, import.meta.url)), 'utf8');

      expect(html).toContain(`<link rel="icon" href="${ADDRESS}" type="image/svg+xml" />`);
      // One address for both pages, so neither can drift onto an icon of its
      // own — and no `.ico`, which is the address a browser guesses at when a
      // page names nothing, and the 404 this closes.
      expect(html).not.toContain('.ico');
      // The icon arrives as a link, never as a stylesheet: `index.html`'s
      // chrome is the only thing that may be right before the first paint.
      expect(html).not.toContain('rel="stylesheet"');
      expect(html).not.toContain('.css');
    });
  }
});
