/**
 * The gate's shape, pinned from its data.
 *
 * `docs/visual-spec/03-torii-gate.md` asks first of all that the data be what
 * the brief says: 233 boxes, 225 lit and 8 lights over 12 materials, a known
 * bounding box, the beam tips and the antenna at known heights, the opening's
 * size, and every off-centre box mirrored but thirteen. None of that needs a
 * browser, and all of it is the kind of thing a regenerated file could change
 * without anybody noticing until the screenshots stopped matching.
 *
 * The failing direction matters as much: a file whose header disagrees with its
 * own boxes must be refused, not trusted. Those cases are built by editing a
 * parsed copy, never the file.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { LIGHT_MATERIAL, TORII_GATE, readToriiGateData, type ToriiBox } from './torii';

const COPY = fileURLToPath(new URL('./torii-boxes.json', import.meta.url));

/** The file as plain JSON, so a case can disagree with it on purpose. */
async function parsedFile(): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(COPY, 'utf8')) as Record<string, unknown>;
}

const LIT = TORII_GATE.boxes.filter((box) => box.material !== LIGHT_MATERIAL);
const LIGHTS = TORII_GATE.boxes.filter((box) => box.material === LIGHT_MATERIAL);

const top = (box: ToriiBox): number => box.position[1] + box.size[1] / 2;
const bottom = (box: ToriiBox): number => box.position[1] - box.size[1] / 2;
const leftEdge = (box: ToriiBox): number => box.position[0] - box.size[0] / 2;
const rightEdge = (box: ToriiBox): number => box.position[0] + box.size[0] / 2;

describe('the gate data', () => {
  it('holds 233 boxes: 225 lit and 8 lights', () => {
    expect(TORII_GATE.boxes).toHaveLength(233);
    expect(TORII_GATE.boxCount).toBe(233);
    expect(LIT).toHaveLength(225);
    expect(LIGHTS).toHaveLength(8);
    expect(TORII_GATE.lightCount).toBe(8);
  });

  it("spreads them over the brief's twelve materials, with the brief's counts", () => {
    expect(TORII_GATE.materialCount).toBe(12);
    // Every count from the brief's own colour table, written out rather than
    // summed from the file: a table that agreed with itself would prove
    // nothing.
    expect(TORII_GATE.boxesPerMaterial).toEqual({
      '#f0f0f0': 3,
      '#c6c9ce': 30,
      '#c4581c': 26,
      '#26346a': 9,
      '#8b8e94': 16,
      '#3c3d42': 46,
      '#7a2418': 6,
      '#1c2633': 13,
      '#e8a33c': 49,
      '#e3c13c': 16,
      '#2f86f5': 11,
      light: 8,
    });
  });

  it('stands in the bounding box the header claims', () => {
    expect(TORII_GATE.boundingBox.min).toEqual([-252, 0, -94]);
    expect(TORII_GATE.boundingBox.max).toEqual([252, 552, 48]);
    // Nothing sinks below the floor: the lowest box sits exactly on it.
    expect(Math.min(...TORII_GATE.boxes.map(bottom))).toBe(0);
  });

  it("puts the beam's upturned tips at y 420 and the antenna at y 552", () => {
    const tips = TORII_GATE.boxes.filter((box) => top(box) === 420);

    // The two navy tips, one each side, and nothing else reaches that height
    // but the antenna above them.
    expect(tips).toHaveLength(2);
    expect(tips.map((box) => box.position[0]).sort((a, b) => a - b)).toEqual([-240, 240]);

    const highest = Math.max(...TORII_GATE.boxes.map(top));
    expect(highest).toBe(552);
    // One antenna, on the +x side — which is what makes the side views
    // distinguishable in `03-gate-side.png`.
    expect(TORII_GATE.boxes.filter((box) => top(box) === 552)).toHaveLength(1);
    expect(TORII_GATE.boxes.find((box) => top(box) === 552)?.position[0]).toBeGreaterThan(0);
  });

  it('leaves an opening 224 wide and 244 clear', () => {
    const pillars = TORII_GATE.boxes.filter((box) => box.role === 'primary' && box.position[0] > 0);
    const innerFace = Math.min(...pillars.map(leftEdge));

    // Derived from the pillars rather than typed: the opening is the gap
    // between their inner faces, and the portal wall is cut to fit it.
    expect(innerFace).toBe(112);
    expect(innerFace * 2).toBe(224);

    // The clear height is the floor to the underside of the lowest box that
    // bridges both pillars — the nuki.
    const bridging = TORII_GATE.boxes.filter(
      (box) => leftEdge(box) <= -innerFace && rightEdge(box) >= innerFace,
    );
    expect(Math.min(...bridging.map(bottom))).toBe(244);
  });

  it('carries eight pillar lights on the inner faces, all #3ee07a', () => {
    expect(TORII_GATE.lightColour).toBe('#3ee07a');

    for (const light of LIGHTS) {
      expect(Math.abs(light.position[0])).toBe(106);
      expect(light.position[2]).toBe(0);
      expect(light.size).toEqual([4, 8, 8]);
    }

    const heights = [...new Set(LIGHTS.map((light) => light.position[1]))].sort((a, b) => a - b);
    expect(heights).toEqual([120, 156, 192, 228]);
    // Four a side, so the gate reads the same from either end.
    expect(LIGHTS.filter((light) => light.position[0] > 0)).toHaveLength(4);
  });

  it('mirrors every off-centre box across x = 0 but thirteen', () => {
    const key = (box: ToriiBox): string =>
      [box.position.join(','), box.size.join(','), box.material, box.role].join('|');
    const mirrored = (box: ToriiBox): string =>
      [
        [-box.position[0], box.position[1], box.position[2]].join(','),
        box.size.join(','),
        box.material,
        box.role,
      ].join('|');

    const present = new Set(TORII_GATE.boxes.map(key));
    const offCentre = TORII_GATE.boxes.filter((box) => box.position[0] !== 0);
    const lone = offCentre.filter((box) => !present.has(mirrored(box)));

    expect(offCentre).toHaveLength(213);
    // The brief's thirteen: two antennas and eleven details on the machinery
    // block at the back.
    expect(lone).toHaveLength(13);
    expect(lone.filter((box) => box.position[2] === -92)).toHaveLength(11);
    expect(lone.filter((box) => box.role === 'metal')).toHaveLength(2);
  });

  it('hands out a frozen array of frozen boxes', () => {
    expect(Object.isFrozen(TORII_GATE)).toBe(true);
    expect(Object.isFrozen(TORII_GATE.boxes)).toBe(true);
    expect(TORII_GATE.boxes.every((box) => Object.isFrozen(box))).toBe(true);
  });
});

