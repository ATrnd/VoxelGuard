/**
 * The torii gate's shape, read from the data file that is its source of truth.
 *
 * `docs/visual-spec/data/03-torii-boxes.json` is where the gate's 233 boxes
 * live, and `docs/visual-spec/03-torii-gate.md` decision 1 keeps a copy here
 * because `eslint.config.mjs` will not let `web/src` import out of `docs/`.
 * `torii-boxes.test.ts` holds the copy byte-for-byte identical to the source,
 * which is the whole point of the decision rather than a nicety: a duplicate
 * with nothing watching it drifts.
 *
 * The file is validated once, here, and handed on as a narrow frozen type. Two
 * reasons, both practical. `noUncheckedIndexedAccess` makes every indexed read
 * off a parsed array `T | undefined`, and doing that lazily would scatter the
 * same three guards through the builder. And the brief asks first of all for
 * "233 boxes, 225 lit, 8 lights, 12 materials" to be pinned — this is where
 * that is enforced, against the file's own header, so a file that disagrees
 * with itself is refused rather than drawn.
 *
 * Distances are in **voxels**: one voxel is 0.16 scene units, the origin is the
 * gate centre on the floor, +z is the camera side. Nothing here converts them —
 * that is `scene/gate-maths.ts`, which this layer may not import.
 */

import rawToriiBoxes from './torii-boxes.json';

/** A point or a size in voxels, as the data file writes it. */
export type ToriiVector = readonly [number, number, number];

/** The plaque's tilt: applied after the box is placed, about `pivot`. */
export interface ToriiTilt {
  readonly angleRad: number;
  readonly pivot: ToriiVector;
}

export interface ToriiBox {
  /** The box's centre. */
  readonly position: ToriiVector;
  /** Width, height and depth, along x, y and z. */
  readonly size: ToriiVector;
  /** A body colour hex, or {@link LIGHT_MATERIAL} for the unlit light boxes. */
  readonly material: string;
  /** The palette key the brief's colour table is written in. */
  readonly role: string;
  readonly tiltX?: ToriiTilt;
}

export interface ToriiBounds {
  readonly min: ToriiVector;
  readonly max: ToriiVector;
}

export interface ToriiGateData {
  readonly boxCount: number;
  readonly lightCount: number;
  readonly materialCount: number;
  /** The one colour every light box shows: #3ee07a. */
  readonly lightColour: string;
  readonly boundingBox: ToriiBounds;
  readonly boxesPerMaterial: Readonly<Record<string, number>>;
  readonly boxes: readonly ToriiBox[];
}

/** The `material` value that means "a light box", rather than a body colour. */
export const LIGHT_MATERIAL = 'light';

const PROBLEM = '[voxel-guard/web] torii box data';

function fail(what: string): never {
  throw new Error(`${PROBLEM}: ${what}`);
}

function asRecord(value: unknown, where: string): Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${where} is not an object`);
  }

  return value as Readonly<Record<string, unknown>>;
}

function asNumber(value: unknown, where: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${where} is not a finite number`);
  }

  return value;
}

function asString(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    fail(`${where} is not a non-empty string`);
  }

  return value;
}

function asVector(value: unknown, where: string): ToriiVector {
  if (!Array.isArray(value) || value.length !== 3) {
    fail(`${where} is not three numbers`);
  }

  const vector: ToriiVector = [
    asNumber(value[0], `${where}.x`),
    asNumber(value[1], `${where}.y`),
    asNumber(value[2], `${where}.z`),
  ];

  return Object.freeze(vector);
}

function readTilt(value: unknown, where: string): ToriiTilt {
  const tilt = asRecord(value, where);

  return Object.freeze({
    angleRad: asNumber(tilt['angleRad'], `${where}.angleRad`),
    pivot: asVector(tilt['pivot'], `${where}.pivot`),
  });
}

function readBox(value: unknown, index: number): ToriiBox {
  const where = `box ${String(index)}`;
  const box = asRecord(value, where);
  const tilt = box['tiltX'];

  const placed = {
    position: asVector(box['position'], `${where}.position`),
    size: asVector(box['size'], `${where}.size`),
    material: asString(box['material'], `${where}.material`),
    role: asString(box['role'], `${where}.role`),
  };

  // Spread rather than assigned `undefined`: `exactOptionalPropertyTypes` is
  // on, so an absent tilt has to be an absent property.
  return Object.freeze(
    tilt === undefined ? placed : { ...placed, tiltX: readTilt(tilt, `${where}.tiltX`) },
  );
}

function readBounds(value: unknown): ToriiBounds {
  const bounds = asRecord(value, 'boundingBox');

  return Object.freeze({
    min: asVector(bounds['min'], 'boundingBox.min'),
    max: asVector(bounds['max'], 'boundingBox.max'),
  });
}

