/**
 * The robot's totals, as `docs/visual-spec/05-robots.md` states them, and every
 * guard in `agent-model.ts` probed in the failing direction.
 *
 * The numbers here are the brief's "Values: the model" table. They are pinned
 * against the data rather than recomputed from it, so a regenerated data file
 * that changes a count fails here instead of changing the game quietly.
 */

import { describe, expect, it } from 'vitest';

import {
  AGENT_ROBOT,
  LOOK_THEMES,
  PALETTE_ROLES,
  QUEST_MARKER,
  readAgentRobotData,
  readQuestMarkerData,
} from './agent-model';

/** A minimal robot that passes, to be broken one field at a time. */
function tinyRobot(): Record<string, unknown> {
  return {
    voxelCount: 1,
    visibleCount: 1,
    lightCount: 0,
    boundingBox: {
      body: { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] },
      withFlame: { min: [-0.9, -0.9, -0.9], max: [0.9, 1, 0.9] },
    },
    roles: ['primary'],
    voxelsPerRole: { primary: 1 },
    themes: {
      stranger: {
        palette: Object.fromEntries(PALETTE_ROLES.map((role) => [role, '#000000'])),
        face: 'neutral',
        lights: { role: 'secondary', emissive: false },
        disguise: null,
      },
      verified: {
        palette: Object.fromEntries(PALETTE_ROLES.map((role) => [role, '#000000'])),
        face: 'smile',
        lights: { role: 'signalGood', emissive: true },
        disguise: null,
      },
      villain: {
        palette: Object.fromEntries(PALETTE_ROLES.map((role) => [role, '#000000'])),
        face: 'x',
        lights: { role: 'signalBad', emissive: true },
        disguise: 'verified',
      },
    },
    faces: {
      neutral: [{ position: [0, 0.5, 7], role: 'glyph' }],
      smile: [{ position: [0, 0.5, 7], role: 'glyph' }],
      x: [{ position: [0, 0.5, 7], role: 'signalBad' }],
    },
    faceLights: { 'Orbit face x-eyes': ['signalBad'] },
    flame: [{ position: [0, 0, 0], size: 1.8, level: 0, kind: 'jet' }],
    voxels: [{ position: [0, 0.5, 0], role: 'primary', part: 'Orbit head', visible: true }],
  };
}

