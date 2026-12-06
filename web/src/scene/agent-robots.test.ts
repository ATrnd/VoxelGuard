/**
 * The robots as meshes: how many instances exist, where they are, what colour
 * they take, and what catches the pointer.
 *
 * An `InstancedMesh` is data until a renderer draws it, so all of this runs
 * under Vitest with no browser. What cannot be checked here is how it looks,
 * which is what the brief's by-hand check is for.
 */

import { Color, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';

import { AGENT_ROBOT, QUEST_MARKER } from '../assets/index';

import {
  FLAME_CUBE_COUNT,
  LEAVE_MS,
  RING_HEIGHT_UNITS,
  SLOTS_UNITS,
  SLOT_COUNT,
  FACE_LIGHT_ROLES,
  lookColour,
  lookFace,
  walkInDurationMs,
} from './agent-maths';
import {
  BODY_STRIDE,
  BODY_VOXEL_COUNT,
  FACE_SLOTS,
  VISOR_PLATE_COUNT,
  LIGHT_VOXEL_COUNT,
  UNLIT_STRIDE,
  createAgentRobots,
  type AgentRobots,
  type AgentSceneState,
} from './agent-robots';

function stateFor(overrides: Partial<AgentSceneState> = {}): AgentSceneState {
  return {
    id: 'agent-a',
    slot: 0,
    look: 'unverified',
    marker: 'silver',
    markerHidden: false,
    leaving: false,
    ...overrides,
  };
}

/** Whether an instance is drawn at all: a hidden one is scaled to nothing. */
function isDrawn(mesh: { getMatrixAt(i: number, m: Matrix4): void }, index: number): boolean {
  const matrix = new Matrix4();

  mesh.getMatrixAt(index, matrix);

  const scale = new Vector3().setFromMatrixScale(matrix);

  return scale.x > 0 && scale.y > 0 && scale.z > 0;
}

function positionOf(mesh: { getMatrixAt(i: number, m: Matrix4): void }, index: number): Vector3 {
  const matrix = new Matrix4();

  mesh.getMatrixAt(index, matrix);

  return new Vector3().setFromMatrixPosition(matrix);
}

/**
 * Where a run of instances is drawn, as a set of positions.
 *
 * Keyed on the position so the two meshes can be compared: a cell drawn by
 * the body and a cell drawn by the unlit mesh land on the same key, which is
 * how "drawn by both" and "drawn by neither" are told apart.
 */
function drawnPositions(
  mesh: { getMatrixAt(i: number, m: Matrix4): void },
  from: number,
  count: number,
): Set<string> {
  const keys = new Set<string>();

  for (let local = 0; local < count; local += 1) {
    const index = from + local;

    if (!isDrawn(mesh, index)) continue;

    const at = positionOf(mesh, index);

    keys.add(`${at.x.toFixed(5)}|${at.y.toFixed(5)}|${at.z.toFixed(5)}`);
  }

  return keys;
}

describe('the robots as meshes', () => {
  let robots: AgentRobots;

  beforeEach(() => {
    robots = createAgentRobots();
  });

  it('draws exactly the visible voxels, counting the plate', () => {
    // The static voxels leave out both the baked face and the visor's own
    // front cells, because the plate draws that whole face itself. The two
    // sets together come back to the data's count exactly — which is the
    // invariant the missing-cell bug broke.
    expect(BODY_VOXEL_COUNT + VISOR_PLATE_COUNT).toBe(AGENT_ROBOT.visibleCount);
    expect(BODY_VOXEL_COUNT + VISOR_PLATE_COUNT).toBe(2212);
    expect(LIGHT_VOXEL_COUNT).toBe(AGENT_ROBOT.lightCount);
    expect(FACE_SLOTS).toBe(13);
  });

  it('is an 11 by 7 visor plate, the whole front face', () => {
    expect(VISOR_PLATE_COUNT).toBe(77);
    // The 68 visor cells at z 7 plus the 9 the baked smile stands in for.
    const visorAtFront = AGENT_ROBOT.voxels.filter(
      (voxel) => voxel.position[2] === 7 && voxel.role === 'visor',
    );

    expect(visorAtFront).toHaveLength(68);
    expect(visorAtFront.length + 9).toBe(VISOR_PLATE_COUNT);
  });

  it('allocates one set of instances per slot and no more', () => {
    expect(robots.body.count).toBe(SLOT_COUNT * BODY_STRIDE);
    expect(robots.unlit.count).toBe(SLOT_COUNT * UNLIT_STRIDE);
    expect(robots.flame.count).toBe(SLOT_COUNT * FLAME_CUBE_COUNT);
    expect(robots.markers.count).toBe(SLOT_COUNT * QUEST_MARKER.cubes.length);
  });

  it('is one geometry recoloured, not a second robot per look', () => {
    // Decision 8. Four instanced meshes and one ring, whatever the looks on
    // screen: a fifth mesh appearing would mean a look got its own robot.
    expect(robots.body.geometry).not.toBe(robots.unlit.geometry);
    expect(robots.body.material).not.toBe(robots.unlit.material);
    expect(robots.body.count).toBe(SLOT_COUNT * BODY_STRIDE);
  });

  it('tone maps the body and exempts everything that glows', () => {
    const body = robots.body.material;
    const unlit = robots.unlit.material;
    const flame = robots.flame.material;
    const markers = robots.markers.material;

    expect('toneMapped' in body && body.toneMapped).toBe(true);
    expect('toneMapped' in unlit && unlit.toneMapped).toBe(false);
    expect('toneMapped' in flame && flame.toneMapped).toBe(false);
    expect('toneMapped' in markers && markers.toneMapped).toBe(false);
  });

  it('draws nothing at all before a cast arrives', () => {
    robots.update(0);

    for (let index = 0; index < robots.body.count; index += 1) {
      expect(isDrawn(robots.body, index), `body ${index}`).toBe(false);
    }

    expect(robots.ring.visible).toBe(false);
  });
});

describe('stepping out of the gate', () => {
  let robots: AgentRobots;

  beforeEach(() => {
    robots = createAgentRobots();
  });

  it('shows nothing behind or inside the portal as a robot sets off', () => {
    robots.setAgents([stateFor()]);
    robots.update(0);

    // The brief: hidden while the eased progress is at or under 0.02, with no
    // fade. At t = 0 nothing of it exists on screen.
    expect(isDrawn(robots.body, 0)).toBe(false);
    expect(isDrawn(robots.flame, 0)).toBe(false);
    expect(isDrawn(robots.markers, 0)).toBe(false);
  });

  it('is drawn once it is clear of the portal', () => {
    robots.setAgents([stateFor()]);
    robots.update(0);
    robots.update(0.2);

    expect(isDrawn(robots.body, 0)).toBe(true);
    expect(isDrawn(robots.flame, 0)).toBe(true);
  });

  it('arrives at its slot after its own walk time', () => {
    robots.setAgents([stateFor({ slot: 1 })]);
    robots.update(0);
    robots.update(walkInDurationMs(1) / 1000);

    const slot = SLOTS_UNITS[1];

    expect(slot).toBeDefined();
    if (slot === undefined) return;

    // The body's first voxel sits at the slot plus its own offset, so compare
    // the robot's x and z rather than the voxel's absolute place.
    const first = AGENT_ROBOT.voxels.find((voxel) => voxel.visible && voxel.role !== 'glyph');

    expect(first).toBeDefined();
    if (first === undefined) return;

    const at = positionOf(robots.body, 0);

    expect(at.x).toBeCloseTo(slot[0] + first.position[0] * 0.16, 6);
    expect(at.z).toBeCloseTo(slot[2] + first.position[2] * 0.16, 6);
  });

  it('starts all three together and lands them in order', () => {
    robots.setAgents([
      stateFor({ id: 'a', slot: 0 }),
      stateFor({ id: 'b', slot: 1 }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(0);

    // All three hidden at the same moment, so none is early.
    expect(isDrawn(robots.body, 0)).toBe(false);
    expect(isDrawn(robots.body, BODY_STRIDE)).toBe(false);
    expect(isDrawn(robots.body, 2 * BODY_STRIDE)).toBe(false);

    // At 0.9 s the first has arrived and the other two are still moving: the
    // later ones take longer, which is the brief's 900 + 450i.
    robots.update(walkInDurationMs(0) / 1000);

    const atSlot = (agent: number, slot: number): boolean => {
      const target = SLOTS_UNITS[slot];
      const first = AGENT_ROBOT.voxels.find((v) => v.visible && v.role !== 'glyph');

      if (target === undefined || first === undefined) return false;

      const at = positionOf(robots.body, agent * BODY_STRIDE);

      return Math.abs(at.z - (target[2] + first.position[2] * 0.16)) < 1e-6;
    };

    expect(atSlot(0, 0)).toBe(true);
    expect(atSlot(1, 1)).toBe(false);
    expect(atSlot(2, 2)).toBe(false);
  });
});

describe('the look', () => {
  let robots: AgentRobots;

  beforeEach(() => {
    robots = createAgentRobots();
  });

  function bodyColour(index: number): string {
    const colour = new Color();

    robots.body.getColorAt(index, colour);

    return colour.getHexString();
  }

  it('recolours the same instances rather than drawing a different robot', () => {
    robots.setAgents([stateFor({ look: 'unverified' })]);
    robots.update(0.5);

    const before = bodyColour(0);

    robots.setAgents([stateFor({ look: 'verified' })]);
    robots.update(0.5);

    const after = bodyColour(0);

    expect(before).not.toBe(after);
    // The same instance index, so nothing was added or swapped.
    expect(robots.body.count).toBe(SLOT_COUNT * BODY_STRIDE);
  });

  it('lands on the next frame with no look in between', () => {
    robots.setAgents([stateFor({ look: 'unverified' })]);
    robots.update(0.5);

    const first = AGENT_ROBOT.voxels.find((v) => v.visible && v.role !== 'glyph');

    expect(first).toBeDefined();
    if (first === undefined) return;

    expect(bodyColour(0)).toBe(new Color(lookColour('unverified', first.role)).getHexString());

    // One frame later it is the villain, exactly — not a blend of the two,
    // which is what "instant, with no flicker or other effect" rules out.
    robots.setAgents([stateFor({ look: 'villain' })]);
    robots.update(0.5167);

    expect(bodyColour(0)).toBe(new Color(lookColour('villain', first.role)).getHexString());
  });

  it('leaves the lights unlit until a look glows them', () => {
    robots.setAgents([stateFor({ look: 'unverified' })]);
    robots.update(0.5);

    // Unverified: nothing in the unlit mesh is drawn, because the lights are
    // ordinary grey body voxels and the neutral face is not a glowing one.
    for (let index = 0; index < UNLIT_STRIDE; index += 1) {
      expect(isDrawn(robots.unlit, index), `unlit ${index}`).toBe(false);
    }

    robots.setAgents([stateFor({ look: 'verified' })]);
    robots.update(0.5);

    // Verified: the 18 lights move to the unlit mesh and glow.
    expect(isDrawn(robots.unlit, 0)).toBe(true);
  });

  it('leaves no hole in the visor, whichever face is worn', () => {
    // The bug this replaced, found by hand: the data bakes the smile in, so
    // swapping to another face removed its cells without restoring the visor
    // underneath. `neutral` lost two cells beside the mouth; the X eyes lost
    // four. Counting cells would not have caught it — the question has to be
    // asked of every plate cell: does *something* draw you?
    for (const look of ['unverified', 'verified', 'villain'] as const) {
      robots.setAgents([stateFor({ look })]);
      robots.update(0.5);

      const plate = drawnPositions(robots.body, BODY_VOXEL_COUNT, VISOR_PLATE_COUNT);
      const lit = drawnPositions(robots.unlit, LIGHT_VOXEL_COUNT, FACE_SLOTS);

      // Every cell of the plate is drawn exactly once, by one mesh or the
      // other: never neither, which is a hole, and never both, which
      // z-fights.
      expect(plate.size + lit.size, `${look}: cells drawn`).toBe(VISOR_PLATE_COUNT);

      for (const key of lit) {
        expect(plate.has(key), `${look}: ${key} drawn by both meshes`).toBe(false);
      }

      // And it is this face that is lit, not the last one's leftovers.
      const glowing = (AGENT_ROBOT.faces[lookFace(look)] ?? []).filter((cell) =>
        FACE_LIGHT_ROLES.includes(cell.role),
      );

      expect(lit.size, `${look}: glowing face cells`).toBe(glowing.length);
    }
  });

  it('colours every plate cell either the visor or its own face', () => {
    // The direction that matters for the neutral face: the smile's corner
    // cells must come back as visor, not stay glyph and not go missing.
    robots.setAgents([stateFor({ look: 'unverified' })]);
    robots.update(0.5);

    const visorHex = new Color(lookColour('unverified', 'visor')).getHexString();
    const glyphHex = new Color(lookColour('unverified', 'glyph')).getHexString();
    const counts = { visor: 0, glyph: 0, other: 0 };

    for (let local = 0; local < VISOR_PLATE_COUNT; local += 1) {
      const colour = new Color();

      robots.body.getColorAt(BODY_VOXEL_COUNT + local, colour);

      const hex = colour.getHexString();

      if (hex === visorHex) counts.visor += 1;
      else if (hex === glyphHex) counts.glyph += 1;
      else counts.other += 1;
    }

    // The neutral face is nine glyph cells; the other 68 are the visor.
    expect(counts.glyph).toBe(9);
    expect(counts.visor).toBe(VISOR_PLATE_COUNT - 9);
    expect(counts.other).toBe(0);
  });

  it('puts the whole plate on the visor, at one depth', () => {
    robots.setAgents([stateFor({ look: 'villain' })]);
    robots.update(0.5);

    const depths = new Set<string>();

    for (const key of drawnPositions(robots.body, BODY_VOXEL_COUNT, VISOR_PLATE_COUNT)) {
      depths.add(key.split('|')[2] ?? '');
    }
    for (const key of drawnPositions(robots.unlit, LIGHT_VOXEL_COUNT, FACE_SLOTS)) {
      depths.add(key.split('|')[2] ?? '');
    }

    // One z for all of it, so the face cannot sit in front of or behind the
    // plate it is part of.
    expect(depths.size).toBe(1);
  });

  it("glows the villain's X eyes and nothing else's face", () => {
    robots.setAgents([stateFor({ look: 'villain' })]);
    robots.update(0.5);

    // The X overlay's 13 cells sit in the unlit face slots.
    expect(isDrawn(robots.unlit, LIGHT_VOXEL_COUNT)).toBe(true);

    robots.setAgents([stateFor({ look: 'verified' })]);
    robots.update(0.5);

    // The smile is glyph-roled, so it is a tone-mapped body voxel instead.
    expect(isDrawn(robots.unlit, LIGHT_VOXEL_COUNT)).toBe(false);
    expect(isDrawn(robots.body, BODY_VOXEL_COUNT)).toBe(true);
  });
});

describe('the marker and the ring', () => {
  let robots: AgentRobots;

  beforeEach(() => {
    robots = createAgentRobots();
  });

  it('is hidden while paying and after payment', () => {
    robots.setAgents([stateFor({ markerHidden: true })]);
    robots.update(0.5);

    for (let index = 0; index < QUEST_MARKER.cubes.length; index += 1) {
      expect(isDrawn(robots.markers, index), `marker ${index}`).toBe(false);
    }

    robots.setAgents([stateFor({ markerHidden: false })]);
    robots.update(0.5);

    expect(isDrawn(robots.markers, 0)).toBe(true);
  });

  it('shows no ring until an agent is selected', () => {
    robots.setAgents([stateFor()]);
    robots.update(0.5);

    expect(robots.ring.visible).toBe(false);

    robots.select('agent-a');
    robots.update(0.5);

    expect(robots.ring.visible).toBe(true);
  });

  it('keeps the ring on the floor, never following the bob', () => {
    robots.setAgents([stateFor()]);
    robots.select('agent-a');

    // Several frames apart, so the robot's bob is at different heights.
    const heights = new Set<number>();

    for (const t of [0.5, 0.9, 1.4, 2.1, 2.8]) {
      robots.update(t);
      heights.add(robots.ring.position.y);
    }

    // Decision 7: one height, always, so it never dips under the grid.
    expect([...heights]).toEqual([RING_HEIGHT_UNITS]);
  });

  it('follows the robot across the floor', () => {
    robots.setAgents([stateFor({ slot: 2 })]);
    robots.select('agent-a');
    robots.update(0);
    robots.update(0.1);

    const early = robots.ring.position.x;

    robots.update(walkInDurationMs(2) / 1000);

    const arrived = robots.ring.position.x;

    expect(early).not.toBeCloseTo(arrived, 3);
    expect(arrived).toBeCloseTo(SLOTS_UNITS[2]?.[0] ?? 0, 6);
  });

  it('moves the ring to another robot and shows only one', () => {
    robots.setAgents([stateFor({ id: 'a', slot: 0 }), stateFor({ id: 'b', slot: 2 })]);
    robots.select('a');
    robots.update(walkInDurationMs(2) / 1000);

    const first = robots.ring.position.x;

    robots.select('b');
    robots.update(walkInDurationMs(2) / 1000);

    expect(robots.ring.position.x).not.toBeCloseTo(first, 3);
    expect(robots.ring.visible).toBe(true);
  });

  it('drops the ring when the selected robot goes', () => {
    robots.setAgents([stateFor()]);
    robots.select('agent-a');
    robots.update(1);

    expect(robots.ring.visible).toBe(true);

    robots.setAgents([]);
    robots.update(1 + (LEAVE_MS / 1000) * 1.01);

    expect(robots.ring.visible).toBe(false);
  });
});

describe('leaving', () => {
  let robots: AgentRobots;

  beforeEach(() => {
    robots = createAgentRobots();
  });

  it('turns back and vanishes at the portal within the leave time', () => {
    robots.setAgents([stateFor()]);
    robots.update(0);
    robots.update(walkInDurationMs(0) / 1000);

    const start = walkInDurationMs(0) / 1000;

    robots.setAgents([stateFor({ leaving: true })]);
    robots.update(start);

    expect(robots.has('agent-a')).toBe(true);

    // Just before the 800 ms is up it is still there; after, it is gone.
    robots.update(start + (LEAVE_MS / 1000) * 0.95);
    expect(robots.has('agent-a')).toBe(true);

    robots.update(start + (LEAVE_MS / 1000) * 1.01);
    expect(robots.has('agent-a')).toBe(false);
  });

  it('sends away only the agent that was sent away', () => {
    robots.setAgents([stateFor({ id: 'a', slot: 0 }), stateFor({ id: 'b', slot: 1 })]);
    robots.update(0);
    robots.update(2);

    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1 }),
    ]);
    robots.update(2);
    // Just past the leave time rather than exactly on it: landing on the
    // boundary tests floating-point arithmetic, not the behaviour.
    robots.update(2 + (LEAVE_MS / 1000) * 1.01);

    expect(robots.has('a')).toBe(false);
    expect(robots.has('b')).toBe(true);
  });

  it('turns a robot still walking in back from where it is', () => {
    robots.setAgents([stateFor({ slot: 2 })]);
    robots.update(0);
    // A third of the way out, nowhere near its slot.
    robots.update(0.3);

    const partway = positionOf(robots.body, 0).z;

    robots.setAgents([stateFor({ slot: 2, leaving: true })]);
    robots.update(0.3);

    // It does not jump to its slot to begin leaving: the next frame is still
    // about where it was.
    robots.update(0.32);
    expect(positionOf(robots.body, 0).z).toBeLessThan(partway + 0.5);
  });

  it('hides a robot as it reaches the portal, not as it sets off', () => {
    robots.setAgents([stateFor()]);
    robots.update(0);
    robots.update(2);

    robots.setAgents([stateFor({ leaving: true })]);
    robots.update(2);

    // Still visible the moment it turns.
    expect(isDrawn(robots.body, 0)).toBe(true);

    // All but gone at the end of the glide home.
    robots.update(2 + (LEAVE_MS / 1000) * 0.995);
    expect(isDrawn(robots.body, 0)).toBe(false);
  });
});

