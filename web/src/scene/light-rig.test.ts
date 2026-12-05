/**
 * The light rig, checked against the brief light by light.
 *
 * Lights are plain objects in three — they need no WebGL context — so this is
 * the one part of the scene that can be proven here rather than by eye. What a
 * browser still has to judge is the *result*: which faces come out brightest.
 */

import { describe, expect, it } from 'vitest';

import { HOVER_LIGHT_INTENSITY } from './camera-limits';
import {
  FILL_GROUND_COLOUR,
  FILL_INTENSITY,
  FILL_SKY_COLOUR,
  HOVER_COLOUR,
  HOVER_DECAY,
  HOVER_DISTANCE,
  HOVER_POSITION,
  KEY_COLOUR,
  KEY_INTENSITY,
  KEY_POSITION,
  RIM_COLOUR,
  RIM_INTENSITY,
  RIM_POSITION,
  createLightRig,
  stepHoverLight,
} from './light-rig';

describe('the fill light', () => {
  it("is a white sky over the brief's dark ground tone, at 0.7", () => {
    const { fill } = createLightRig();

    expect(fill.color.getHex()).toBe(FILL_SKY_COLOUR);
    expect(fill.color.getHex()).toBe(0xffffff);
    expect(fill.groundColor.getHex()).toBe(FILL_GROUND_COLOUR);
    expect(fill.groundColor.getHex()).toBe(0x20222a);
    expect(fill.intensity).toBe(FILL_INTENSITY);
    expect(fill.intensity).toBe(0.7);
  });

  it('points up', () => {
    expect(createLightRig().fill.position.toArray()).toEqual([0, 1, 0]);
  });
});

describe('the key and rim lights', () => {
  it('are both white, the key at 1.0 and the rim weak at 0.35', () => {
    const { key, rim } = createLightRig();

    expect(key.color.getHex()).toBe(KEY_COLOUR);
    expect(key.intensity).toBe(KEY_INTENSITY);
    expect(rim.color.getHex()).toBe(RIM_COLOUR);
    expect(rim.intensity).toBe(RIM_INTENSITY);
    // The rim is the weaker of the two by a wide margin — it shapes an edge,
    // it does not light a face.
    expect(rim.intensity).toBeLessThan(key.intensity / 2);
  });

  it('come from the front-right above and the back-left', () => {
    const { key, rim } = createLightRig();

    expect(key.position.toArray()).toEqual([8, 16, 10]);
    expect(rim.position.toArray()).toEqual([-10, 6, -6]);
    // Which is what makes the brief's by-hand check meaningful: front and
    // right faces brightest, left darker, undersides darkest.
    expect(KEY_POSITION.x).toBeGreaterThan(0);
    expect(KEY_POSITION.z).toBeGreaterThan(0);
    expect(RIM_POSITION.x).toBeLessThan(0);
    expect(RIM_POSITION.z).toBeLessThan(0);
  });

  it('both aim at the origin', () => {
    const { key, rim } = createLightRig();

    expect(key.target.position.toArray()).toEqual([0, 0, 0]);
    expect(rim.target.position.toArray()).toEqual([0, 0, 0]);
  });
});

describe('the gate hover light', () => {
  it('is built dark, and nothing in this change turns it on', () => {
    // The gate does not exist yet, so there is nothing to hover over. The
    // light is here so the change that adds the gate adds a caller, not a
    // light.
    expect(createLightRig().hover.intensity).toBe(0);
  });

  it("is the brief's green, at its distance and decay, above the gate", () => {
    const { hover } = createLightRig();

    expect(hover.color.getHex()).toBe(HOVER_COLOUR);
    expect(hover.color.getHex()).toBe(0xc8ffe0);
    expect(hover.distance).toBe(HOVER_DISTANCE);
    expect(hover.decay).toBe(HOVER_DECAY);
    expect(hover.position.toArray()).toEqual([
      HOVER_POSITION.x,
      HOVER_POSITION.y,
      HOVER_POSITION.z,
    ]);
  });

  it('is in candela with decay 2, which is what makes 2500 the right number', () => {
    // Physically based lighting. If decay were ever 0 or 1, an intensity of
    // 2500 would wash the whole scene out — the number and the decay are one
    // decision, not two.
    expect(createLightRig().hover.decay).toBe(2);
    expect(HOVER_LIGHT_INTENSITY).toBe(2500);
  });

  it('eases up toward 2500 and back down to rest', () => {
    const rig = createLightRig();

    // 1 ms steps, the way a frame loop would drive it.
    for (let step = 0; step < 125; step += 1) {
      stepHoverLight(rig, true, 0.001);
    }
    expect(rig.hover.intensity / HOVER_LIGHT_INTENSITY).toBeCloseTo(0.63, 2);

    for (let step = 0; step < 375; step += 1) {
      stepHoverLight(rig, false, 0.001);
    }
    expect(rig.hover.intensity).toBeLessThan(HOVER_LIGHT_INTENSITY * 0.06);
  });

  it('reports the intensity it reached, so a caller need not reach into it', () => {
    const rig = createLightRig();

    expect(stepHoverLight(rig, true, 1)).toBe(HOVER_LIGHT_INTENSITY);
    expect(rig.hover.intensity).toBe(HOVER_LIGHT_INTENSITY);
    expect(stepHoverLight(rig, false, 1)).toBe(0);
    expect(rig.hover.intensity).toBe(0);
  });
});

describe('the rig as a whole', () => {
  it('is exactly these four lights', () => {
    const rig = createLightRig();

    expect(Object.keys(rig).sort()).toEqual(['fill', 'hover', 'key', 'rim']);
  });

  it('casts no shadow anywhere', () => {
    const rig = createLightRig();

    // Probed in the failing direction: every light is asserted individually,
    // so adding a fifth light that casts one fails the test above first, and
    // turning one of these on fails here.
    for (const light of [rig.fill, rig.key, rig.rim, rig.hover]) {
      expect(light.castShadow).toBe(false);
    }
  });

  it('is attached to nothing when it is built', () => {
    const rig = createLightRig();

    // The brief says no light is attached to the camera. The rig does not know
    // what a camera is; it is the scene that adopts these, which is why none
    // of them arrives with a parent.
    for (const light of [rig.fill, rig.key, rig.rim, rig.hover]) {
      expect(light.parent).toBeNull();
    }
  });

  it('builds a fresh set each time, so two scenes cannot share a light', () => {
    expect(createLightRig().key).not.toBe(createLightRig().key);
  });
});
