/**
 * The floor's mesh and material.
 *
 * Geometries, meshes and materials are plain objects in three — they need no
 * WebGL context — so unlike the renderer this part is tested rather than only
 * looked at. What a browser still has to judge is what the shader draws.
 */

import {
  AddEquation,
  Color,
  CustomBlending,
  FrontSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { describe, expect, it } from 'vitest';

import { VOXEL_SIZE } from './camera-limits';
import { createGridFloor, glslFloat } from './grid-floor';
import {
  BRIGHTNESS,
  CELL_VOXELS,
  EDGE_RADIUS_VOXELS,
  EDGE_SOFTNESS_VOXELS,
  GRID_RENDER_ORDER,
  HALO_STRENGTH,
  LINE_COLOUR,
  LINE_WIDTH_VOXELS,
  PLANE_LIFT_UNITS,
  PLANE_SIDE_UNITS,
  POOL_VOXELS,
  lineColourLinear,
} from './grid-maths';

function floorMaterial(): ShaderMaterial {
  const { mesh } = createGridFloor();
  return mesh.material as ShaderMaterial;
}

describe('the plane', () => {
  it("is one flat square of the brief's size, with no segments to spare", () => {
    const { mesh } = createGridFloor();
    const geometry = mesh.geometry as PlaneGeometry;

    expect(geometry).toBeInstanceOf(PlaneGeometry);
    expect(geometry.parameters.width).toBeCloseTo(PLANE_SIDE_UNITS, 9);
    expect(geometry.parameters.height).toBeCloseTo(PLANE_SIDE_UNITS, 9);
    expect(geometry.parameters.widthSegments).toBe(1);
    expect(geometry.parameters.heightSegments).toBe(1);
  });

  it('lies flat, face up, lifted clear of the floor', () => {
    const { mesh } = createGridFloor();

    // PlaneGeometry is built in the XY plane facing +Z.
    expect(mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 9);
    expect(mesh.rotation.y).toBe(0);
    expect(mesh.rotation.z).toBe(0);
    // 0.01 units up, against z-fighting with anything at y 0.
    expect(mesh.position.toArray()).toEqual([0, PLANE_LIFT_UNITS, 0]);
    expect(PLANE_LIFT_UNITS).toBe(0.01);
  });

  it('is drawn first and never culled', () => {
    const { mesh } = createGridFloor();

    // −10 now; the portal wall is to be +10.
    expect(mesh.renderOrder).toBe(GRID_RENDER_ORDER);
    expect(mesh.renderOrder).toBe(-10);
    expect(mesh.frustumCulled).toBe(false);
  });
});

describe('the material', () => {
  it('is a ShaderMaterial and never a RawShaderMaterial', () => {
    const material = floorMaterial();

    // This is not a style preference. three generates and prepends
    // `linearToOutputTexel` for every ShaderMaterial and for no
    // RawShaderMaterial, and the grid's colour is defined in terms of it.
    expect(material).toBeInstanceOf(ShaderMaterial);
    expect(material.isShaderMaterial).toBe(true);
    expect((material as { isRawShaderMaterial?: boolean }).isRawShaderMaterial).toBeUndefined();
    expect(material.glslVersion).toBeNull();
  });

  it('blends additively, written out rather than taken from a preset', () => {
    const material = floorMaterial();

    expect(material.transparent).toBe(true);
    expect(material.blending).toBe(CustomBlending);
    expect(material.blendEquation).toBe(AddEquation);
    expect(material.blendSrc).toBe(OneFactor);
    expect(material.blendDst).toBe(OneMinusSrcAlphaFactor);
  });

  it('tests depth but does not write it', () => {
    const material = floorMaterial();

    // Probed in the failing direction: both default to true, and depth write
    // left on would let the floor hide things standing on it.
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(false);
  });

  it('is unlit, single-sided and skips tone mapping', () => {
    const material = floorMaterial();

    // `toneMapped` defaults to true, so leaving it would push the colour
    // through ACES and the hex would no longer be the hex.
    expect(material.toneMapped).toBe(false);
    expect(material.side).toBe(FrontSide);
    expect(material.lights).toBe(false);
    expect(material.fog).toBe(false);
  });
});

describe('the uniforms', () => {
  it('are every value the brief lists, and nothing else', () => {
    const material = floorMaterial();

    expect(Object.keys(material.uniforms).sort()).toEqual([
      'uBrightness',
      'uColor',
      'uHalo',
      'uPool',
      'uRadius',
      'uSoft',
      'uSpacing',
      'uThickness',
      'uVoxel',
    ]);
  });

  it('carry the numbers from the maths module, not their own copies', () => {
    const { uniforms } = floorMaterial();

    expect(uniforms.uVoxel?.value).toBe(VOXEL_SIZE);
    expect(uniforms.uSpacing?.value).toBe(CELL_VOXELS);
    expect(uniforms.uThickness?.value).toBe(LINE_WIDTH_VOXELS);
    expect(uniforms.uBrightness?.value).toBe(BRIGHTNESS);
    expect(uniforms.uHalo?.value).toBe(HALO_STRENGTH);
    expect(uniforms.uRadius?.value).toBe(EDGE_RADIUS_VOXELS);
    expect(uniforms.uSoft?.value).toBe(EDGE_SOFTNESS_VOXELS);
    expect(uniforms.uPool?.value).toBe(POOL_VOXELS);
  });

  it('hold the line colour linear, which is what the output conversion expects', () => {
    const colour = floorMaterial().uniforms.uColor?.value as Color;
    const expected = lineColourLinear();

    expect(colour).toBeInstanceOf(Color);
    // Converted on construction, because colour management is on. three hands
    // the shader these linear channels, and `linearToOutputTexel` turns them
    // back into the sRGB hex on the way out.
    expect(colour.r).toBeCloseTo(expected.r, 6);
    expect(colour.g).toBeCloseTo(expected.g, 6);
    expect(colour.b).toBeCloseTo(expected.b, 6);
    expect(colour.r).toBeCloseTo(0.048, 3);
    expect(colour.g).toBeCloseTo(0.745, 3);
    expect(colour.b).toBeCloseTo(0.195, 3);
    // And it is still the brief's hex when read back.
    expect(colour.getHex()).toBe(LINE_COLOUR);
    expect(colour.getHex()).toBe(0x3ee07a);
  });
});

describe('disposing the floor', () => {
  it('gives up both the geometry and the material', () => {
    const floor = createGridFloor();
    const geometry = floor.mesh.geometry;
    const material = floor.mesh.material as ShaderMaterial;
    let disposed = 0;

    geometry.addEventListener('dispose', () => {
      disposed += 1;
    });
    material.addEventListener('dispose', () => {
      disposed += 1;
    });

    floor.dispose();

    expect(disposed).toBe(2);
  });

  it('builds a fresh floor each time, so two scenes cannot share one', () => {
    expect(createGridFloor().mesh).not.toBe(createGridFloor().mesh);
  });
});

describe('writing a number for GLSL', () => {
  it('gives a whole number a decimal point, which GLSL ES requires', () => {
    // GLSL ES has no implicit int-to-float conversion, so `5` would not
    // compile where a float is wanted.
    expect(glslFloat(5)).toBe('5.0');
    expect(glslFloat(1)).toBe('1.0');
    expect(glslFloat(0)).toBe('0.0');
  });

  it('leaves a fraction alone', () => {
    expect(glslFloat(1.5)).toBe('1.5');
    expect(glslFloat(0.45)).toBe('0.45');
    expect(glslFloat(43758.5453)).toBe('43758.5453');
  });
});