describe('what catches the pointer', () => {
  let robots: AgentRobots;
  let camera: PerspectiveCamera;

  beforeEach(() => {
    robots = createAgentRobots();
    // The brief's front start pose. Note it looks **up** at the gate — the
    // target is 32 units high — so the middle of the screen passes well above
    // the robots standing on the floor. Every ray below is therefore aimed at
    // a point on the robot and projected, rather than assumed to be centred.
    camera = new PerspectiveCamera(40, 1440 / 900, 0.1, 1000);
    camera.position.set(0, 17.5, 123);
    camera.lookAt(0, 32, 8.5);
    camera.updateMatrixWorld(true);
  });

  /** Where a point in the scene lands on screen, in NDC. */
  function ndcOf(x: number, y: number, z: number): { x: number; y: number } {
    const projected = new Vector3(x, y, z).project(camera);

    return { x: projected.x, y: projected.y };
  }

  /** The middle of the robot standing in a slot: chest height, on its slot. */
  function atRobot(slot: number): { x: number; y: number } {
    const place = SLOTS_UNITS[slot] ?? [0, 0, 0];
    // Half way up the body, which starts 9 voxels off the floor and ends at
    // 51 — so about 4.8 units, comfortably inside the hit box.
    return ndcOf(place[0], 4.8, place[2]);
  }

  it('is nothing before a cast arrives', () => {
    robots.update(0);

    const at = atRobot(1);

    expect(robots.pick(camera, at.x, at.y)).toBeNull();
  });

  it('is nothing while a robot is still inside the portal', () => {
    robots.setAgents([stateFor({ slot: 1 })]);
    robots.update(0);

    // Hidden things never catch the pointer — the other half of decision 8.
    const at = atRobot(1);

    expect(robots.pick(camera, at.x, at.y)).toBeNull();
  });

  it('is the robot standing in the centre once it is out', () => {
    robots.setAgents([stateFor({ id: 'centre', slot: 1 })]);
    robots.update(0);
    robots.update(walkInDurationMs(1) / 1000);

    const at = atRobot(1);
    const hit = robots.pick(camera, at.x, at.y);

    expect(hit?.id).toBe('centre');
    expect(hit?.distance).toBeGreaterThan(0);
  });

  it('is each robot under its own slot, and nothing between them', () => {
    robots.setAgents([
      stateFor({ id: 'left', slot: 0 }),
      stateFor({ id: 'centre', slot: 1 }),
      stateFor({ id: 'right', slot: 2 }),
    ]);
    robots.update(0);
    robots.update(walkInDurationMs(2) / 1000);

    for (const [slot, id] of [
      [0, 'left'],
      [1, 'centre'],
      [2, 'right'],
    ] as const) {
      const at = atRobot(slot);

      expect(robots.pick(camera, at.x, at.y)?.id, `slot ${slot}`).toBe(id);
    }
  });

  it('reports a distance, so the gate behind can be compared rather than beaten', () => {
    robots.setAgents([stateFor({ id: 'centre', slot: 1 })]);
    robots.update(0);
    robots.update(walkInDurationMs(1) / 1000);

    const at = atRobot(1);
    const hit = robots.pick(camera, at.x, at.y);

    expect(hit).not.toBeNull();
    // The centre slot is 15.36 units out from the gate and the camera is at
    // z 123, so the robot is a little over 100 units away — and nearer than
    // the gate standing behind it.
    expect(hit?.distance).toBeGreaterThan(90);
    expect(hit?.distance).toBeLessThan(120);
  });

  it('stops catching the pointer once its robot has gone', () => {
    robots.setAgents([stateFor({ id: 'centre', slot: 1 })]);
    robots.update(0);
    robots.update(2);

    const at = atRobot(1);

    expect(robots.pick(camera, at.x, at.y)?.id).toBe('centre');

    robots.setAgents([]);
    robots.update(2 + (LEAVE_MS / 1000) * 1.01);

    // Which is what lets the cursor go back to the default when a hovered
    // robot disappears.
    expect(robots.pick(camera, at.x, at.y)).toBeNull();
  });
});

