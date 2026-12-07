/**
 * The tab icon, derived from the gate rather than drawn.
 *
 * `openspec/specs/page-chrome/spec.md` asks for a voxel torii gate in the grid
 * green on the scene background, readable at 16 px, and for its shape to come
 * from the gate the scene already draws. So this takes the same box list
 * `torii.ts` hands the scene, projects its front elevation — x across, y up,
 * z discarded — onto a 16-cell square, and emits one rect per run of cells.
 *
 * Two judgements are in here, and both are the brief's rather than this
 * module's. The first is that only what forms the pillars and the beam is kept:
 * the gate carries a head, a visor and a 49-box glyph between its pillars
 * (`docs/visual-spec/03-torii-gate.md`), and at 16 px those fill the opening
 * until the gate stops reading as a gate at all. The second is the coverage
 * threshold: a cell is gate when enough of it is gate, which is what keeps the
 * beam's upturned tips — the widest thing in the elevation — from thinning away
 * while the antenna, four voxels across, correctly does.
 *
 * `tiltX` is ignored. 51 boxes carry one, all of them roof slope and plaque
 * detail at a scale a 16-cell grid cannot hold; a tilt moves a box by less than
 * a cell here, so honouring it would cost a rotation and change nothing.
 *
 * Distances in, voxels — the data file's own units. Distances out, icon cells.
 */

import { type ToriiBox } from './torii';

/** Cells across and down. The icon is square, and this is the 16 of 16 px. */
export const ICON_SIDE = 16;

/** The gate's green: `docs/visual-spec/02-grid.md` holds it as the grid's own. */
export const ICON_GATE_COLOUR = '#3ee07a';

/** The page behind it: `docs/visual-spec/01-scene-camera-lighting.md`. */
export const ICON_BACKGROUND_COLOUR = '#14171f';

/** Samples per cell per axis, so coverage is counted rather than guessed. */
const SAMPLES_PER_CELL = 8;

/** How much of a cell must be gate before the cell is. */
const CELL_COVERAGE = 0.3;

/** A box centred at least this far out across the gate belongs to a pillar. */
const PILLAR_FROM_CENTRE = 100;

/** A box this wide spans the gate, so it is beam rather than ornament. */
const BEAM_SPAN = 300;

/**
 * Whether a box is one the icon keeps.
 *
 * Exported because it is the module's one act of selection, and a selection
 * nobody can probe is a selection nobody can argue with: the head at x 0 is
 * dropped by this and the pillars and the beam run are kept by it.
 */
export function isGateStructure(box: ToriiBox): boolean {
  return Math.abs(box.position[0]) >= PILLAR_FROM_CENTRE || box.size[0] >= BEAM_SPAN;
}

/** The square the icon frames, in voxels: x from `originX`, y from the floor. */
interface IconFrame {
  readonly originX: number;
  readonly side: number;
}

/**
 * The frame, measured from **every** box and not just the kept ones.
 *
 * That is deliberate. The gate has to sit in the icon the way it stands in the
 * scene, so dropping the head must not let the rest grow to fill the space the
 * head used to take. The floor is y 0 by the data file's own origin, so the
 * frame rises from it rather than from the lowest box.
 */
function frameOf(boxes: readonly ToriiBox[]): IconFrame {
  let minX = Infinity;
  let maxX = -Infinity;
  let maxY = 0;

  for (const box of boxes) {
    const [x, y] = box.position;
    const [width, height] = box.size;

    minX = Math.min(minX, x - width / 2);
    maxX = Math.max(maxX, x + width / 2);
    maxY = Math.max(maxY, y + height / 2);
  }

  const side = Math.max(maxX - minX, maxY);

  return { originX: (minX + maxX) / 2 - side / 2, side };
}

/**
 * The icon as cells, row 0 at the top.
 *
 * Marked box by box rather than cell by cell: each kept box paints the fine
 * samples it covers, and the cells are counted afterwards. The elevation is
 * what gets painted, so a box's depth never reaches this.
 */
