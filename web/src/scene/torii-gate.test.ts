/**
 * The two instanced meshes: their counts, their materials, and the colour each
 * instance carries.
 *
 * Unlike the renderer, `InstancedMesh` and its materials need no WebGL context,
 * so this is tested rather than only looked at. What a browser has to judge is
 * the silhouette and the light across the faces; what it cannot judge is a
 * material setting left to a library default, or a colour multiplied by
 * something it should not have been.
 *
 * The lit material's own colour is the sharpest of those: three multiplies the
 * per-instance colour by it, so a value other than white tints all 225 boxes at
 * once and every one of them stays plausibly wrong.
 */

import {
  BoxGeometry,
  Color,
  Euler,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import { LIGHT_MATERIAL, TORII_GATE, type ToriiBox } from '../assets/torii';

import { placeBox } from './gate-maths';
import { LIT_COLOUR, LIT_METALNESS, LIT_ROUGHNESS, createToriiGate } from './torii-gate';

const LIT_BOXES = TORII_GATE.boxes.filter((box) => box.material !== LIGHT_MATERIAL);
const LIGHT_BOXES = TORII_GATE.boxes.filter((box) => box.material === LIGHT_MATERIAL);

function litBox(index: number): ToriiBox {
  const box = LIT_BOXES[index];
  if (box === undefined) {
    throw new Error(`no lit box at ${String(index)}`);
  }

  return box;
}

describe("the gate's meshes", () => {
  it('draws 225 lit boxes and 8 lights as two instanced meshes', () => {
    const gate = createToriiGate();

    expect(gate.lit.count).toBe(225);
    expect(gate.lights.count).toBe(8);
    expect(gate.lit.count + gate.lights.count).toBe(TORII_GATE.boxes.length);
    // Two meshes, so two draw calls — the brief's decision 2.
    expect(gate.lit).not.toBe(gate.lights);

    gate.dispose();
  });

  it('builds both over a unit cube', () => {
    const gate = createToriiGate();

    for (const mesh of [gate.lit, gate.lights]) {
      expect(mesh.geometry).toBeInstanceOf(BoxGeometry);
      const { width, height, depth } = (mesh.geometry as BoxGeometry).parameters;
      // A unit cube, scaled per instance. Any other size would be a second
      // place the voxel size is applied.
      expect([width, height, depth]).toEqual([1, 1, 1]);
    }

    gate.dispose();
  });

  it('leaves the frustum alone and casts no shadow', () => {
    const gate = createToriiGate();

    for (const mesh of [gate.lit, gate.lights]) {
      expect(mesh.frustumCulled).toBe(false);
      expect(mesh.castShadow).toBe(false);
      expect(mesh.receiveShadow).toBe(false);
    }

    gate.dispose();
  });

  it('marks the matrices and the colours for upload', () => {
    const gate = createToriiGate();

    // `needsUpdate` on a BufferAttribute is a setter with no getter: it bumps
    // a version. A version still at 0 would mean the buffers were filled and
    // never sent.
    expect(gate.lit.instanceMatrix.version).toBeGreaterThan(0);
    expect(gate.lights.instanceMatrix.version).toBeGreaterThan(0);
    expect(gate.lit.instanceColor?.version).toBeGreaterThan(0);

    gate.dispose();
  });

  it('places each instance where the arithmetic says', () => {
    const gate = createToriiGate();
    const matrix = new Matrix4();
    const position = new Vector3();
    const rotation = new Quaternion();
    const scale = new Vector3();

    // Read back out of the instance buffer, so this is the matrix the GPU
    // would receive and not a recomputation of it. Index 0 is the +x pillar.
    gate.lit.getMatrixAt(0, matrix);
    matrix.decompose(position, rotation, scale);

    const expected = placeBox(litBox(0));
    expect(position.x).toBeCloseTo(expected.position.x, 5);
    expect(position.y).toBeCloseTo(expected.position.y, 5);
    expect(position.z).toBeCloseTo(expected.position.z, 5);
    expect(scale.x).toBeCloseTo(expected.scale.x, 5);
    expect(scale.y).toBeCloseTo(expected.scale.y, 5);
    expect(scale.z).toBeCloseTo(expected.scale.z, 5);

    gate.dispose();
  });

  it("tilts the plaque's instances and leaves the rest upright", () => {
    const gate = createToriiGate();
    const matrix = new Matrix4();
    const position = new Vector3();
    const rotation = new Quaternion();
    const scale = new Vector3();
    const angles = new Euler();

    const tiltedIndex = LIT_BOXES.findIndex((box) => box.tiltX !== undefined);
    expect(tiltedIndex).toBeGreaterThanOrEqual(0);

    gate.lit.getMatrixAt(tiltedIndex, matrix);
    matrix.decompose(position, rotation, scale);
    angles.setFromQuaternion(rotation);

    // The tilt reaches the instance matrix, and with the data's sign.
    expect(angles.x).toBeCloseTo(-0.105, 6);
    expect(angles.y).toBeCloseTo(0, 6);
    expect(angles.z).toBeCloseTo(0, 6);

    gate.lit.getMatrixAt(0, matrix);
    matrix.decompose(position, rotation, scale);
    angles.setFromQuaternion(rotation);
    expect(angles.x).toBeCloseTo(0, 10);

    gate.dispose();
  });
});

describe('the colour each box shows', () => {
  it('is carried per instance, not per mesh', () => {
    const gate = createToriiGate();

    expect(gate.lit.instanceColor).not.toBeNull();

    const read = new Color();
    const seen = new Set<string>();
    for (let index = 0; index < gate.lit.count; index += 1) {
      gate.lit.getColorAt(index, read);
      seen.add(read.getHexString());
    }

    // Eleven body colours across the lit boxes — one colour for all of them
    // would be a gate painted in a single shade.
    expect(seen.size).toBe(11);

    gate.dispose();
  });

  it('is the hex the data gives each box', () => {
    const gate = createToriiGate();
    const read = new Color();

    for (const [index, box] of LIT_BOXES.entries()) {
      gate.lit.getColorAt(index, read);
      expect(read.getHex()).toBe(new Color(box.material).getHex());
    }

    gate.dispose();
  });

  it('keeps the lit material pure white, so nothing is tinted', () => {
    const gate = createToriiGate();
    const material = gate.lit.material as MeshStandardMaterial;

    // The failing direction that matters: three multiplies the instance colour
    // by this one. Anything but white and all 225 boxes come out a shade of
    // something else, each still looking like a plausible colour.
    expect(LIT_COLOUR).toBe(0xffffff);
    expect(material.color.getHex()).toBe(0xffffff);
    expect(material.color.r).toBe(1);
    expect(material.color.g).toBe(1);
    expect(material.color.b).toBe(1);

    gate.dispose();
  });

  it('gives the light boxes one colour from the material and no instance colour', () => {
    const gate = createToriiGate();
    const material = gate.lights.material as MeshBasicMaterial;

    expect(LIGHT_BOXES).toHaveLength(8);
    expect(material.color.getHex()).toBe(0x3ee07a);
    expect(TORII_GATE.lightColour).toBe('#3ee07a');
    // No per-instance colour here: it would be multiplied by the material's
    // and come out darker than #3ee07a, which is the one colour the brief asks
    // to be exact.
    expect(gate.lights.instanceColor).toBeNull();

    gate.dispose();
  });
});

describe('the two materials', () => {
  it('sets every lit setting the brief names', () => {
    const gate = createToriiGate();
    const material = gate.lit.material as MeshStandardMaterial;

    expect(material).toBeInstanceOf(MeshStandardMaterial);
    expect(material.roughness).toBe(LIT_ROUGHNESS);
    expect(material.roughness).toBe(0.75);
    expect(material.metalness).toBe(LIT_METALNESS);
    expect(material.metalness).toBe(0);
    expect(material.flatShading).toBe(true);
    // No emissive: nothing on the gate's body glows on its own.
    expect(material.emissive.getHex()).toBe(0x000000);
    expect(material.emissiveIntensity).toBe(0);
    // Tone mapped, because the brief's values were measured through the
    // renderer's ACES curve.
    expect(material.toneMapped).toBe(true);
    expect(material.fog).toBe(false);

    gate.dispose();
  });

  it('exempts the light boxes from tone mapping and from lighting', () => {
    const gate = createToriiGate();
    const material = gate.lights.material as MeshBasicMaterial;

    expect(material).toBeInstanceOf(MeshBasicMaterial);
    // Unlit and untone-mapped: the two things that make the screen receive
    // #3ee07a exactly, whatever the rig is doing.
    expect(material.toneMapped).toBe(false);
    expect(material.fog).toBe(false);

    gate.dispose();
  });
});

describe('giving the gate up', () => {
  it('releases both geometries and both materials', () => {
    const gate = createToriiGate();
    const spies = [
      vi.spyOn(gate.lit.geometry, 'dispose'),
      vi.spyOn(gate.lights.geometry, 'dispose'),
      vi.spyOn(gate.lit.material as MeshStandardMaterial, 'dispose'),
      vi.spyOn(gate.lights.material as MeshBasicMaterial, 'dispose'),
      vi.spyOn(gate.lit, 'dispose'),
      vi.spyOn(gate.lights, 'dispose'),
    ];

    gate.dispose();

    for (const spy of spies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
  });

  it('shares nothing between two gates', () => {
    const first = createToriiGate();
    const second = createToriiGate();

    // Nothing is cached at module scope, so disposing one gate can never leave
    // another drawing from freed buffers.
    expect(first.lit.geometry).not.toBe(second.lit.geometry);
    expect(first.lights.geometry).not.toBe(second.lights.geometry);
    expect(first.lit.material).not.toBe(second.lit.material);
    expect(first.lights.material).not.toBe(second.lights.material);
    expect(first.lit.geometry).not.toBe(first.lights.geometry);
    expect(first.lit.material).not.toBe(first.lights.material);

    first.dispose();
    second.dispose();
  });
});