describe("the robot's totals", () => {
  it('are the three the brief states', () => {
    expect(AGENT_ROBOT.voxelCount).toBe(7224);
    expect(AGENT_ROBOT.visibleCount).toBe(2212);
    expect(AGENT_ROBOT.lightCount).toBe(18);
  });

  it('counts the voxels it says it has', () => {
    expect(AGENT_ROBOT.voxels).toHaveLength(7224);
    expect(AGENT_ROBOT.voxels.filter((voxel) => voxel.visible)).toHaveLength(2212);
    expect(AGENT_ROBOT.voxels.filter((voxel) => voxel.light)).toHaveLength(18);
  });

  it('treats an absent `visible` as hidden rather than as missing', () => {
    // The data gives `visible: true` and omits the key otherwise, so 5,012
    // voxels have no `visible` at all. A reader that tested `=== false` would
    // find none of them.
    const hidden = AGENT_ROBOT.voxels.filter((voxel) => !voxel.visible);

    expect(hidden).toHaveLength(7224 - 2212);
    for (const voxel of hidden.slice(0, 50)) {
      expect(voxel.visible).toBe(false);
    }
  });

  it('is 42 voxels tall in the body and 51 with the flame', () => {
    // The brief: body x -10.5…10.5, y 9…51, z -12.5…7.5, and y 0…51 with the
    // flame, which is what makes the body float 9 voxels up on its flame.
    expect(AGENT_ROBOT.boundingBox.body.min).toEqual([-10.5, 9, -12.5]);
    expect(AGENT_ROBOT.boundingBox.body.max).toEqual([10.5, 51, 7.5]);
    expect(AGENT_ROBOT.boundingBox.withFlame.min).toEqual([-10.5, 0, -12.5]);
    expect(AGENT_ROBOT.boundingBox.withFlame.max).toEqual([10.5, 51, 7.5]);
  });

  it('has the eleven roles, each counted once', () => {
    expect(AGENT_ROBOT.roles).toHaveLength(11);

    const summed = Object.values(AGENT_ROBOT.voxelsPerRole).reduce(
      (total, count) => total + count,
      0,
    );

    expect(summed).toBe(7224);
    for (const role of AGENT_ROBOT.roles) {
      expect(AGENT_ROBOT.voxelsPerRole[role]).toBeGreaterThan(0);
    }
  });

  it('does not confuse the light voxels with the glow voxels', () => {
    // 18 and 18, but not the same 18: 17 glow plus one accent are lights, and
    // one glow voxel on the torso is not. Coinciding counts would make a
    // reader that filtered by role look right.
    expect(AGENT_ROBOT.voxelsPerRole.glow).toBe(18);

    const lights = AGENT_ROBOT.voxels.filter((voxel) => voxel.light);
    const glowLights = lights.filter((voxel) => voxel.role === 'glow');

    expect(lights).toHaveLength(18);
    expect(glowLights).toHaveLength(17);
    expect(lights.filter((voxel) => voxel.role === 'accent')).toHaveLength(1);
  });

  it("has the four face overlays at the brief's cell counts", () => {
    // The brief draws three; `question` is in the data and decision 11 does
    // not build it.
    expect(AGENT_ROBOT.faces.neutral).toHaveLength(9);
    expect(AGENT_ROBOT.faces.smile).toHaveLength(9);
    expect(AGENT_ROBOT.faces.x).toHaveLength(13);
    expect(AGENT_ROBOT.faces.question).toHaveLength(9);
  });

  it('puts every face cell on the visor at z 7', () => {
    for (const cells of Object.values(AGENT_ROBOT.faces)) {
      for (const cell of cells) {
        expect(cell.position[2]).toBe(7);
      }
    }
  });

  it("keeps the three drawn overlays inside the brief's glyph window", () => {
    // The brief gives the glyph cells as x -5…5, y 34…40 — face extents, so a
    // cell centre sits half a voxel inside each edge. That window describes the
    // three overlays the brief draws; `question`, which decision 11 does not
    // build, reaches one row higher and is checked separately below.
    for (const face of ['neutral', 'smile', 'x'] as const) {
      for (const cell of AGENT_ROBOT.faces[face] ?? []) {
        expect(cell.position[0] - 0.5, `${face} x`).toBeGreaterThanOrEqual(-5);
        expect(cell.position[0] + 0.5, `${face} x`).toBeLessThanOrEqual(5);
        expect(cell.position[1] - 0.5, `${face} y`).toBeGreaterThanOrEqual(34);
        expect(cell.position[1] + 0.5, `${face} y`).toBeLessThanOrEqual(40);
      }
    }
  });

  it('has the question face reaching above that window, which is why it is not drawn', () => {
    // Not a defect: it records why the window above is asserted over three
    // overlays and not four, so a later reader does not "fix" the window.
    const question = AGENT_ROBOT.faces.question ?? [];
    const highest = Math.max(...question.map((cell) => cell.position[1]));

    expect(highest).toBe(40.5);
  });

  it('has 57 flame cubes over five levels', () => {
    expect(AGENT_ROBOT.flame).toHaveLength(57);

    const perLevel = new Map<number, number>();

    for (const cube of AGENT_ROBOT.flame) {
      perLevel.set(cube.level, (perLevel.get(cube.level) ?? 0) + 1);
      expect(cube.size).toBe(1.8);
    }

    // The brief: 21, 21, 9, 5, 1 — a 5×5 square without corners twice, a 3×3,
    // a plus, and the tip.
    expect(perLevel.get(0)).toBe(21);
    expect(perLevel.get(1)).toBe(21);
    expect(perLevel.get(2)).toBe(9);
    expect(perLevel.get(3)).toBe(5);
    expect(perLevel.get(4)).toBe(1);
  });
});

