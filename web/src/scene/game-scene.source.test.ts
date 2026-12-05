/**
 * That every renderer setting the brief names is set, and that the scene does
 * nothing the brief forbids.
 *
 * Read as text rather than imported, the way `services/wallet.source.test.ts`
 * reads the wallet port: `createGameScene` builds a `WebGLRenderer`, and there
 * is no WebGL under Vitest, so a test that imported and called it could not get
 * as far as the first setting. What a browser can judge — that the result looks
 * right — the by-hand check judges. What it cannot judge is a setting quietly
 * left to a library default, which is exactly what this catches.
 *
 * The brief is explicit about why this matters: its values were measured
 * through a library that supplies its own defaults, and this codebase has none.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('.', import.meta.url));

function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

async function sceneCode(): Promise<string> {
  return withoutComments(await readFile(`${SRC}game-scene.ts`, 'utf8'));
}

describe('the renderer', () => {
  it('exists, so this test is about something', async () => {
    expect(await sceneCode()).toContain('createGameScene');
  });

  it('sets every setting the brief lists, rather than inheriting it', async () => {
    const code = await sceneCode();

    for (const setting of [
      'antialias: true',
      'alpha: true',
      "powerPreference: 'high-performance'",
      'outputColorSpace = SRGBColorSpace',
      'ColorManagement.enabled = true',
      'toneMapping = ACESFilmicToneMapping',
      'toneMappingExposure = 1',
      'shadowMap.enabled = false',
      'setPixelRatio(pixelRatioFor(',
      'requestAnimationFrame',
    ]) {
      expect(code, `game-scene.ts must set ${setting}`).toContain(setting);
    }
  });

  it('turns no shadow on, anywhere', async () => {
    const code = await sceneCode();

    for (const forbidden of ['shadowMap.enabled = true', 'castShadow = true', 'receiveShadow']) {
      expect(code, `game-scene.ts must not set ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('adds no fog, sky, horizon, environment map or post-processing', async () => {
    const code = await sceneCode();

    // Each of these is named in the brief as deliberately absent. A `Fog` or an
    // `EffectComposer` arriving later should have to delete a line here.
    for (const forbidden of [
      'new Fog',
      'FogExp2',
      'EffectComposer',
      'UnrealBloomPass',
      'PMREMGenerator',
      'RoomEnvironment',
      'ShaderPass',
    ]) {
      expect(code, `game-scene.ts must not add ${forbidden}`).not.toContain(forbidden);
    }
    // Both are set to null, which is the point: named, not merely omitted.
    expect(code).toContain('scene.fog = null');
    expect(code).toContain('scene.environment = null');
  });

  it('fills the window with a fixed canvas and keeps the vertical field of view', async () => {
    const code = await sceneCode();

    expect(code).toContain("position = 'fixed'");
    expect(code).toContain("inset = '0'");
    expect(code).toContain('window.innerWidth');
    expect(code).toContain('window.innerHeight');
    expect(code).toContain('camera.aspect =');
    expect(code).toContain('updateProjectionMatrix');
    // The field of view is set once from the brief and never recomputed on
    // resize — that is what makes a resize change the sides and nothing else.
    expect(code).not.toMatch(/camera\.fov\s*=/);
  });
});

describe('the controls', () => {
  it('set every control setting the brief lists', async () => {
    const code = await sceneCode();

    for (const setting of [
      'enableDamping = true',
      'dampingFactor = DAMPING_FACTOR',
      'rotateSpeed = 1',
      'zoomSpeed = 1',
      'panSpeed = 1',
      'enableRotate = true',
      'enableZoom = true',
      'enablePan = true',
      'screenSpacePanning = true',
      'MOUSE.ROTATE',
      'MOUSE.DOLLY',
      'MOUSE.PAN',
      'TOUCH.ROTATE',
      'TOUCH.DOLLY_PAN',
      'autoRotate = false',
      'zoomToCursor = false',
      'minDistance = MIN_DISTANCE',
      'maxDistance = MAX_DISTANCE',
      'minPolarAngle = MIN_POLAR_ANGLE',
      'maxPolarAngle = MAX_POLAR_ANGLE',
      'minAzimuthAngle = Number.NEGATIVE_INFINITY',
      'maxAzimuthAngle = Number.POSITIVE_INFINITY',
    ]) {
      expect(code, `game-scene.ts must set ${setting}`).toContain(setting);
    }
  });

  it('leaves the keys off, the way three 0.187 means it', async () => {
    const code = await sceneCode();

    // `enableKeys` does not exist any more, so setting it would be a line that
    // reads like a guard and does nothing. Keys stay off by never listening.
    expect(code).not.toContain('enableKeys');
    expect(code).not.toContain('listenToKeyEvents');
  });

  it('is constructed with the canvas, so connect() is never called bare', async () => {
    const code = await sceneCode();

    expect(code).toContain('new OrbitControls(camera, canvas)');
    expect(code).not.toMatch(/controls\.connect\(\s*\)/);
  });

  it('gives up its listener and its context when disposed', async () => {
    const code = await sceneCode();

    expect(code).toContain('cancelAnimationFrame');
    expect(code).toContain('controls.dispose()');
    expect(code).toContain('renderer.dispose()');
  });
});

describe('the handle', () => {
  it('hands out nothing from three', async () => {
    const code = await sceneCode();
    const handle = /export interface GameScene \{([\s\S]*?)\n\}/.exec(code);

    expect(handle?.[1]).toBeDefined();
    // Four plain members. An entry file may not import three, so handing back
    // the renderer, the camera or the controls would put a type at the
    // boundary that the composition root is not allowed to name.
    for (const member of ['pose(', 'resize(', 'setHoverLight(', 'dispose(']) {
      expect(handle?.[1]).toContain(member);
    }
    for (const leak of ['renderer', 'controls', 'camera:', 'Vector3', 'Object3D', 'WebGL']) {
      expect(handle?.[1], `GameScene must not publish ${leak}`).not.toContain(leak);
    }
  });

  it('reports a pose in plain numbers', async () => {
    const code = await sceneCode();
    const pose = /export interface ScenePose \{([\s\S]*?)\n\}/.exec(code);

    expect(pose?.[1]).toBeDefined();
    expect(pose?.[1]).toContain('distance: number');
    expect(pose?.[1]).toContain('polarDegrees: number');
    expect(pose?.[1]).not.toContain('Vector3');
    expect(pose?.[1]).not.toContain('Euler');
  });

  it('resizes without moving the camera', async () => {
    const code = await sceneCode();
    const fit = /function fitToWindow\(\): void \{([\s\S]*?)\n {2}\}/.exec(code);

    expect(fit?.[1]).toBeDefined();
    expect(fit?.[1]).toContain('camera.aspect');
    // A resize changes how much is visible at the sides and nothing else: it
    // must not touch the pose, and must not recompute the field of view.
    for (const forbidden of ['camera.position', 'controls.target', 'camera.fov']) {
      expect(fit?.[1], `a resize must not touch ${forbidden}`).not.toContain(forbidden);
    }
  });
});

describe('the camera', () => {
  it('moves only when the player moves it', async () => {
    const code = await sceneCode();

    // No auto-rotation, no easing of the camera toward anything, no aiming it
    // at an arriving agent. The only writes to its position are the start pose
    // and the limit snap-back, which slides it with the focus point.
    expect(code).not.toContain('autoRotate = true');
    expect(code).not.toContain('camera.lookAt');
    expect(code).not.toContain('.lerp(');
    expect(code).not.toContain('setInterval');
    expect(code).not.toContain('setTimeout');
  });

  it('takes no pose from the address bar', async () => {
    const code = await sceneCode();

    // The prototype's `&cam=` was a dev tool and the brief rules it out: the
    // start pose is the brief's and cannot be talked out of it.
    for (const forbidden of ['location.search', 'URLSearchParams', 'cam=', 'location.hash']) {
      expect(code, `game-scene.ts must not read ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('starts the hover light at rest and turns it on for nobody', async () => {
    const code = await sceneCode();

    // The gate does not exist yet. The light and its ease are built; the
    // caller is the gate change's to add.
    expect(code).toContain('let hoverOn = false');
    expect(code).not.toContain('hoverOn = true');
  });

  it('lights the world and not the camera', async () => {
    const code = await sceneCode();

    expect(code).toContain('scene.add(rig.fill, rig.key, rig.rim, rig.hover)');
    expect(code).not.toContain('camera.add(');
  });
});
