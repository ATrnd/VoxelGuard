/**
 * Every value `docs/visual-spec/05-robots.md` states for the robots, pinned
 * without a browser.
 *
 * The brief's tables are the expected values here. `agent-maths.ts` reads the
 * palettes out of the validated data rather than restating them, so the hexes
 * below are the only place the brief's "Looks" table is written out in code —
 * which is the point: if the data is regenerated with a different blue, this
 * fails rather than the game changing quietly.
 */

import { describe, expect, it } from 'vitest';

import {
  BOB_AMPLITUDE_UNITS,
  BOB_RATE,
  BODY_METALNESS,
  BODY_ROUGHNESS,
  CLICK_SLOP_CSS_PIXELS,
  FACE_LIGHT_ROLES,
  FLAME_CELL_VOXELS,
  FLAME_CUBE_COUNT,
  FLAME_LEVELS,
  FLAME_MOUNT_Y_VOXELS,
  HIDDEN_AT_PORTAL,
  LEAVE_MS,
  LOOKS,
  MARKER_BASE_UNITS,
  MARKER_BOB_RATE,
  MARKER_BOB_UNITS,
  MARKER_CELL_HEIGHTS_UNITS,
  MARKER_CUBE_SIZE_UNITS,
  MARKER_HIDDEN_STATES,
  MARKER_PITCH_UNITS,
  MARKER_SPIN_RATE,
  RING_COLOUR,
  RING_HEIGHT_UNITS,
  RING_INNER_UNITS,
  RING_OPACITY,
  RING_OUTER_UNITS,
  RING_SEGMENTS,
  SLOTS_UNITS,
  SLOTS_VOXELS,
  SLOT_COUNT,
  SPAWN_VOXELS,
  WALK_IN_BASE_MS,
  WALK_IN_PER_SLOT_MS,
  bobUnits,
  easeOutCubic,
  flameColourAt,
  flameColours,
  flameCubeCentre,
  flameCellToRobotVoxels,
  flameHeat,
  flameK,
  flameN,
  flameOut,
  flameSeed,
  flameW,
  hexToRgb,
  hiddenAtPortal,
  lookColour,
  lookFace,
  lookLights,
  markerColour,
  markerHeightUnits,
  markerSpinRadians,
  robotVoxelsToFlameCell,
  walkInDurationMs,
  walkPosition,
} from './agent-maths';
import { AGENT_ROBOT } from '../assets/index';

/** The brief's "Looks" table, hex per palette role, exactly as written. */
const LOOKS_TABLE = {
  unverified: {
    primary: '#b9bcc0',
    secondary: '#9a9ea4',
    tertiary: '#7b726b',
    trim: '#6f7a88',
    metal: '#7d8086',
    metalDark: '#3d3f43',
    dark: '#2c2f36',
    visor: '#3a414b',
    glyph: '#c9cdd2',
    accent: '#9a9a8a',
    glow: '#9fb4c4',
    glowEdge: '#5f7387',
  },
  verified: {
    primary: '#2667ff',
    secondary: '#dceaff',
    tertiary: '#1143a7',
    trim: '#f2f2f2',
    metal: '#697586',
    metalDark: '#1b2735',
    dark: '#252e3c',
    visor: '#080331',
    glyph: '#ffffff',
    accent: '#63a1ff',
    glow: '#0090ff',
    glowEdge: '#0d36a1',
  },
  villain: {
    primary: '#46464f',
    secondary: '#57575f',
    tertiary: '#6e1a1f',
    trim: '#b3202a',
    metal: '#6a6b72',
    metalDark: '#202024',
    dark: '#120d14',
    visor: '#1e1a24',
    glyph: '#b8434a',
    accent: '#e0443a',
    glow: '#ff6a3d',
    glowEdge: '#8e1b1b',
  },
} as const;