export function buildIconGrid(boxes: readonly ToriiBox[]): readonly (readonly boolean[])[] {
  const { originX, side } = frameOf(boxes);
  const fine = ICON_SIDE * SAMPLES_PER_CELL;
  const painted: boolean[][] = Array.from({ length: fine }, () =>
    new Array<boolean>(fine).fill(false),
  );

  for (const box of boxes) {
    if (!isGateStructure(box)) {
      continue;
    }

    const [x, y] = box.position;
    const [width, height] = box.size;
    const lowX = x - width / 2;
    const highX = x + width / 2;
    const lowY = y - height / 2;
    const highY = y + height / 2;

    for (let row = 0; row < fine; row += 1) {
      const sampleY = side * (1 - (row + 0.5) / fine);
      if (sampleY < lowY || sampleY > highY) {
        continue;
      }

      const paintedRow = painted[row];
      if (paintedRow === undefined) {
        continue;
      }

      for (let column = 0; column < fine; column += 1) {
        const sampleX = originX + (side * (column + 0.5)) / fine;
        if (sampleX >= lowX && sampleX <= highX) {
          paintedRow[column] = true;
        }
      }
    }
  }

  const needed = SAMPLES_PER_CELL * SAMPLES_PER_CELL * CELL_COVERAGE;

  return Array.from({ length: ICON_SIDE }, (_unused, cellRow) =>
    Array.from({ length: ICON_SIDE }, (_also, cellColumn) => {
      let covered = 0;

      for (let row = 0; row < SAMPLES_PER_CELL; row += 1) {
        const paintedRow = painted[cellRow * SAMPLES_PER_CELL + row];
        if (paintedRow === undefined) {
          continue;
        }

        for (let column = 0; column < SAMPLES_PER_CELL; column += 1) {
          if (paintedRow[cellColumn * SAMPLES_PER_CELL + column] === true) {
            covered += 1;
          }
        }
      }

      return covered >= needed;
    }),
  );
}

/** One `<rect>`: whole cells, which is what keeps a bar a pixel wide at 16 px. */
interface IconRun {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A row's gate cells as runs of adjacent cells. */
function runsIn(row: readonly boolean[]): readonly { start: number; width: number }[] {
  const runs: { start: number; width: number }[] = [];
  let start: number | undefined;

  for (let column = 0; column <= row.length; column += 1) {
    const gate = row[column] === true;

    if (gate && start === undefined) {
      start = column;
    } else if (!gate && start !== undefined) {
      runs.push({ start, width: column - start });
      start = undefined;
    }
  }

  return runs;
}

/**
 * The grid as rects, with identical neighbouring rows merged into one band.
 *
 * Merging is not only for size. The pillars are the same two runs for nine rows
 * running, and a reader should be able to see that in the file — a gate drawn as
 * eighteen separate squares reads as noise, and a hand edit to one of them is
 * invisible.
 */
function runsOf(grid: readonly (readonly boolean[])[]): readonly IconRun[] {
  const rects: IconRun[] = [];
  let row = 0;

  while (row < grid.length) {
    const cells = grid[row];
    if (cells === undefined) {
      break;
    }

    let height = 1;
    while (row + height < grid.length) {
      const next = grid[row + height];
      if (next === undefined || next.some((gate, column) => gate !== cells[column])) {
        break;
      }

      height += 1;
    }

    for (const run of runsIn(cells)) {
      rects.push({ x: run.start, y: row, width: run.width, height });
    }

    row += height;
  }

  return rects;
}

/**
 * The icon, as an SVG document.
 *
 * Nothing in it but two colours and whole-numbered rects: no text, no gradient,
 * no filter and no stroke, all four of which a 16 px raster loses and the spec
 * forbids for that reason. `shape-rendering` is the one hint — it stops a
 * browser softening the cell edges, which is the whole look.
 */
export function buildFaviconSvg(boxes: readonly ToriiBox[]): string {
  const side = String(ICON_SIDE);
  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}"` +
      ` width="${side}" height="${side}" shape-rendering="crispEdges">`,
    `  <rect width="${side}" height="${side}" fill="${ICON_BACKGROUND_COLOUR}"/>`,
  ];

  for (const run of runsOf(buildIconGrid(boxes))) {
    lines.push(
      `  <rect x="${String(run.x)}" y="${String(run.y)}"` +
        ` width="${String(run.width)}" height="${String(run.height)}"` +
        ` fill="${ICON_GATE_COLOUR}"/>`,
    );
  }

  lines.push('</svg>');

  return `${lines.join('\n')}\n`;
}
