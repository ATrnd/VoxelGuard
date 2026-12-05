/**
 * That the shader is assembled from the maths module, and that the grid never
 * moves.
 *
 * GLSL cannot be run here at all — there is no WebGL under Vitest and no GLSL
 * compiler either — so the shader is read as text, the way
 * `game-scene.source.test.ts` reads the renderer. Two things make that worth
 * doing rather than hoping.
 *
 * The first is decision 7. The maths module proves the arithmetic; this proves
 * the shader was given the same numbers, so what a test pins is what the
 * screen draws. A number typed into the GLSL would be a second copy, free to
 * drift from the one under test, and the by-hand check would be the only thing
 * left that could notice.
 *
 * The second is decision 2. The grid is static, and a later change adding a
 * clock or a uniform write is the likeliest way for that to stop being true.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { GRID_FRAGMENT_SHADER, GRID_VERTEX_SHADER, glslFloat } from './grid-floor';
import {
  AA_PIXELS,
  EDGE_WOBBLE,
  HALO_WIDTH_MULTIPLE,
  HASH_DOT_X,
  HASH_DOT_Y,
  HASH_SCALE,
  NOISE_CIRCLE_RADIUS,
  NOISE_OFFSET_X,
  NOISE_OFFSET_Y,
  POOL_FLOOR,
} from './grid-maths';

const SRC = fileURLToPath(new URL('.', import.meta.url));

function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

async function floorCode(): Promise<string> {
  return withoutComments(await readFile(`${SRC}grid-floor.ts`, 'utf8'));
}

async function sceneCode(): Promise<string> {
  return withoutComments(await readFile(`${SRC}game-scene.ts`, 'utf8'));
}

const SHADER = withoutComments(GRID_VERTEX_SHADER + GRID_FRAGMENT_SHADER);

describe('the shader', () => {
  it('exists, so this test is about something', () => {
    expect(SHADER).toContain('gridLines');
    expect(SHADER).toContain('gridHalo');
  });

  it('takes every shared constant from the maths module', () => {
    // Each of these is interpolated rather than typed, so the value the test
    // suite proves is the value compiled into the shader.
    for (const value of [
      AA_PIXELS,
      HALO_WIDTH_MULTIPLE,
      EDGE_WOBBLE,
      POOL_FLOOR,
      NOISE_CIRCLE_RADIUS,
      NOISE_OFFSET_X,
      NOISE_OFFSET_Y,
      HASH_DOT_X,
      HASH_DOT_Y,
      HASH_SCALE,
    ]) {
      expect(SHADER, `the shader must carry ${String(value)}`).toContain(glslFloat(value));
    }
  });

  it('interpolates them rather than writing them down', async () => {
    const code = await floorCode();

    // The source holds `${glslFloat(...)}` and not the digits. Counted, so
    // that adding a hard-coded value alongside is caught too.
    const interpolations = code.match(/\$\{glslFloat\(/g) ?? [];

    expect(interpolations.length).toBeGreaterThanOrEqual(10);
  });

  it('writes down none of the values that travel as uniforms', async () => {
    const code = await floorCode();
    const shaderOnly = code.slice(code.indexOf('GRID_VERTEX_SHADER'), code.indexOf('GridFloor'));

    // The cell size, line width, brightness, halo strength, radius, softness
    // and pool all arrive as uniforms. Finding one of their values in the
    // GLSL would mean a second copy had been typed in.
    for (const forbidden of ['47.3', '1.55', '0.25', '0.35', '880', '501', '420', '0.16']) {
      expect(shaderOnly, `the shader must not hard-code ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('is built for three 0.187 and not against it', () => {
    // three macro-aliases `gl_FragColor` to its own output whenever
    // `glslVersion` is left alone, so declaring one here would collide.
    expect(SHADER).toContain('gl_FragColor');
    expect(SHADER).not.toContain('out vec4');
    expect(SHADER).not.toContain('#version');
    // `linearToOutputTexel` is generated for a ShaderMaterial and for no
    // RawShaderMaterial. The colour is converted before it is scaled.
    expect(SHADER).toContain('linearToOutputTexel(vec4(uColor, 1.0)).rgb');
    // Derivatives are core in GLSL ES 3.00; `extensions.derivatives` no
    // longer exists in 0.187 and asking for it would be a dead line.
    expect(SHADER).toContain('dFdx');
    expect(SHADER).not.toContain('#extension');
  });

  it('declares high float precision, as decision 8 asks', () => {
    expect(GRID_FRAGMENT_SHADER).toContain('precision highp float;');
  });

  it('writes the falling smoothstep the way round GLSL defines', () => {
    // Decision 6: `smoothstep(a, b, x)` with a > b is undefined, so the
    // reversed edge is written as one minus the forward one.
    expect(SHADER).toContain('1.0 - smoothstep(drawW - aa, drawW + aa, g)');
    expect(SHADER).not.toContain('smoothstep(drawW + aa, drawW - aa');
  });

  it('draws nothing past the edge, and leaves alpha at zero', () => {
    expect(SHADER).toContain('discard');
    expect(SHADER).toContain('gl_FragColor = vec4(lineC * I, 0.0)');
  });

  it('reaches for no matrix the fragment stage does not have', () => {
    // three declares `modelMatrix` in the vertex stage only; the floor
    // position crosses as a varying instead.
    expect(GRID_VERTEX_SHADER).toContain('modelMatrix');
    expect(GRID_FRAGMENT_SHADER).not.toContain('modelMatrix');
    expect(GRID_FRAGMENT_SHADER).toContain('varying vec2 vP;');
  });
});

describe('the grid is static', () => {
  it('has no clock, no time and nothing to listen to', async () => {
    const code = await floorCode();

    // Decision 2. The grid does not drift, does not react to the hover light,
    // to a round starting, to agents or to selection.
    for (const forbidden of [
      'uTime',
      'Clock',
      'requestAnimationFrame',
      'addEventListener',
      'setInterval',
      'setTimeout',
      'Date.now',
    ]) {
      expect(code, `the floor must not use ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('writes no uniform after the material is built', async () => {
    const code = await floorCode();

    // Every uniform is set once, inside the material's own literal. An
    // assignment to `.value` anywhere would be something changing per frame.
    expect(code).not.toMatch(/\.value\s*=/);
    expect(code).not.toMatch(/uniforms\.\w+\s*=/);
  });

  it('is never named by the frame loop', async () => {
    const scene = await sceneCode();
    const frame = /function frame\(nowMs: number\): void \{([\s\S]*?)\n {2}\}/.exec(scene);

    expect(frame?.[1]).toBeDefined();
    expect(frame?.[1]).not.toContain('floor');
    expect(frame?.[1]).not.toContain('grid');
  });
});

describe('the floor in the scene', () => {
  it('is added beside the lights rather than folded in with them', async () => {
    const scene = await sceneCode();

    expect(scene).toContain('scene.add(rig.fill, rig.key, rig.rim, rig.hover)');
    expect(scene).toContain('scene.add(floor.mesh)');
  });

  it('is given up when the scene is', async () => {
    const scene = await sceneCode();

    expect(scene).toContain('floor.dispose()');
  });

  it('is not published to anything outside the scene layer', async () => {
    const barrel = await readFile(`${SRC}index.ts`, 'utf8');

    // The barrel stays narrow: nothing outside may import three, so nothing
    // outside may hold a mesh.
    expect(barrel).not.toContain('grid');
    expect(barrel).not.toContain('Floor');
  });
});