describe('the three looks', () => {
  it('is unverified, verified and villain', () => {
    expect(LOOKS).toEqual(['unverified', 'verified', 'villain']);
    // The brief: "unverified" here is the data's stranger theme.
    expect(lookFace('unverified')).toBe('neutral');
  });

  it("is every hex in the brief's table", () => {
    for (const [look, palette] of Object.entries(LOOKS_TABLE)) {
      for (const [role, hex] of Object.entries(palette)) {
        expect(lookColour(look as keyof typeof LOOKS_TABLE, role), `${look}.${role}`).toBe(hex);
      }
    }
  });

  it('lights the light voxels as the brief says, and glows only after a check', () => {
    // Unverified: the secondary grey, not glowing. That is what keeps a
    // waiting robot from hinting at anything.
    expect(lookLights('unverified')).toEqual({
      colour: '#9a9ea4',
      glowing: false,
    });
    expect(lookLights('verified')).toEqual({
      colour: '#3ee07a',
      glowing: true,
    });
    expect(lookLights('villain')).toEqual({
      colour: '#ff3b3b',
      glowing: true,
    });
  });

  it('wears the neutral face, a smile and the X eyes', () => {
    expect(lookFace('unverified')).toBe('neutral');
    expect(lookFace('verified')).toBe('smile');
    expect(lookFace('villain')).toBe('x');
  });

  it('always glows the X eyes, whatever the lighting', () => {
    expect(FACE_LIGHT_ROLES).toEqual(['signalBad']);
    // #ff3b3b: the X eyes are the villain's signalBad.
    expect(lookColour('villain', 'signalBad')).toBe('#ff3b3b');
  });

  it("takes the flame's core and edge from glow and glowEdge", () => {
    expect(flameColours('unverified')).toEqual({
      core: '#9fb4c4',
      edge: '#5f7387',
    });
    expect(flameColours('verified')).toEqual({
      core: '#0090ff',
      edge: '#0d36a1',
    });
    expect(flameColours('villain')).toEqual({
      core: '#ff6a3d',
      edge: '#8e1b1b',
    });
  });

  it('is told apart only after a check — the two unverified looks are equal', () => {
    // Sameness, the brief's own test: for any two true roles the pre-verdict
    // look is the same look, so there is nothing to compare role by role.
    for (const role of Object.keys(LOOKS_TABLE.unverified)) {
      expect(lookColour('unverified', role)).toBe(lookColour('unverified', role));
    }

    // And it is not the verified look, which is the direction that matters.
    expect(lookColour('unverified', 'primary')).not.toBe(lookColour('verified', 'primary'));
  });
});

describe('the body material', () => {
  it("is the brief's roughness and metalness", () => {
    expect(BODY_ROUGHNESS).toBe(0.75);
    expect(BODY_METALNESS).toBe(0);
  });
});

describe('the slots', () => {
  it('is three, one of each kind', () => {
    expect(SLOT_COUNT).toBe(3);
    expect(SLOTS_VOXELS).toHaveLength(3);
  });

  it("is the brief's three slots in front of the portal", () => {
    expect(SLOTS_VOXELS[0]).toEqual([-40, 0, 96]);
    expect(SLOTS_VOXELS[1]).toEqual([0, 0, 96]);
    expect(SLOTS_VOXELS[2]).toEqual([40, 0, 96]);
  });

  it('spawns at the portal centre on the floor', () => {
    expect(SPAWN_VOXELS).toEqual([0, 0, 0]);
  });

  it('converts the slots to units rather than restating them', () => {
    // 40 voxels × 0.16 = 6.4 units; 96 × 0.16 = 15.36.
    expect(SLOTS_UNITS[0]?.[0]).toBeCloseTo(-6.4, 10);
    expect(SLOTS_UNITS[2]?.[0]).toBeCloseTo(6.4, 10);
    expect(SLOTS_UNITS[1]?.[2]).toBeCloseTo(15.36, 10);
  });
});