describe("the robot's themes", () => {
  it('states every palette role for each of the three looks', () => {
    for (const id of LOOK_THEMES) {
      const theme = AGENT_ROBOT.themes[id];

      expect(theme, `themes.${id}`).toBeDefined();
      for (const role of PALETTE_ROLES) {
        expect(theme?.palette[role], `themes.${id}.palette.${role}`).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('wears the face and lights the brief gives each look', () => {
    expect(AGENT_ROBOT.themes.stranger?.face).toBe('neutral');
    expect(AGENT_ROBOT.themes.stranger?.lights).toEqual({
      role: 'secondary',
      emissive: false,
    });

    expect(AGENT_ROBOT.themes.verified?.face).toBe('smile');
    expect(AGENT_ROBOT.themes.verified?.lights).toEqual({
      role: 'signalGood',
      emissive: true,
    });

    expect(AGENT_ROBOT.themes.villain?.face).toBe('x');
    expect(AGENT_ROBOT.themes.villain?.lights).toEqual({
      role: 'signalBad',
      emissive: true,
    });
  });

  it('is only the villain that is disguised, and as the verified look', () => {
    expect(AGENT_ROBOT.themes.villain?.disguise).toBe('verified');
    expect(AGENT_ROBOT.themes.stranger?.disguise).toBeNull();
    expect(AGENT_ROBOT.themes.verified?.disguise).toBeNull();
  });

  it('always glows the X eyes', () => {
    expect(AGENT_ROBOT.faceLights['Orbit face x-eyes']).toEqual(['signalBad']);
  });
});

describe('the quest marker data', () => {
  it('is five cubes with one empty cell between the dot and the stem', () => {
    expect(QUEST_MARKER.cubeCount).toBe(5);
    expect(QUEST_MARKER.cubes).toHaveLength(5);

    const cells = QUEST_MARKER.cubes.map((cube) => cube.cell).sort();

    // Cell 1 is the gap that makes it a "!" rather than a bar.
    expect(cells).toEqual([0, 2, 3, 4, 5]);
    expect(cells).not.toContain(1);
  });

  it('stands every cube on the marker axis at one size', () => {
    for (const cube of QUEST_MARKER.cubes) {
      expect(cube.size).toBe(3.875);
      expect(cube.position[0]).toBe(0);
      expect(cube.position[2]).toBe(0);
    }
  });

  it('has the three marker colours the brief names', () => {
    expect(QUEST_MARKER.colors.silver).toBe('#c0c7d0');
    expect(QUEST_MARKER.colors.gold).toBe('#f2c94c');
    expect(QUEST_MARKER.colors.red).toBe('#ff5a5a');
  });

  it('hides the marker in the three states the brief hides it in', () => {
    expect([...QUEST_MARKER.hiddenWhen].sort()).toEqual(['dismissed', 'paying', 'settled']);
  });

  it("is the brief's ring, in voxels", () => {
    // 13.75, 16.25 and 0.1875 voxels are 2.2, 2.6 and 0.03 units; the
    // conversion is `scene/agent-maths.ts`, not this layer.
    expect(QUEST_MARKER.ring.innerRadius).toBe(13.75);
    expect(QUEST_MARKER.ring.outerRadius).toBe(16.25);
    expect(QUEST_MARKER.ring.y).toBe(0.1875);
    expect(QUEST_MARKER.ring.segments).toBe(40);
    expect(QUEST_MARKER.ring.color).toBe('#3ee07a');
    expect(QUEST_MARKER.ring.opacity).toBe(0.85);
  });
});

describe('the robot reader', () => {
  it('accepts a well-formed robot', () => {
    expect(() => readAgentRobotData(tinyRobot())).not.toThrow();
  });

  it('refuses a voxelCount that disagrees with the voxels', () => {
    const data = tinyRobot();

    data.voxelCount = 2;
    expect(() => readAgentRobotData(data)).toThrow(/voxelCount is 2 but/);
  });

  it('refuses a visibleCount that disagrees with the voxels', () => {
    const data = tinyRobot();

    data.visibleCount = 0;
    expect(() => readAgentRobotData(data)).toThrow(/visibleCount is 0 but/);
  });

  it('refuses a lightCount that disagrees with the voxels', () => {
    const data = tinyRobot();

    data.lightCount = 1;
    expect(() => readAgentRobotData(data)).toThrow(/lightCount is 1 but/);
  });

  it('refuses a per-role count that disagrees with the voxels', () => {
    const data = tinyRobot();

    data.voxelsPerRole = { primary: 9 };
    expect(() => readAgentRobotData(data)).toThrow(/voxelsPerRole.primary is 9 but/);
  });

  it('refuses a role counted but not listed', () => {
    const data = tinyRobot();

    data.voxels = [{ position: [0, 0.5, 0], role: 'trim', part: 'Orbit head', visible: true }];
    data.voxelsPerRole = { primary: 0 };
    expect(() => readAgentRobotData(data)).toThrow(/unlisted role trim/);
  });

  it('refuses a bounding box that is not where the voxels are', () => {
    const data = tinyRobot();

    data.boundingBox = {
      body: { min: [-9, 0, -9], max: [0.5, 1, 0.5] },
      withFlame: { min: [-0.9, -0.9, -0.9], max: [0.9, 1, 0.9] },
    };
    expect(() => readAgentRobotData(data)).toThrow(
      /boundingBox.body.min is not where the voxels start/,
    );
  });

  it('refuses a with-flame box that forgets the flame', () => {
    const data = tinyRobot();

    data.boundingBox = {
      body: { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] },
      withFlame: { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] },
    };
    expect(() => readAgentRobotData(data)).toThrow(
      /boundingBox.withFlame.min is not where the body and flame start/,
    );
  });

  it('refuses a theme missing a palette role', () => {
    const data = tinyRobot();
    const themes = data.themes as Record<string, { palette: Record<string, string> }>;
    const stranger = themes.stranger;

    if (stranger !== undefined) delete stranger.palette.glowEdge;
    expect(() => readAgentRobotData(data)).toThrow(/themes.stranger.palette.glowEdge/);
  });

  it('refuses a palette role nobody named', () => {
    const data = tinyRobot();
    const themes = data.themes as Record<string, { palette: Record<string, string> }>;
    const stranger = themes.stranger;

    if (stranger !== undefined) stranger.palette.sparkle = '#ffffff';
    expect(() => readAgentRobotData(data)).toThrow(/unknown role sparkle/);
  });

  it('refuses a theme wearing a face that does not exist', () => {
    const data = tinyRobot();
    const themes = data.themes as Record<string, { face: string }>;
    const stranger = themes.stranger;

    if (stranger !== undefined) stranger.face = 'grimace';
    expect(() => readAgentRobotData(data)).toThrow(/unknown overlay grimace/);
  });

  it('refuses data with no look the brief draws', () => {
    const data = tinyRobot();
    const themes = data.themes as Record<string, unknown>;

    delete themes.villain;
    expect(() => readAgentRobotData(data)).toThrow(/themes has no villain/);
  });

  it('refuses a voxel with no position', () => {
    const data = tinyRobot();

    data.voxels = [{ role: 'primary', part: 'Orbit head', visible: true }];
    expect(() => readAgentRobotData(data)).toThrow(/voxels\[0\].position/);
  });

  it('refuses a non-boolean visible rather than coercing it', () => {
    const data = tinyRobot();

    data.voxels = [{ position: [0, 0.5, 0], role: 'primary', part: 'Orbit head', visible: 1 }];
    expect(() => readAgentRobotData(data)).toThrow(/voxels\[0\].visible is not a boolean/);
  });
});

describe('the quest marker reader', () => {
  function tinyMarker(): Record<string, unknown> {
    return {
      marker: {
        colors: { gold: '#f2c94c', silver: '#c0c7d0', red: '#ff5a5a' },
        hiddenWhen: ['paying', 'settled', 'dismissed'],
        cubeCount: 1,
        boundingBox: { min: [-1, -1, -1], max: [1, 1, 1] },
        cubes: [{ position: [0, 0, 0], size: 2, cell: 0, part: 'dot' }],
      },
      ring: {
        innerRadius: 13.75,
        outerRadius: 16.25,
        y: 0.1875,
        segments: 40,
        color: '#3ee07a',
        opacity: 0.85,
      },
    };
  }

  it('accepts a well-formed marker', () => {
    expect(() => readQuestMarkerData(tinyMarker())).not.toThrow();
  });

  it('refuses a cubeCount that disagrees with the cubes', () => {
    const data = tinyMarker();
    const marker = data.marker as Record<string, unknown>;

    marker.cubeCount = 5;
    expect(() => readQuestMarkerData(data)).toThrow(/marker.cubeCount is 5 but/);
  });

  it('refuses a bounding box that is not where the cubes are', () => {
    const data = tinyMarker();
    const marker = data.marker as Record<string, unknown>;

    marker.boundingBox = { min: [0, 0, 0], max: [1, 1, 1] };
    expect(() => readQuestMarkerData(data)).toThrow(
      /marker.boundingBox.min is not where the cubes start/,
    );
  });

  it('refuses a ring with no radius', () => {
    const data = tinyMarker();
    const ring = data.ring as Record<string, unknown>;

    delete ring.innerRadius;
    expect(() => readQuestMarkerData(data)).toThrow(/ring.innerRadius/);
  });
});
