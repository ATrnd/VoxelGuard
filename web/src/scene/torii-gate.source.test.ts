/**
 * How the gate, the portal and the pointer are wired into the scene.
 *
 * `createGameScene` builds a `WebGLRenderer` and there is no WebGL under
 * Vitest, so the wiring is read as text — the way `game-scene.source.test.ts`
 * reads the renderer's settings and `grid-floor.source.test.ts` reads the
 * floor's. Three things are worth holding this way.
 *
 * The **cursor**: `OrbitControls` writes `domElement.style.cursor` only when
 * its `cursorStyle` is `'grab'`, and the default is `'auto'`. So the gate's
 * `cursor = 'pointer'` survives exactly as long as nobody sets that property.
 * It is a version-sensitive fact, checked against the installed 0.187, and
 * this is the guard that notices if someone sets it.
 *
 * The **hover light's guard**: `game-scene` wrote `let hoverOn = false` and
 * forbade `hoverOn = true` to prove nothing turned the light on. This change
 * adds the caller the light was built for, and it must not weaken that: the
 * value is computed, so the forbidden literal still never appears.
 *
 * And what **crosses the handle**: an entry file may not import three, so a
 * mesh or a vector on the boundary would be a type the composition root is not
 * allowed to name.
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

async function pointerCode(): Promise<string> {
  return withoutComments(await readFile(`${SRC}gate-pointer.ts`, 'utf8'));
}

describe('the gate in the scene', () => {
  it('is added on its own line, beside the lights and the floor', async () => {
    const code = await sceneCode();

    // The existing two lines are untouched, and the gate and the portal are
    // two more — so what stands in this scene can be read in one place.
    expect(code).toContain('scene.add(rig.fill, rig.key, rig.rim, rig.hover)');
    expect(code).toContain('scene.add(floor.mesh)');
    expect(code).toContain('scene.add(gate.lit, gate.lights)');
    expect(code).toContain('scene.add(portal.mesh)');
  });

  it('is given up when the scene is, along with the portal and the pointer', async () => {
    const code = await sceneCode();
    const dispose = /dispose\(\): void \{([\s\S]*?)\n {4}\},/.exec(code);

    expect(dispose?.[1]).toBeDefined();
    for (const released of [
      'pointer.dispose()',
      'floor.dispose()',
      'gate.dispose()',
      'portal.dispose()',
      'controls.dispose()',
      'renderer.dispose()',
    ]) {
      expect(dispose?.[1], `the scene must release ${released}`).toContain(released);
    }
  });

  it('drives the portal from the frame loop and nothing else', async () => {
    const code = await sceneCode();
    const frame = /function frame\(nowMs: number\): void \{([\s\S]*?)\n {2}\}/.exec(code);

    expect(frame?.[1]).toBeDefined();
    // The portal is the one thing in this scene that moves every frame.
    expect(frame?.[1]).toContain('portal.setElapsedSeconds(nowMs / 1000)');
    // The gate itself does not: it is built once and stands still.
    expect(frame?.[1]).not.toContain('gate.');
  });
});

describe("the hover light's caller", () => {
  it('keeps the guard that was written before it existed', async () => {
    const code = await sceneCode();

    // The light still starts dark, and the literal that would prove nothing
    // turned it on still never appears — the value is computed from the rule.
    expect(code).toContain('let hoverOn = false');
    expect(code).not.toContain('hoverOn = true');
    expect(code).toContain('hoverLightTarget(pointerOnGate, gateState)');
  });

  it('comes on for the pointer and for nothing else', async () => {
    const code = await sceneCode();

    // No timer, no round, no arriving agent asks for this light.
    expect(code).not.toContain('setInterval');
    expect(code).not.toContain('setTimeout');
    const asks = code.match(/askForHoverLight/g) ?? [];
    // Declared once and handed to the pointer once.
    expect(asks).toHaveLength(2);
    expect(code).toContain('onHoverChange: askForHoverLight');
  });
});

describe('the pointer beside the controls', () => {
  it('never sets cursorStyle, which would fight the cursor', async () => {
    const [scene, pointer] = await Promise.all([sceneCode(), pointerCode()]);

    // `OrbitControls` touches the cursor only when `cursorStyle` is 'grab'.
    // Setting it anywhere would take the cursor back off the gate.
    expect(scene).not.toContain('cursorStyle');
    expect(pointer).not.toContain('cursorStyle');
  });

  it('never swallows an event the controls need', async () => {
    const pointer = await pointerCode();

    // A drag must still orbit. The threshold suppresses the click; nothing
    // here suppresses the gesture.
    expect(pointer).not.toContain('preventDefault');
    expect(pointer).not.toContain('stopPropagation');
    expect(pointer).not.toContain('stopImmediatePropagation');
    expect(pointer).not.toContain('capture: true');
  });

  it('adds nothing to the scene, so nothing can be drawn by accident', async () => {
    const pointer = await pointerCode();

    // Decision 3 wants a box test, not an invisible mesh.
    expect(pointer).not.toContain('scene.add');
    expect(pointer).not.toContain('new Mesh');
    expect(pointer).toContain('new Box3()');
  });

  it('removes exactly the listeners it adds', async () => {
    const pointer = await pointerCode();
    const added = pointer.match(/addEventListener\('([a-z]+)'/g) ?? [];
    const removed = pointer.match(/removeEventListener\('([a-z]+)'/g) ?? [];

    expect(added.length).toBeGreaterThan(0);
    expect(removed).toHaveLength(added.length);
    expect(new Set(removed.map((call) => call.replace('remove', 'add')))).toEqual(new Set(added));
  });
});

describe('what crosses the handle', () => {
  it('publishes the gate as two plain members', async () => {
    const code = await sceneCode();
    const handle = /export interface GameScene \{([\s\S]*?)\n\}/.exec(code);

    expect(handle?.[1]).toBeDefined();
    expect(handle?.[1]).toContain('setGateState(state: GateState): void');
    for (const leak of ['Mesh', 'Vector3', 'Object3D', 'InstancedMesh', 'Box3', 'Color']) {
      expect(handle?.[1], `GameScene must not publish ${leak}`).not.toContain(leak);
    }
  });

  it('takes the click as a callback with no payload', async () => {
    const code = await sceneCode();
    const options = /export interface GameSceneOptions \{([\s\S]*?)\n\}/.exec(code);

    expect(options?.[1]).toBeDefined();
    expect(options?.[1]).toContain('onGateClicked?: () => void');
    for (const leak of ['PointerEvent', 'Mesh', 'Vector', 'Raycaster']) {
      expect(options?.[1], `GameSceneOptions must not name ${leak}`).not.toContain(leak);
    }
  });

  it('keeps the barrel narrow', async () => {
    const barrel = await readFile(`${SRC}index.ts`, 'utf8');

    // A state type and nothing else: no mesh, no material, no collider.
    expect(barrel).toContain('GateState');
    for (const leak of ['torii', 'Torii', 'Portal', 'Pointer', 'Collider', 'Mesh']) {
      expect(barrel, `the barrel must not publish ${leak}`).not.toContain(leak);
    }
  });

  it('logs the click on the page and opens nothing', async () => {
    const page = withoutComments(await readFile(`${SRC}../game-page.ts`, 'utf8'));

    expect(page).toContain('onGateClicked');
    expect(page).toContain('gate clicked');
    // No placeholder interface, which `openspec/config.yaml` forbids.
    for (const forbidden of ['createElement', 'innerHTML', 'appendChild', 'dialog']) {
      expect(page, `the page must not build ${forbidden}`).not.toContain(forbidden);
    }
  });
});