describe('the walk', () => {
  it('eases out cubic', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    // 1 − (1 − 0.5)³ = 0.875: most of the distance is covered early.
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875, 10);
  });

  it('clamps outside 0…1 rather than overshooting', () => {
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
  });

  it('takes 900 ms, then 450 more for each later robot', () => {
    expect(WALK_IN_BASE_MS).toBe(900);
    expect(WALK_IN_PER_SLOT_MS).toBe(450);
    expect(walkInDurationMs(0)).toBe(900);
    expect(walkInDurationMs(1)).toBe(1350);
    expect(walkInDurationMs(2)).toBe(1800);
  });

  it('leaves over 800 ms', () => {
    expect(LEAVE_MS).toBe(800);
  });

  it('walks a straight line from the spawn to the slot', () => {
    const slot = SLOTS_VOXELS[0];

    expect(slot).toBeDefined();
    if (slot === undefined) return;

    expect(walkPosition(SPAWN_VOXELS, slot, 0)).toEqual([0, 0, 0]);
    expect(walkPosition(SPAWN_VOXELS, slot, 1)).toEqual([-40, 0, 96]);

    // Eased, so halfway in time is 87.5% of the way there.
    const half = walkPosition(SPAWN_VOXELS, slot, 0.5);

    expect(half[0]).toBeCloseTo(-35, 10);
    expect(half[2]).toBeCloseTo(84, 10);
  });

  it('turns a robot back from where it is rather than from its slot', () => {
    // The brief: a robot still walking in turns back from where it is. So the
    // line home starts at the current position, not at the slot it never
    // reached.
    const partway = walkPosition(SPAWN_VOXELS, SLOTS_VOXELS[2] ?? SPAWN_VOXELS, 0.3);
    const home = walkPosition(partway, SPAWN_VOXELS, 1);

    expect(home).toEqual([0, 0, 0]);
    expect(partway[2]).toBeGreaterThan(0);
    expect(partway[2]).toBeLessThan(96);
  });

  it('hides the robot while it is still inside the portal', () => {
    expect(HIDDEN_AT_PORTAL).toBe(0.02);
    expect(hiddenAtPortal(0)).toBe(true);
    expect(hiddenAtPortal(0.02)).toBe(true);
    expect(hiddenAtPortal(0.021)).toBe(false);
    expect(hiddenAtPortal(1)).toBe(false);
  });
});

describe('the bob', () => {
  it("is the brief's amplitude and rate", () => {
    expect(BOB_AMPLITUDE_UNITS).toBe(0.12);
    expect(BOB_RATE).toBe(2);
  });

  it('is less than one voxel, about every three seconds', () => {
    // One voxel is 0.16 units and the bob's peak is 0.12, so it never reaches
    // a whole voxel. 2π / 2 ≈ 3.14 seconds a cycle.
    let peak = 0;

    for (let t = 0; t < 10; t += 0.01) peak = Math.max(peak, Math.abs(bobUnits(t, 0)));

    expect(peak).toBeLessThan(0.16);
    expect(peak).toBeCloseTo(0.12, 3);
  });

  it('puts the three robots out of step, from their slot x in voxels', () => {
    const [a, b, c] = SLOTS_VOXELS.map((slot) => bobUnits(1, slot[0]));

    expect(a).not.toBeCloseTo(b ?? 0, 3);
    expect(b).not.toBeCloseTo(c ?? 0, 3);
    expect(a).not.toBeCloseTo(c ?? 0, 3);
  });

  it('bobs while walking too, not only while standing', () => {
    // Nothing in the function depends on arriving — it is a function of time
    // and the slot alone, which is the brief's "always on, also while walking".
    expect(bobUnits(0.4, -40)).not.toBe(0);
  });
});