describe('a file that disagrees with itself', () => {
  it('is refused when the box count is wrong', async () => {
    const file = await parsedFile();
    file['boxCount'] = 232;

    expect(() => readToriiGateData(file)).toThrow(/boxCount says 232 but the file holds 233/);
  });

  it('is refused when the light count is wrong', async () => {
    const file = await parsedFile();
    file['lightCount'] = 7;

    expect(() => readToriiGateData(file)).toThrow(/lightCount says 7 but 8 boxes are lights/);
  });

  it('is refused when a per-material count is wrong', async () => {
    const file = await parsedFile();
    file['boxesPerMaterial'] = { ...(file['boxesPerMaterial'] as object), '#f0f0f0': 4 };

    expect(() => readToriiGateData(file)).toThrow(
      /boxesPerMaterial says 4 #f0f0f0 boxes but 3 are/,
    );
  });

  it('is refused when a material is used but unlisted', async () => {
    const file = await parsedFile();
    const counts = { ...(file['boxesPerMaterial'] as Record<string, number>) };
    delete counts['#f0f0f0'];
    file['boxesPerMaterial'] = counts;

    expect(() => readToriiGateData(file)).toThrow(/#f0f0f0 is used by a box but missing/);
  });

  it('is refused when the material count is wrong', async () => {
    const file = await parsedFile();
    file['materialCount'] = 11;

    expect(() => readToriiGateData(file)).toThrow(/materialCount says 11 but 12 materials/);
  });

  it('is refused when the bounding box is stale', async () => {
    const file = await parsedFile();
    file['boundingBox'] = { min: [-252, 0, -94], max: [252, 551, 48] };

    // Recomputed from the boxes rather than read, because a hand edit is far
    // likelier to move a box than to remember the header.
    expect(() => readToriiGateData(file)).toThrow(/but the boxes span/);
  });

  it('is refused when a box is not three numbers', async () => {
    const file = await parsedFile();
    const boxes = [...(file['boxes'] as unknown[])];
    boxes[0] = { position: [1, 2], size: [1, 1, 1], material: '#ffffff', role: 'primary' };
    file['boxes'] = boxes;

    expect(() => readToriiGateData(file)).toThrow(/box 0.position is not three numbers/);
  });

  it('is refused when it is not a file at all', () => {
    expect(() => readToriiGateData(null)).toThrow(/the file is not an object/);
    expect(() => readToriiGateData({})).toThrow(/boxes is not an array/);
  });
});