function readCounts(value: unknown): Readonly<Record<string, number>> {
  const counts = asRecord(value, 'boxesPerMaterial');
  const read: Record<string, number> = {};

  for (const [material, count] of Object.entries(counts)) {
    read[material] = asNumber(count, `boxesPerMaterial['${material}']`);
  }

  return Object.freeze(read);
}

/** How many boxes each material actually has, counted from the boxes. */
function tally(boxes: readonly ToriiBox[]): Readonly<Record<string, number>> {
  const counted: Record<string, number> = {};

  for (const box of boxes) {
    counted[box.material] = (counted[box.material] ?? 0) + 1;
  }

  return counted;
}

/**
 * The bounding box the boxes actually occupy, from their centres and sizes.
 *
 * Written out per axis rather than looped: `noUncheckedIndexedAccess` makes a
 * tuple read through a variable index `number | undefined`, and six named
 * numbers are clearer than six non-null assertions.
 */
function boundsOf(boxes: readonly ToriiBox[]): ToriiBounds {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const box of boxes) {
    const [x, y, z] = box.position;
    const [width, height, depth] = box.size;

    minX = Math.min(minX, x - width / 2);
    minY = Math.min(minY, y - height / 2);
    minZ = Math.min(minZ, z - depth / 2);
    maxX = Math.max(maxX, x + width / 2);
    maxY = Math.max(maxY, y + height / 2);
    maxZ = Math.max(maxZ, z + depth / 2);
  }

  const min: ToriiVector = [minX, minY, minZ];
  const max: ToriiVector = [maxX, maxY, maxZ];

  return Object.freeze({ min: Object.freeze(min), max: Object.freeze(max) });
}

function sameVector(a: ToriiVector, b: ToriiVector): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

/**
 * The data file, validated against its own header.
 *
 * Exported so the failing direction can be probed: a header that disagrees
 * with the boxes is refused, not trusted. The bounding box is **recomputed**
 * from the boxes rather than read, because the header's copy of it is the one
 * number a hand edit is most likely to leave stale.
 */
export function readToriiGateData(source: unknown): ToriiGateData {
  const file = asRecord(source, 'the file');

  const rawBoxes = file['boxes'];
  if (!Array.isArray(rawBoxes)) {
    fail('boxes is not an array');
  }

  const boxes = Object.freeze(rawBoxes.map((box, index) => readBox(box, index)));

  const boxCount = asNumber(file['boxCount'], 'boxCount');
  if (boxCount !== boxes.length) {
    fail(`boxCount says ${String(boxCount)} but the file holds ${String(boxes.length)} boxes`);
  }

  const lightCount = asNumber(file['lightCount'], 'lightCount');
  const lights = boxes.filter((box) => box.material === LIGHT_MATERIAL).length;
  if (lightCount !== lights) {
    fail(`lightCount says ${String(lightCount)} but ${String(lights)} boxes are lights`);
  }

  const boxesPerMaterial = readCounts(file['boxesPerMaterial']);
  const counted = tally(boxes);
  for (const [material, count] of Object.entries(boxesPerMaterial)) {
    const actual = counted[material] ?? 0;
    if (actual !== count) {
      fail(`boxesPerMaterial says ${String(count)} ${material} boxes but ${String(actual)} are`);
    }
  }
  for (const material of Object.keys(counted)) {
    if (!(material in boxesPerMaterial)) {
      fail(`material ${material} is used by a box but missing from boxesPerMaterial`);
    }
  }

  const materialCount = asNumber(file['materialCount'], 'materialCount');
  const materials = Object.keys(boxesPerMaterial).length;
  if (materialCount !== materials) {
    fail(
      `materialCount says ${String(materialCount)} but ${String(materials)} materials are listed`,
    );
  }

  const boundingBox = readBounds(file['boundingBox']);
  const actual = boundsOf(boxes);
  if (!sameVector(boundingBox.min, actual.min) || !sameVector(boundingBox.max, actual.max)) {
    fail(
      `boundingBox says ${boundingBox.min.join(',')} to ${boundingBox.max.join(',')}` +
        ` but the boxes span ${actual.min.join(',')} to ${actual.max.join(',')}`,
    );
  }

  return Object.freeze({
    boxCount,
    lightCount,
    materialCount,
    lightColour: asString(file['lightColor'], 'lightColor'),
    boundingBox,
    boxesPerMaterial,
    boxes,
  });
}

/**
 * The gate, as the brief's data file has it.
 *
 * Validated through a parameter typed `unknown` on purpose: a 39 KB JSON gives
 * TypeScript an enormous inferred type, and letting it spread through the scene
 * would make every change to the file a change to the types. It is narrowed
 * once, here, by code that is itself tested.
 */
export const TORII_GATE: ToriiGateData = readToriiGateData(rawToriiBoxes);