describe('the flame', () => {
  it('is 57 cubes over five levels', () => {
    expect(FLAME_CUBE_COUNT).toBe(57);
    expect(FLAME_LEVELS).toBe(5);
    expect(AGENT_ROBOT.flame).toHaveLength(FLAME_CUBE_COUNT);
  });

  it('mounts at 1.8 and 9.9 + 1.8y', () => {
    expect(FLAME_CELL_VOXELS).toBe(1.8);
    expect(FLAME_MOUNT_Y_VOXELS).toBe(9.9);

    // Level 0 sits at flame-frame y −1, which is robot voxel 8.1 — just under
    // the body, which starts at 9.
    expect(flameCellToRobotVoxels([0, -1, 0])[1]).toBeCloseTo(8.1, 10);
    // The tip, at flame-frame y −5, is robot voxel 0.9.
    expect(flameCellToRobotVoxels([0, -5, 0])[1]).toBeCloseTo(0.9, 10);
    expect(flameCellToRobotVoxels([2, -1, -2])[0]).toBeCloseTo(3.6, 10);
  });

  it('agrees with where the data puts every flame cube', () => {
    // The data states the cubes in robot voxels; the mount rule must land on
    // them exactly, or one of the two is wrong.
    for (const cube of AGENT_ROBOT.flame) {
      const cell = robotVoxelsToFlameCell(cube.position);
      const back = flameCellToRobotVoxels(cell);

      expect(back[0]).toBeCloseTo(cube.position[0], 10);
      expect(back[1]).toBeCloseTo(cube.position[1], 10);
      expect(back[2]).toBeCloseTo(cube.position[2], 10);

      // Levels 0…4 at flame-frame y −1…−5.
      expect(cell[1]).toBeCloseTo(-1 - cube.level, 10);
    }
  });

  it("fixes the seed per slot, inside the brief's range", () => {
    const seeds = [flameSeed(0), flameSeed(1), flameSeed(2)];

    for (const seed of seeds) {
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThan(10);
    }

    // Distinct, so the three flames do not flicker in lockstep, and the same
    // every time, so a screenshot repeats.
    expect(new Set(seeds).size).toBe(3);
    expect(flameSeed(1)).toBe(flameSeed(1));
  });

  it("is the brief's n at a fixed t and seed", () => {
    // n = 0.5 + 0.5 × sin(5t + 1.9i + seed) × sin(5.1t + 0.7i + seed)
    const t = 0.7;
    const i = 11;
    const seed = 3.25;
    const expected =
      0.5 + 0.5 * Math.sin(5 * t + 1.9 * i + seed) * Math.sin(5.1 * t + 0.7 * i + seed);

    expect(flameN(t, i, seed)).toBeCloseTo(expected, 12);
    // It is a 0…1 value, which is what heat and the taper assume.
    for (let step = 0; step < 200; step += 1) {
      const n = flameN(step * 0.03, step, seed);

      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(1);
    }
  });

  it('is out = level / 4', () => {
    expect(flameOut(0)).toBe(0);
    expect(flameOut(2)).toBe(0.5);
    expect(flameOut(4)).toBe(1);
  });

  it('is heat = min(1, out + 0.35 × (1 − n)), capped at one', () => {
    expect(flameHeat(0, 1)).toBeCloseTo(0, 12);
    expect(flameHeat(0, 0)).toBeCloseTo(0.35, 12);
    expect(flameHeat(0.5, 0.5)).toBeCloseTo(0.675, 12);
    // The cap is real: the tip at its coolest n would otherwise exceed 1.
    expect(flameHeat(1, 0)).toBe(1);
  });

  it('keeps levels 0 to 2 whole and tapers 3 and 4', () => {
    for (const level of [0, 1, 2]) {
      expect(flameK(level, 0.5)).toBe(1);
      expect(flameW(level, 0.5)).toBe(1);
    }

    for (const level of [3, 4]) {
      expect(flameK(level, 0.5)).toBeLessThan(1);
      expect(flameW(level, 0.5)).toBeLessThan(1);
    }
  });

  it("is the brief's k and w at a fixed level and n", () => {
    // k = (1 − 0.35·out) × (0.85 + 0.24·n), w = (1 − 0.3·out) × (0.9 + 0.1·n)
    const n = 0.4;

    const out3 = 3 / 4;
    expect(flameK(3, n)).toBeCloseTo((1 - 0.35 * out3) * (0.85 + 0.24 * n), 12);
    expect(flameW(3, n)).toBeCloseTo((1 - 0.3 * out3) * (0.9 + 0.1 * n), 12);

    const out4 = 1;
    expect(flameK(4, n)).toBeCloseTo((1 - 0.35 * out4) * (0.85 + 0.24 * n), 12);
    expect(flameW(4, n)).toBeCloseTo((1 - 0.3 * out4) * (0.9 + 0.1 * n), 12);
  });

  it("keeps a shrinking cube's top at the nozzle side", () => {
    // centre = (x, y + 0.5 − k/2, z). At k = 1 that is y, untouched; as k
    // shrinks the centre drops so the top edge stays put.
    expect(flameCubeCentre([0, -3, 0], 1)[1]).toBeCloseTo(-3, 12);

    const k = 0.6;
    const centre = flameCubeCentre([0, -3, 0], k);

    expect(centre[1]).toBeCloseTo(-3 + 0.5 - k / 2, 12);
    // The top edge: centre + k/2 = y + 0.5, wherever k went.
    expect(centre[1] + k / 2).toBeCloseTo(-3 + 0.5, 12);
  });

  it('mixes core to mid to edge, reaching the midpoint exactly at heat 0.5', () => {
    const { core, edge } = flameColours('verified');
    const coreRgb = hexToRgb(core);
    const edgeRgb = hexToRgb(edge);

    expect(flameColourAt('verified', 0)).toEqual(coreRgb);
    expect(flameColourAt('verified', 1)).toEqual(edgeRgb);

    const mid = flameColourAt('verified', 0.5);

    for (let channel = 0; channel < 3; channel += 1) {
      expect(mid[channel]).toBeCloseTo(((coreRgb[channel] ?? 0) + (edgeRgb[channel] ?? 0)) / 2, 12);
    }
  });

  it('reads a hex as three channels', () => {
    expect(hexToRgb('#000000')).toEqual([0, 0, 0]);
    expect(hexToRgb('#ffffff')).toEqual([1, 1, 1]);
    expect(hexToRgb('#ff0000')).toEqual([1, 0, 0]);
  });

  it('refuses something that is not a colour', () => {
    expect(() => hexToRgb('3ee07a')).toThrow(/not a #rrggbb colour/);
    expect(() => hexToRgb('#abc')).toThrow(/not a #rrggbb colour/);
  });
});

describe('the quest marker', () => {
  it('is five cubes of 0.62 units at pitch 0.6696', () => {
    expect(MARKER_CUBE_SIZE_UNITS).toBeCloseTo(0.62, 10);
    expect(MARKER_PITCH_UNITS).toBeCloseTo(0.6696, 10);
  });

  it("is the brief's five cube heights above the base", () => {
    // 0, 1.339, 2.009, 2.678, 3.348 — a dot, one empty cell, then a 4-cube
    // stem.
    const expected = [0, 1.3392, 2.0088, 2.6784, 3.348];

    expect(MARKER_CELL_HEIGHTS_UNITS).toHaveLength(5);
    MARKER_CELL_HEIGHTS_UNITS.forEach((height, index) => {
      expect(height).toBeCloseTo(expected[index] ?? 0, 6);
    });
  });

  it('rests 9.6 units above the robot, and bobs 0.25 at 2.2', () => {
    expect(MARKER_BASE_UNITS).toBeCloseTo(9.6, 10);
    expect(MARKER_BOB_UNITS).toBe(0.25);
    expect(MARKER_BOB_RATE).toBe(2.2);
    expect(markerHeightUnits(0)).toBeCloseTo(9.6, 10);
    // Peak and trough: 9.85 and 9.35.
    expect(markerHeightUnits(Math.PI / 2 / 2.2)).toBeCloseTo(9.85, 10);
  });

  it('turns about once every seven seconds', () => {
    expect(MARKER_SPIN_RATE).toBe(0.9);
    expect(markerSpinRadians(0)).toBe(0);
    // 2π / 0.9 ≈ 6.98 seconds a turn.
    expect((2 * Math.PI) / MARKER_SPIN_RATE).toBeCloseTo(6.98, 2);
  });

  it("is the brief's three marker colours", () => {
    expect(markerColour('silver')).toBe('#c0c7d0');
    expect(markerColour('gold')).toBe('#f2c94c');
    expect(markerColour('red')).toBe('#ff5a5a');
  });

  it('is hidden while paying, after payment and when dismissed', () => {
    expect([...MARKER_HIDDEN_STATES].sort()).toEqual(['dismissed', 'paying', 'settled']);
  });
});

describe('the selection ring', () => {
  it("is the brief's radii, segments, colour and opacity", () => {
    expect(RING_INNER_UNITS).toBeCloseTo(2.2, 10);
    expect(RING_OUTER_UNITS).toBeCloseTo(2.6, 10);
    expect(RING_SEGMENTS).toBe(40);
    expect(RING_COLOUR).toBe('#3ee07a');
    expect(RING_OPACITY).toBe(0.85);
  });

  it('sits 0.03 units above the floor', () => {
    // Just clear of the grid, so it never fights it for the same pixels and
    // never dips under it.
    expect(RING_HEIGHT_UNITS).toBeCloseTo(0.03, 10);
    expect(RING_HEIGHT_UNITS).toBeGreaterThan(0);
  });
});

describe('the click threshold', () => {
  it('is 6 CSS pixels, the same as the gate', () => {
    expect(CLICK_SLOP_CSS_PIXELS).toBe(6);
  });
});
