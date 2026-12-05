/**
 * The torii gate: 233 boxes drawn as two instanced meshes over a unit cube.
 *
 * Decision 2 of `docs/visual-spec/03-torii-gate.md`: 225 lit boxes and 8 light
 * boxes, the colour carried **per instance**, two draw calls. The shape itself
 * is not written here at all — it comes from `assets/torii.ts`, which reads the
 * brief's own data file, and every placement comes from `gate-maths.ts`, which
 * a test can reach without a renderer.
 *
 * Two materials, both written out rather than inherited. The brief's values
 * were measured through a library that supplies its own defaults and this
 * codebase has none, so a setting left out would be three's default and not the
 * brief's.
 *
 * The lit material's own colour is **pure white**, and that is the one setting
 * worth knowing the reason for: three multiplies the per-instance colour by the
 * material's, so any other value would tint the whole gate at once.
 */

import {
  BoxGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';

import { LIGHT_MATERIAL, TORII_GATE, type ToriiBox } from '../assets/torii';

import { placeBox } from './gate-maths';

/** The lit boxes: rough, unpolished, flat shaded, nothing glowing. */
export const LIT_ROUGHNESS = 0.75;
export const LIT_METALNESS = 0;
/** White, so the per-instance colour arrives untinted. */
export const LIT_COLOUR = 0xffffff;

export interface ToriiGate {
  /** The 225 lit boxes, each carrying its own colour. */
  readonly lit: InstancedMesh;
  /** The 8 pillar lights: one unlit colour, exempt from tone mapping. */
  readonly lights: InstancedMesh;
  dispose(): void;
}

/** The x axis, reused for every tilt rather than allocated per box. */
const X_AXIS = new Vector3(1, 0, 0);

/**
 * One box's matrix: placed, tilted, then scaled from the unit cube.
 *
 * `compose` applies scale, then rotation, then translation, which is the order
 * the data means — the tilt turns the box about its own centre after that
 * centre has been swung about the plaque's pivot by `placeBox`.
 */
function matrixFor(
  box: ToriiBox,
  into: Matrix4,
  position: Vector3,
  turn: Quaternion,
  scale: Vector3,
): Matrix4 {
  const placed = placeBox(box);

  position.set(placed.position.x, placed.position.y, placed.position.z);
  turn.setFromAxisAngle(X_AXIS, placed.rotationX);
  scale.set(placed.scale.x, placed.scale.y, placed.scale.z);

  return into.compose(position, turn, scale);
}

function fillMesh(mesh: InstancedMesh, boxes: readonly ToriiBox[], withColour: boolean): void {
  const matrix = new Matrix4();
  const position = new Vector3();
  const turn = new Quaternion();
  const scale = new Vector3();
  const colour = new Color();

  for (const [index, box] of boxes.entries()) {
    mesh.setMatrixAt(index, matrixFor(box, matrix, position, turn, scale));

    if (withColour) {
      // The data's hex, decoded from sRGB to linear by colour management —
      // which is what makes a pillar read as #f0f0f0 on screen after the
      // renderer's tone mapping rather than as something lighter.
      mesh.setColorAt(index, colour.set(box.material));
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor !== null) {
    mesh.instanceColor.needsUpdate = true;
  }

  // Both set rather than left alone: shadows are off everywhere in this scene,
  // so turning one on later has to be a visible change to these lines.
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // The gate is the thing the camera is always looking at, and it is one
  // object as far as the frustum is concerned, so testing it only costs.
  mesh.frustumCulled = false;
}

export function createToriiGate(): ToriiGate {
  const litBoxes = TORII_GATE.boxes.filter((box) => box.material !== LIGHT_MATERIAL);
  const lightBoxes = TORII_GATE.boxes.filter((box) => box.material === LIGHT_MATERIAL);

  // A unit cube each. They are the same shape, but each mesh owning its own
  // means disposing one cannot leave the other drawing from freed buffers.
  const litGeometry = new BoxGeometry(1, 1, 1);
  const lightGeometry = new BoxGeometry(1, 1, 1);

  const litMaterial = new MeshStandardMaterial({
    color: LIT_COLOUR,
    roughness: LIT_ROUGHNESS,
    metalness: LIT_METALNESS,
    // Flat shaded: each face takes one normal, so a voxel reads as a voxel
    // rather than as a rounded block.
    flatShading: true,
    // Nothing on the gate emits light. The pillar lights below only look as if
    // they do.
    emissive: new Color(0x000000),
    emissiveIntensity: 0,
    // Tone mapped by the renderer's ACES curve, which is what the brief's
    // values were measured through.
    toneMapped: true,
    fog: false,
  });

  const lightMaterial = new MeshBasicMaterial({
    // Taken from the data file's own `lightColor` rather than retyped here.
    color: new Color(TORII_GATE.lightColour),
    // Off, so the screen receives #3ee07a exactly however bright the rest of
    // the scene becomes.
    toneMapped: false,
    fog: false,
  });

  const lit = new InstancedMesh(litGeometry, litMaterial, litBoxes.length);
  const lights = new InstancedMesh(lightGeometry, lightMaterial, lightBoxes.length);

  fillMesh(lit, litBoxes, true);
  // No per-instance colour: all eight lights are the one colour by definition,
  // and a second copy of it on the instances would be multiplied by the
  // material's and come out darker.
  fillMesh(lights, lightBoxes, false);

  return {
    lit,
    lights,

    dispose(): void {
      litGeometry.dispose();
      lightGeometry.dispose();
      litMaterial.dispose();
      lightMaterial.dispose();
      // Releases the instance matrix and colour attributes, which are buffers
      // of their own and not part of either geometry.
      lit.dispose();
      lights.dispose();
    },
  };
}
