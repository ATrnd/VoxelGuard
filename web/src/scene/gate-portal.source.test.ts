/**
 * That the portal's shader is assembled from the maths module, and built for
 * the three that is installed.
 *
 * GLSL cannot be run here at all — there is no WebGL under Vitest and no GLSL
 * compiler either — so the shader is read as text, the way
 * `grid-floor.source.test.ts` reads the grid's. The reason is the same: the
 * maths module proves the arithmetic, and this proves the shader was handed the
 * same numbers, so what a test pins is what the screen draws.
 *
 * It also pins the three facts that were checked against the installed 0.187
 * rather than remembered. `#include <colorspace_fragment>` needs the prelude
 * three generates for a `ShaderMaterial` and for no `RawShaderMaterial`;
 * `gl_FragColor` is macro-aliased to three's own output so long as
 * `glslVersion` is left alone; and the chunk's read-modify-write hits the same
 * variable the shader wrote.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  FOLD2_POWER,
  FOLD2_SPEED,
  FOLD2_SWAY_SHARE,
  FOLD2_WAVELENGTH,
  FOLD2_WEIGHT,
  FOLD_POWER,
  FOLD_SPEED,
  FOLD_WAVELENGTH,
  FOLD_WEIGHT,
  INTERIOR_FLOOR,
  RAMP_FLOOR,
  RAMP_SPAN,
  RIM_FAR_FALLOFF,
  RIM_FAR_STRENGTH,
  RIM_NEAR_FALLOFF,
  RIM_NEAR_STRENGTH,
  STREAK_AMPLITUDE,
  STREAK_BASE,
  STREAK_CELL_HEIGHT,
  STREAK_CELL_WIDTH,
  STREAK_SPEED,
  SWAY_AMPLITUDE,
  SWAY_SPEED,
  SWAY_WAVELENGTH,
} from './gate-maths';
import { PORTAL_FRAGMENT_SHADER, PORTAL_VERTEX_SHADER, createGatePortal } from './gate-portal';
import { glslFloat } from './grid-floor';
import { HASH_DOT_X, HASH_DOT_Y, HASH_SCALE } from './grid-maths';

const SRC = fileURLToPath(new URL('.', import.meta.url));

function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

async function portalCode(): Promise<string> {
  return withoutComments(await readFile(`${SRC}gate-portal.ts`, 'utf8'));
}

const SHADER = withoutComments(PORTAL_VERTEX_SHADER + PORTAL_FRAGMENT_SHADER);

describe('the portal shader', () => {
  it('exists, so this test is about something', () => {
    expect(SHADER).toContain('edgeGlow');
    expect(SHADER).toContain('folds2');
    expect(SHADER).toContain('streak');
  });

  it('takes every constant from the maths module', () => {
    // Each of these is interpolated rather than typed, so the value the test
    // suite proves is the value compiled into the shader.
    for (const value of [
      SWAY_AMPLITUDE,
      SWAY_WAVELENGTH,
      SWAY_SPEED,
      FOLD_WAVELENGTH,
      FOLD_SPEED,
      FOLD2_WAVELENGTH,
      FOLD2_SPEED,
      FOLD2_SWAY_SHARE,
      STREAK_BASE,
      STREAK_AMPLITUDE,
      STREAK_CELL_WIDTH,
      STREAK_CELL_HEIGHT,
      STREAK_SPEED,
      RAMP_FLOOR,
      RAMP_SPAN,
      INTERIOR_FLOOR,
      FOLD_WEIGHT,
      FOLD_POWER,
      FOLD2_WEIGHT,
      FOLD2_POWER,
      RIM_NEAR_STRENGTH,
      RIM_NEAR_FALLOFF,
      RIM_FAR_STRENGTH,
      RIM_FAR_FALLOFF,
    ]) {
      expect(SHADER, `the shader must carry ${String(value)}`).toContain(glslFloat(value));
    }
  });

  it("shares the grid's hash rather than keeping a second copy", () => {
    for (const value of [HASH_DOT_X, HASH_DOT_Y, HASH_SCALE]) {
      expect(SHADER).toContain(glslFloat(value));
    }
  });

  it('interpolates them rather than writing them down', async () => {
    const code = await portalCode();
    const interpolations = code.match(/\$\{glslFloat\(/g) ?? [];

    // Counted, so adding a hard-coded value alongside the interpolated ones is
    // caught too.
    expect(interpolations.length).toBeGreaterThanOrEqual(24);
  });

  it('writes down none of the values that travel as uniforms', async () => {
    const code = await portalCode();
    const shaderOnly = code.slice(
      code.indexOf('PORTAL_VERTEX_SHADER'),
      code.indexOf('export interface GatePortal'),
    );

    // The wall's size, its opacity and its colour all arrive as uniforms.
    // Finding one of their values in the GLSL would mean a second copy had
    // been typed in — and the one in the shader would be the one that drew.
    for (const forbidden of ['224', '244', '0.75', '0x3ee07a', '0xf5b041', '35.84', '39.04']) {
      expect(shaderOnly, `the shader must not hard-code ${forbidden}`).not.toContain(forbidden);
    }
    // And it must actually use them.
    for (const used of ['uSize', 'uOpacity', 'uColor', 'uTime']) {
      expect(shaderOnly).toContain(used);
    }
  });

  it('is built for three 0.187 and not against it', () => {
    // three macro-aliases `gl_FragColor` to its own output whenever
    // `glslVersion` is left alone, so declaring one here would collide.
    expect(SHADER).toContain('gl_FragColor');
    expect(SHADER).not.toContain('out vec4');
    expect(SHADER).not.toContain('#version');
    // The one include, at the end, after the colour has been written.
    expect(SHADER).toContain('#include <colorspace_fragment>');
    expect(SHADER.indexOf('#include <colorspace_fragment>')).toBeGreaterThan(
      SHADER.indexOf('gl_FragColor ='),
    );
    expect(SHADER).not.toContain('#extension');
  });

  it('is never a RawShaderMaterial and never sets a GLSL version', async () => {
    const code = await portalCode();

    // The include is resolved textually even for a raw material, but the raw
    // prefix omits the prelude that defines `linearToOutputTexel`, so a raw
    // material fails to compile rather than silently skipping the conversion.
    expect(code).toContain('ShaderMaterial');
    expect(code).not.toContain('RawShaderMaterial');
    expect(code).not.toContain('glslVersion');
    expect(code).not.toContain('GLSL3');
  });

  it("declares high float precision, as the grid's shader does", () => {
    expect(PORTAL_FRAGMENT_SHADER).toContain('precision highp float;');
  });

  it('passes the uv across rather than recomputing a position', () => {
    expect(PORTAL_VERTEX_SHADER).toContain('vUv = uv');
    expect(PORTAL_VERTEX_SHADER).toContain('projectionMatrix * modelViewMatrix');
    expect(PORTAL_FRAGMENT_SHADER).toContain('varying vec2 vUv;');
    // No tone-mapping step: the material opts out, so including the chunk
    // would convert twice.
    expect(SHADER).not.toContain('tonemapping_fragment');
  });
});

describe('the portal in the scene', () => {
  it('writes only the uniforms that are meant to change', async () => {
    const code = await portalCode();
    const assignments = code.match(/\.value = /g) ?? [];

    // Exactly one: `uTime`, driven from the frame loop. The colour changes
    // through the `Color` object the uniform already holds, so there is no
    // second thing to keep in step.
    expect(assignments).toHaveLength(1);
    expect(code).toContain('uniform.value = portalTime(seconds)');
  });

  it('is added to no scene by itself', async () => {
    const code = await portalCode();

    // The scene does the adding, on its own line, so what is in the scene can
    // be read in one place.
    expect(code).not.toContain('scene.add');
    expect(code).not.toContain('new Scene');
  });

  it('holds no clock of its own', async () => {
    const code = await portalCode();

    // The time comes from the frame loop, which already caps a long frame.
    for (const forbidden of ['requestAnimationFrame', 'Date.now', 'setInterval', 'new Clock']) {
      expect(code, `the portal must not use ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('builds a mesh that is not a group, a light or a camera', () => {
    const portal = createGatePortal();

    expect(portal.mesh.type).toBe('Mesh');
    expect(portal.mesh.children).toHaveLength(0);

    portal.dispose();
  });
});