describe('an agent sent away stays away', () => {
  let robots: AgentRobots;

  /** The three, standing in their slots with every walk-in finished. */
  function threeStanding(): AgentSceneState[] {
    const cast = [
      stateFor({ id: 'a', slot: 0 }),
      stateFor({ id: 'b', slot: 1 }),
      stateFor({ id: 'c', slot: 2 }),
    ];

    robots.setAgents(cast);
    robots.update(0);
    robots.update(walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1);

    return cast;
  }

  /** One leave, plus a hair, so nothing lands on the boundary. */
  const leave = (LEAVE_MS / 1000) * 1.01;

  beforeEach(() => {
    robots = createAgentRobots();
  });

  it('does not bring the first one back when a second is sent away', () => {
    threeStanding();
    let clock = walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1;

    // A is sent away. The page keeps it in the list with the flag set, which
    // is the shape that found this bug by hand.
    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1 }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);
    clock += leave;
    robots.update(clock);

    expect(robots.has('a')).toBe(false);

    // B is sent away, and A is still listed as leaving — which is exactly the
    // press that used to resurrect A and replay its whole exit.
    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1, leaving: true }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);

    expect(robots.has('a')).toBe(false);
    expect(robots.has('b')).toBe(true);
    expect(robots.has('c')).toBe(true);

    // And it stays gone while B glides home, rather than walking out again.
    clock += leave / 2;
    robots.update(clock);
    expect(robots.has('a')).toBe(false);

    clock += leave;
    robots.update(clock);
    expect(robots.has('a')).toBe(false);
    expect(robots.has('b')).toBe(false);
    expect(robots.has('c')).toBe(true);
  });

  it('does not bring either of the first two back when the third goes', () => {
    threeStanding();
    let clock = walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1;

    for (const going of [['a'], ['a', 'b'], ['a', 'b', 'c']]) {
      robots.setAgents([
        stateFor({ id: 'a', slot: 0, leaving: going.includes('a') }),
        stateFor({ id: 'b', slot: 1, leaving: going.includes('b') }),
        stateFor({ id: 'c', slot: 2, leaving: going.includes('c') }),
      ]);
      robots.update(clock);
      clock += leave;
      robots.update(clock);
    }

    // All three went, each once, and none came back for a second exit.
    expect(robots.has('a')).toBe(false);
    expect(robots.has('b')).toBe(false);
    expect(robots.has('c')).toBe(false);
  });

  it('draws nothing at all for a departed agent', () => {
    threeStanding();
    let clock = walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1;

    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1 }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);
    clock += leave;
    robots.update(clock);

    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1, leaving: true }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);

    // Two robots are drawn, not three: a departed one has no body and no
    // marker, so nothing of it can come back.
    const drawnBodies = [0, 1, 2].filter((index) => isDrawn(robots.body, index * BODY_STRIDE));
    const drawnMarkers = [0, 1, 2].filter((index) =>
      isDrawn(robots.markers, index * QUEST_MARKER.cubes.length),
    );

    expect(drawnBodies).toHaveLength(2);
    expect(drawnMarkers).toHaveLength(2);
  });

  it('takes its ring with it, and cannot be selected again', () => {
    threeStanding();
    let clock = walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1;

    robots.select('a');
    robots.update(clock);
    expect(robots.ring.visible).toBe(true);

    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1 }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);
    clock += leave;
    robots.update(clock);

    // The ring goes with the robot, and keeps going: selecting a departed
    // agent lights nothing, so the page cannot bring its card back either.
    expect(robots.ring.visible).toBe(false);
    expect(robots.hasArrived('a')).toBe(false);

    robots.select('a');
    robots.update(clock);

    expect(robots.ring.visible).toBe(false);
  });

  it('never catches the pointer again once it has gone', () => {
    threeStanding();
    let clock = walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1;

    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1 }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);
    clock += leave;
    robots.update(clock);

    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1, leaving: true }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);

    expect(robots.cardAnchorOf('a')).toBeNull();
  });

  it('brings all three in fresh in a new round, same ids and all', () => {
    threeStanding();
    let clock = walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1;

    // The whole cast goes home, as the end of a round sends them.
    robots.setAgents([
      stateFor({ id: 'a', slot: 0, leaving: true }),
      stateFor({ id: 'b', slot: 1, leaving: true }),
      stateFor({ id: 'c', slot: 2, leaving: true }),
    ]);
    robots.update(clock);
    clock += leave;
    robots.update(clock);

    expect(robots.has('a')).toBe(false);

    // A new round: the floor is cleared, then the same three ids arrive again.
    robots.setAgents([]);
    robots.update(clock);
    robots.setAgents([
      stateFor({ id: 'a', slot: 0 }),
      stateFor({ id: 'b', slot: 1 }),
      stateFor({ id: 'c', slot: 2 }),
    ]);
    robots.update(clock);

    expect(robots.has('a')).toBe(true);
    expect(robots.has('b')).toBe(true);
    expect(robots.has('c')).toBe(true);

    clock += walkInDurationMs(SLOT_COUNT - 1) / 1000 + 0.1;
    robots.update(clock);

    // And they really walk out rather than appearing mid-exit.
    expect(positionOf(robots.body, 0).y).toBeGreaterThan(0);
  });
});
