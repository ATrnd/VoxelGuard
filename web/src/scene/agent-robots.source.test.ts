/**
 * That `agent-robots.ts` writes out none of the robots' numbers itself.
 *
 * The arrangement this guards is the one `gate-portal.source.test.ts` already
 * guards for the gate: a `WebGLRenderer` cannot be built under Vitest, so the
 * numbers live in `agent-maths.ts` where a test can reach them, and the drawing
 * code is assembled from its exports. The weakness is that nothing stops
 * someone typing `0.12` next to the import — so this reads the file as text.
 *
 * A colour is the case that matters most. Every hex the brief states is in the
 * data and reached through `lookColour`; one typed here would still draw
 * correctly today and then quietly disagree with the data the day it changed.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/** `web/src/scene/` */
const HERE = fileURLToPath(new URL('.', import.meta.url));

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

async function robotCode(): Promise<string> {
  return withoutComments(await readFile(`${HERE}agent-robots.ts`, 'utf8'));
}

describe('the robots as drawn', () => {
  it('takes every number from agent-maths', async () => {
    const code = await robotCode();

    // The functions and constants the drawing cannot do without. A value
    // removed from this import list and typed instead would fail the absence
    // checks below, and a function dropped would fail here.
    for (const name of [
      'bobUnits',
      'easeOutCubic',
      'flameCellToRobotVoxels',
      'flameColourAt',
      'flameCubeCentre',
      'flameHeat',
      'flameK',
      'flameN',
      'flameOut',
      'flameSeed',
      'hiddenAtPortal',
      'lookColour',
      'lookFace',
      'lookLights',
      'markerColour',
      'markerHeightUnits',
      'markerSpinRadians',
      'slotXVoxels',
      'walkInDurationMs',
      'walkPosition',
      'LEAVE_MS',
      'MARKER_BASE_UNITS',
      'MARKER_CUBE_SIZE_UNITS',
      'RING_COLOUR',
      'RING_HEIGHT_UNITS',
      'RING_INNER_UNITS',
      'RING_OPACITY',
      'RING_OUTER_UNITS',
      'RING_SEGMENTS',
      'SLOTS_UNITS',
      'SLOT_COUNT',
      'SPAWN_UNITS',
    ]) {
      expect(code, `agent-robots.ts must use ${name}`).toContain(name);
    }
  });

  it('writes out no colour of its own', async () => {
    const code = await robotCode();

    // Every hex in the brief's "Looks" table, the marker's three and the
    // ring's — none may appear here. Pure white is allowed and asserted
    // separately below, because a material's own colour has to be white for
    // the per-instance colour to arrive untinted.
    for (const hex of [
      '#b9bcc0',
      '#9a9ea4',
      '#2667ff',
      '#dceaff',
      '#46464f',
      '#57575f',
      '#3ee07a',
      '#ff3b3b',
      '#9fb4c4',
      '#0090ff',
      '#ff6a3d',
      '#c0c7d0',
      '#f2c94c',
      '#ff5a5a',
      '0x3ee07a',
      '0xf5b041',
    ]) {
      expect(code, `agent-robots.ts must not write ${hex}`).not.toContain(hex);
    }
  });

  it("writes out none of the brief's own figures", async () => {
    const code = await robotCode();

    // The motion, the marker and the ring, as the brief states them. Each one
    // has a named export, so its appearance here would be a second copy.
    for (const value of [
      '0.12', // the bob's amplitude
      '2.2', // the marker's bob rate
      '0.25', // the marker's bob
      '0.62', // the marker cube
      '0.6696', // the marker's pitch
      '9.6', // the marker's base
      '0.9', // the marker's spin, and the walk's first 900 ms as seconds
      '900',
      '450',
      '800',
      '0.02', // hidden at the portal
      '2.2,', // the ring's inner radius in units
      '2.6',
      '0.03', // the ring's height
      '0.85', // the ring's opacity, and the body's roughness
      '0.75',
      '1.8', // the flame cell
      '9.9', // the flame mount
      '0.35',
      '0.24',
    ]) {
      expect(code, `agent-robots.ts must not write ${value}`).not.toContain(value);
    }
  });

  it('writes out no slot position', async () => {
    const code = await robotCode();

    // -40, 0, 96 and 40, 0, 96 are the slots; the bob's phase is a slot's x,
    // which is why `slotXVoxels` exists rather than a comparison on the slot
    // index.
    expect(code).not.toContain('-40');
    expect(code).not.toContain('96');
    expect(code).not.toMatch(/slot === 0/);
    expect(code).not.toMatch(/slot === 1/);
  });

  it('keeps its materials white so the instance colour is the colour', async () => {
    const code = await robotCode();

    // The one colour it may name, and it comes from `agent-maths.ts` too.
    expect(code).toContain('BODY_MATERIAL_COLOUR');
    expect(code).not.toContain('0xffffff');
  });

  it('owns no clock of its own', async () => {
    const code = await robotCode();

    // Decision 9: one clock drives everything, and it arrives through
    // `update(seconds)`. A second source of time here would let the flame and
    // the walk disagree, and would stop a test stepping either.
    for (const forbidden of [
      'Date.now',
      'performance.now',
      'requestAnimationFrame',
      'setInterval',
      'setTimeout',
      'new Clock',
    ]) {
      expect(code, `agent-robots.ts must not use ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('adds nothing to a scene and builds no renderer', async () => {
    const code = await robotCode();

    // It hands back meshes; what holds them is `game-scene.ts`'s business.
    expect(code).not.toContain('scene.add');
    expect(code).not.toContain('WebGLRenderer');
  });

  it('shuffles nothing and decides no cast', async () => {
    const code = await robotCode();

    // Which agent takes which slot is the game's decision, made in
    // `game/cast.ts`. The scene is told, and a `Math.random` here would be the
    // scene deciding.
    expect(code).not.toContain('Math.random');
    expect(code).not.toContain('shuffle');
  });

  it('reads no service and holds no role', async () => {
    const code = await robotCode();

    // The scene layer imports no service — the lint boundary says so too, and
    // this says it about the one file most likely to want one.
    expect(code).not.toContain('services');
    expect(code).not.toContain('agentCount');
    for (const word of ['legit', 'villain', 'stranger', 'roleKnowledge']) {
      // `villain` is a *look*, named by agent-maths; the scene never learns a
      // role. The look arrives already decided, as a plain string.
      if (word === 'villain') continue;

      expect(code, `agent-robots.ts must not mention ${word}`).not.toContain(word);
    }
  });
});
