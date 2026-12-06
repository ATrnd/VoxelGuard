/**
 * The agent robots: the body, the lights, the face, the flame, the quest marker
 * and the selection ring.
 *
 * `docs/visual-spec/05-robots.md` decision 8: the model is built from
 * `05-robot.json`, only the **2,212 visible** voxels are drawn, and a look is a
 * **recolour per instance on one geometry** — never a second robot kept in
 * reserve. Decision 9: **one clock** drives walking, bobbing, the flame, the
 * marker and the reveal.
 *
 * Not a number in this file is its own. Everything comes from
 * `agent-maths.ts`, which imports no three so a test can reach it, and
 * `agent-robots.source.test.ts` reads this file as text to say that nothing was
 * typed again here.
 *
 * **Why the face and the lights have slots of their own.** The data's voxel
 * list carries the *smile* face baked in as its nine `glyph` voxels, and each
 * theme swaps in its own overlay in their place. So the nine are left out of
 * the body's static set and the current look's overlay is drawn into dedicated
 * slots instead — otherwise an overlay would z-fight the face underneath it.
 * The same trick covers the lights: a look either glows them, in which case
 * they belong to the unlit mesh, or it does not, in which case they are
 * ordinary tone-mapped body voxels. Both sets of instances exist and the look
 * decides which is scaled to nothing — that is cheaper and simpler than
 * swapping a material, which cannot vary per instance.
 */

import {
  Box3,
  BoxGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Raycaster,
  RingGeometry,
  Vector2,
  Vector3,
  type PerspectiveCamera,
} from 'three';

import { AGENT_ROBOT, QUEST_MARKER, type RobotVoxel } from '../assets/index';

import {
  BODY_MATERIAL_COLOUR,
  BODY_METALNESS,
  BODY_ROUGHNESS,
  FLAME_CELL_VOXELS,
  FLAME_CUBE_COUNT,
  LEAVE_MS,
  MARKER_BASE_UNITS,
  MARKER_CUBE_SIZE_UNITS,
  RING_COLOUR,
  RING_HEIGHT_UNITS,
  RING_INNER_UNITS,
  RING_OPACITY,
  RING_OUTER_UNITS,
  RING_SEGMENTS,
  SLOTS_UNITS,
  SLOT_COUNT,
  SPAWN_UNITS,
  bobUnits,
  easeOutCubic,
  flameCellToRobotVoxels,
  flameColourAt,
  flameCubeCentre,
  flameHeat,
  flameK,
  flameN,
  flameOut,
  flameSeed,
  flameW,
  hiddenAtPortal,
  lookColour,
  lookFace,
  lookLights,
  markerColour,
  markerHeightUnits,
  markerSpinRadians,
  robotVoxelsToFlameCell,
  slotXVoxels,
  walkInDurationMs,
  walkPosition,
  type AgentLook,
  type MarkerColour,
} from './agent-maths';
import { voxelsToUnits } from './grid-maths';
import type { ForegroundHit } from './gate-pointer';

/**
 * One agent as the scene receives it: plain values only.
 *
 * No type from the rendering library, and no role. `look` and `marker` arrive
 * already decided by the game, because what a verdict means is the game's
 * business and drawing it is this layer's.
 */
export interface AgentSceneState {
  readonly id: string;
  readonly slot: number;
  readonly look: AgentLook;
  readonly marker: MarkerColour;
  readonly markerHidden: boolean;
  /** Set when the agent is on its way out, so its robot turns for the portal. */
  readonly leaving: boolean;
}

/**
 * The most face cells any overlay has: the X eyes, at 13. Taken from the data
 * rather than typed, so an overlay gaining a cell cannot overflow its slots.
 */
export const FACE_SLOTS = Math.max(
  ...Object.values(AGENT_ROBOT.faces).map((cells) => cells.length),
);

/** The visible voxels, less the baked face, which an overlay replaces. */
const BODY_VOXELS: readonly RobotVoxel[] = Object.freeze(
  AGENT_ROBOT.voxels.filter((voxel) => voxel.visible && voxel.role !== 'glyph'),
);

/** The visible light voxels, which a look either glows or leaves alone. */
const LIGHT_VOXELS: readonly RobotVoxel[] = Object.freeze(
  AGENT_ROBOT.voxels.filter((voxel) => voxel.visible && voxel.light),
);

/** Where each light voxel sits in the body mesh, so it can be hidden there. */
const LIGHT_BODY_INDICES: readonly number[] = Object.freeze(
  LIGHT_VOXELS.map((light) => BODY_VOXELS.indexOf(light)).filter((index) => index >= 0),
);

export const BODY_VOXEL_COUNT = BODY_VOXELS.length;
export const LIGHT_VOXEL_COUNT = LIGHT_VOXELS.length;

/** How many body instances one agent owns: its voxels, then its face slots. */
export const BODY_STRIDE = BODY_VOXEL_COUNT + FACE_SLOTS;
/** How many unlit instances one agent owns: its lights, then its face slots. */
export const UNLIT_STRIDE = LIGHT_VOXEL_COUNT + FACE_SLOTS;

/** A matrix that draws nothing, for an instance this frame has no use for. */
const NOTHING = new Matrix4().makeScale(0, 0, 0);

/** The y axis, reused for the marker's spin rather than allocated per frame. */
const Y_AXIS = new Vector3(0, 1, 0);

export interface AgentRobots {
  /** The tone-mapped body, recoloured per instance. */
  readonly body: InstancedMesh;
  /** The lights and the glowing face cells, exempt from tone mapping. */
  readonly unlit: InstancedMesh;
  readonly flame: InstancedMesh;
  readonly markers: InstancedMesh;
  readonly ring: Mesh;
  /**
   * The cast, as plain values. Diffed by id: a new one starts walking out of
   * the portal, one that has gone or is leaving turns back, and one already
   * here keeps its clock.
   */
  setAgents(agents: readonly AgentSceneState[]): void;
  /** Which agent is selected, or `null`. */
  select(id: string | null): void;
  /** Everything that moves, from one clock. */
  update(seconds: number): void;
  /** The nearest robot, flame or marker under that point on screen. */
  pick(camera: PerspectiveCamera, ndcX: number, ndcY: number): ForegroundHit | null;
  /** Whether that agent is drawn at all, so a caller can tell it has gone. */
  has(id: string): boolean;
  dispose(): void;
}

/** What the scene remembers about an agent that the plain state does not carry. */
interface Robot {
  state: AgentSceneState;
  /** When it began walking out of the portal, on the shared clock. */
  readonly arrivedAt: number;
  /** When it began walking back, or `null` while it is staying. */
  leftAt: number | null;
  /** Where it was when it turned back, so it leaves from there. */
  turnedFrom: readonly [number, number, number] | null;
  /** Where it is now, in units, kept for the ring and the hit box. */
  position: readonly [number, number, number];
}

function slotUnits(slot: number): readonly [number, number, number] {
  return SLOTS_UNITS[slot] ?? SPAWN_UNITS;
}

export function createAgentRobots(): AgentRobots {
  const maxAgents = SLOT_COUNT;

  const bodyGeometry = new BoxGeometry(1, 1, 1);
  const unlitGeometry = new BoxGeometry(1, 1, 1);
  const flameGeometry = new BoxGeometry(1, 1, 1);
  const markerGeometry = new BoxGeometry(1, 1, 1);
  const ringGeometry = new RingGeometry(RING_INNER_UNITS, RING_OUTER_UNITS, RING_SEGMENTS);

  const bodyMaterial = new MeshStandardMaterial({
    // White, so the per-instance colour arrives untinted — three multiplies
    // the two together, exactly as the gate's lit material does.
    color: BODY_MATERIAL_COLOUR,
    roughness: BODY_ROUGHNESS,
    metalness: BODY_METALNESS,
    flatShading: true,
    emissive: new Color(0x000000),
    emissiveIntensity: 0,
    toneMapped: true,
    fog: false,
  });

  const unlitMaterial = new MeshBasicMaterial({
    color: BODY_MATERIAL_COLOUR,
    // Off, so a glowing light reaches the screen as its exact hex however
    // bright the rest of the scene becomes.
    toneMapped: false,
    fog: false,
  });

  const flameMaterial = new MeshBasicMaterial({
    color: BODY_MATERIAL_COLOUR,
    toneMapped: false,
    fog: false,
  });

  const markerMaterial = new MeshBasicMaterial({
    color: BODY_MATERIAL_COLOUR,
    toneMapped: false,
    fog: false,
  });

  const ringMaterial = new MeshBasicMaterial({
    color: new Color(RING_COLOUR),
    toneMapped: false,
    transparent: true,
    opacity: RING_OPACITY,
    fog: false,
  });

  const body = new InstancedMesh(bodyGeometry, bodyMaterial, maxAgents * BODY_STRIDE);
  const unlit = new InstancedMesh(unlitGeometry, unlitMaterial, maxAgents * UNLIT_STRIDE);
  const flame = new InstancedMesh(flameGeometry, flameMaterial, maxAgents * FLAME_CUBE_COUNT);
  const markers = new InstancedMesh(
    markerGeometry,
    markerMaterial,
    maxAgents * QUEST_MARKER.cubes.length,
  );
  const ring = new Mesh(ringGeometry, ringMaterial);

  for (const mesh of [body, unlit, flame, markers]) {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // The robots stand in front of the gate the camera is always looking at,
    // and each mesh is one object as far as the frustum is concerned.
    mesh.frustumCulled = false;
  }

  ring.castShadow = false;
  ring.receiveShadow = false;
  // Flat on the floor: a ring is built in the xy plane and the floor is xz.
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;

  /** In the order they were given, which is the order their clocks run in. */
  let robots: Robot[] = [];
  let selected: string | null = null;
  let now = 0;

  const matrix = new Matrix4();
  const position = new Vector3();
  const turn = new Quaternion();
  const scale = new Vector3();
  const colour = new Color();

  /** The hit box per agent, rebuilt each frame from where its robot is. */
  const hitBoxes = new Map<string, Box3>();

  function place(
    mesh: InstancedMesh,
    index: number,
    x: number,
    y: number,
    z: number,
    sizeX: number,
    sizeY: number,
    sizeZ: number,
  ): void {
    position.set(x, y, z);
    turn.identity();
    scale.set(sizeX, sizeY, sizeZ);
    mesh.setMatrixAt(index, matrix.compose(position, turn, scale));
  }

  function hide(mesh: InstancedMesh, index: number): void {
    mesh.setMatrixAt(index, NOTHING);
  }

  /**
   * How far along its walk a robot is, and which way.
   *
   * One function for both directions, because the brief makes them the same
   * line: out of the portal to the slot, and back along it. A robot still
   * walking in turns back **from where it is**, which is why the leave
   * interpolates from the position it had when it turned.
   */
  function poseOf(robot: Robot): {
    readonly at: readonly [number, number, number];
    readonly hidden: boolean;
  } {
    const slot = slotUnits(robot.state.slot);

    if (robot.leftAt !== null) {
      const progress = (now - robot.leftAt) / (LEAVE_MS / 1000);
      const from = robot.turnedFrom ?? slot;
      const at = walkPosition(from, SPAWN_UNITS, progress);

      // Leaving, the eased progress runs toward the portal, so the robot is
      // hidden as it *arrives* there rather than as it sets off.
      return { at, hidden: hiddenAtPortal(1 - easeOutCubic(progress)) };
    }

    const duration = walkInDurationMs(robot.state.slot) / 1000;
    const progress = (now - robot.arrivedAt) / duration;
    const at = walkPosition(SPAWN_UNITS, slot, progress);

    return { at, hidden: hiddenAtPortal(easeOutCubic(progress)) };
  }

  function drawBody(robot: Robot, agentIndex: number, baseY: number, hidden: boolean): void {
    const { look } = robot.state;
    const lights = lookLights(look);
    const glowing = lights.glowing;
    const base = agentIndex * BODY_STRIDE;
    const [x, , z] = robot.position;

    // The static voxels. A voxel's cell is its centre already, so nothing is
    // offset here beyond the robot's own place on the floor.
    BODY_VOXELS.forEach((voxel, local) => {
      const index = base + local;

      if (hidden) {
        hide(body, index);
        return;
      }

      place(
        body,
        index,
        x + voxelsToUnits(voxel.position[0]),
        baseY + voxelsToUnits(voxel.position[1]),
        z + voxelsToUnits(voxel.position[2]),
        voxelsToUnits(1),
        voxelsToUnits(1),
        voxelsToUnits(1),
      );
      body.setColorAt(index, colour.set(lookColour(look, voxel.role)));
    });

    // A light the look does not glow is an ordinary body voxel; one it does
    // glow is drawn by the unlit mesh instead, so this copy stands down.
    if (glowing) {
      for (const local of LIGHT_BODY_INDICES) hide(body, base + local);
    }

    // The face overlay, in the body mesh while it is not a glowing one.
    const faceCells = AGENT_ROBOT.faces[lookFace(look)] ?? [];
    const faceGlows = faceCells.some((cell) => cell.role !== 'glyph');

    for (let slotIndex = 0; slotIndex < FACE_SLOTS; slotIndex += 1) {
      const index = base + BODY_VOXELS.length + slotIndex;
      const cell = faceCells[slotIndex];

      if (hidden || faceGlows || cell === undefined) {
        hide(body, index);
        continue;
      }

      place(
        body,
        index,
        x + voxelsToUnits(cell.position[0]),
        baseY + voxelsToUnits(cell.position[1]),
        z + voxelsToUnits(cell.position[2]),
        voxelsToUnits(1),
        voxelsToUnits(1),
        voxelsToUnits(1),
      );
      body.setColorAt(index, colour.set(lookColour(look, cell.role)));
    }
  }

  function drawUnlit(robot: Robot, agentIndex: number, baseY: number, hidden: boolean): void {
    const { look } = robot.state;
    const lights = lookLights(look);
    const base = agentIndex * UNLIT_STRIDE;
    const [x, , z] = robot.position;

    LIGHT_VOXELS.forEach((voxel, local) => {
      const index = base + local;

      if (hidden || !lights.glowing) {
        hide(unlit, index);
        return;
      }

      place(
        unlit,
        index,
        x + voxelsToUnits(voxel.position[0]),
        baseY + voxelsToUnits(voxel.position[1]),
        z + voxelsToUnits(voxel.position[2]),
        voxelsToUnits(1),
        voxelsToUnits(1),
        voxelsToUnits(1),
      );
      unlit.setColorAt(index, colour.set(lights.colour));
    });

    const faceCells = AGENT_ROBOT.faces[lookFace(look)] ?? [];
    const faceGlows = faceCells.some((cell) => cell.role !== 'glyph');

    for (let slotIndex = 0; slotIndex < FACE_SLOTS; slotIndex += 1) {
      const index = base + LIGHT_VOXELS.length + slotIndex;
      const cell = faceCells[slotIndex];

      if (hidden || !faceGlows || cell === undefined) {
        hide(unlit, index);
        continue;
      }

      place(
        unlit,
        index,
        x + voxelsToUnits(cell.position[0]),
        baseY + voxelsToUnits(cell.position[1]),
        z + voxelsToUnits(cell.position[2]),
        voxelsToUnits(1),
        voxelsToUnits(1),
        voxelsToUnits(1),
      );
      unlit.setColorAt(index, colour.set(lookColour(look, cell.role)));
    }
  }

  function drawFlame(robot: Robot, agentIndex: number, baseY: number, hidden: boolean): void {
    const { look } = robot.state;
    const seed = flameSeed(robot.state.slot);
    const base = agentIndex * FLAME_CUBE_COUNT;
    const [x, , z] = robot.position;

    AGENT_ROBOT.flame.forEach((cube, local) => {
      const index = base + local;

      if (hidden) {
        hide(flame, index);
        return;
      }

      const n = flameN(now, local, seed);
      const k = flameK(cube.level, n);
      const w = flameW(cube.level, n);
      const heat = flameHeat(flameOut(cube.level), n);

      // The cube's cell in the flame frame, then its animated centre there,
      // then back into the robot's voxels — the brief's own order, with each
      // step a function from `agent-maths.ts`.
      const cell = robotVoxelsToFlameCell(cube.position);
      const at = flameCellToRobotVoxels(flameCubeCentre(cell, k));

      place(
        flame,
        index,
        x + voxelsToUnits(at[0]),
        baseY + voxelsToUnits(at[1]),
        z + voxelsToUnits(at[2]),
        voxelsToUnits(w * FLAME_CELL_VOXELS),
        voxelsToUnits(k * FLAME_CELL_VOXELS),
        voxelsToUnits(w * FLAME_CELL_VOXELS),
      );

      const [r, g, b] = flameColourAt(look, heat);

      flame.setColorAt(index, colour.setRGB(r, g, b));
    });
  }

  function drawMarker(robot: Robot, agentIndex: number, baseY: number, hidden: boolean): void {
    const base = agentIndex * QUEST_MARKER.cubes.length;
    const [x, , z] = robot.position;
    const away = hidden || robot.state.markerHidden;
    const hex = markerColour(robot.state.marker);
    // The marker's own bob, on top of the robot's. The cubes are measured from
    // the marker's base, so what has to be added is the difference between
    // where the marker is now and where it rests.
    const lift = markerHeightUnits(now) - MARKER_BASE_UNITS;
    const spin = markerSpinRadians(now);

    QUEST_MARKER.cubes.forEach((cube, local) => {
      const index = base + local;

      if (away) {
        hide(markers, index);
        return;
      }

      // Spun about the marker's own axis, which is the robot's centre, so a
      // cube off the axis would swing — none is, and the spin still has to be
      // applied for the "!" to read as turning.
      position.set(x, baseY + voxelsToUnits(cube.position[1]) + lift, z);
      turn.setFromAxisAngle(Y_AXIS, spin);
      scale.set(MARKER_CUBE_SIZE_UNITS, MARKER_CUBE_SIZE_UNITS, MARKER_CUBE_SIZE_UNITS);
      markers.setMatrixAt(index, matrix.compose(position, turn, scale));
      markers.setColorAt(index, colour.set(hex));
    });
  }

  function drawRing(): void {
    const chosen = robots.find((robot) => robot.state.id === selected);

    // Shown while selected and not leaving, and following the robot's x and z
    // but not its bob (decision 7) — so it never dips under the grid.
    if (chosen === undefined || chosen.leftAt !== null) {
      ring.visible = false;
      return;
    }

    ring.visible = true;
    ring.position.set(chosen.position[0], RING_HEIGHT_UNITS, chosen.position[2]);
  }

  function refreshHitBoxes(): void {
    hitBoxes.clear();

    for (const robot of robots) {
      const pose = poseOf(robot);

      // Hidden at the portal catches no pointer, which is the other half of
      // "hidden things never catch the pointer".
      if (pose.hidden) continue;

      const [x, , z] = robot.position;
      // The visible body and the flame together, plus the marker above, in the
      // robot's own voxels — so the box covers what is drawn and nothing else.
      const low = AGENT_ROBOT.boundingBox.withFlame.min;
      const high = AGENT_ROBOT.boundingBox.withFlame.max;
      const markerTop = robot.state.markerHidden ? high[1] : QUEST_MARKER.boundingBox.max[1];

      hitBoxes.set(
        robot.state.id,
        new Box3(
          new Vector3(x + voxelsToUnits(low[0]), voxelsToUnits(low[1]), z + voxelsToUnits(low[2])),
          new Vector3(
            x + voxelsToUnits(high[0]),
            voxelsToUnits(markerTop),
            z + voxelsToUnits(high[2]),
          ),
        ),
      );
    }
  }

  function commit(): void {
    for (const mesh of [body, unlit, flame, markers]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
    }
  }

  return {
    body,
    unlit,
    flame,
    markers,
    ring,

    setAgents(agents: readonly AgentSceneState[]): void {
      const byId = new Map(robots.map((robot) => [robot.state.id, robot]));
      const next: Robot[] = [];

      for (const state of agents) {
        const existing = byId.get(state.id);

        if (existing === undefined) {
          next.push({
            state,
            arrivedAt: now,
            leftAt: state.leaving ? now : null,
            turnedFrom: null,
            position: SPAWN_UNITS,
          });
          continue;
        }

        existing.state = state;

        // Turning back is a one-way door: a robot that has started leaving
        // keeps the moment and the place it turned, so a state arriving twice
        // cannot restart its walk home.
        if (state.leaving && existing.leftAt === null) {
          existing.leftAt = now;
          existing.turnedFrom = existing.position;
        }

        next.push(existing);
        byId.delete(state.id);
      }

      // An agent dropped from the list has gone, and a robot does not vanish
      // on the spot: it turns back like any other, and is dropped once it
      // reaches the portal.
      for (const orphan of byId.values()) {
        if (orphan.leftAt === null) {
          orphan.leftAt = now;
          orphan.turnedFrom = orphan.position;
        }

        const progress = (now - orphan.leftAt) / (LEAVE_MS / 1000);

        if (progress < 1) next.push(orphan);
      }

      robots = next.slice(0, maxAgents);

      if (selected !== null && !robots.some((robot) => robot.state.id === selected)) {
        selected = null;
      }
    },

    select(id: string | null): void {
      // Clicking another robot moves the selection; clicking empty space does
      // nothing, which is the caller's business, not this function's.
      selected = id;
    },

    update(seconds: number): void {
      now = seconds;

      // A robot that has finished walking home is gone for good.
      robots = robots.filter((robot) => {
        if (robot.leftAt === null) return true;

        return (now - robot.leftAt) / (LEAVE_MS / 1000) < 1;
      });

      if (selected !== null && !robots.some((robot) => robot.state.id === selected)) {
        selected = null;
      }

      for (let agentIndex = 0; agentIndex < maxAgents; agentIndex += 1) {
        const robot = robots[agentIndex];

        if (robot === undefined) {
          // Every instance of an absent agent, drawn as nothing.
          for (let local = 0; local < BODY_STRIDE; local += 1) {
            hide(body, agentIndex * BODY_STRIDE + local);
          }
          for (let local = 0; local < UNLIT_STRIDE; local += 1) {
            hide(unlit, agentIndex * UNLIT_STRIDE + local);
          }
          for (let local = 0; local < FLAME_CUBE_COUNT; local += 1) {
            hide(flame, agentIndex * FLAME_CUBE_COUNT + local);
          }
          for (let local = 0; local < QUEST_MARKER.cubes.length; local += 1) {
            hide(markers, agentIndex * QUEST_MARKER.cubes.length + local);
          }
          continue;
        }

        const pose = poseOf(robot);

        robot.position = pose.at;

        // The bob rides on top of wherever the walk put the robot, and its
        // phase comes from the slot's x in voxels, so the three are out of
        // step without anything random.
        const baseY = pose.at[1] + bobUnits(now, slotXVoxels(robot.state.slot));

        drawBody(robot, agentIndex, baseY, pose.hidden);
        drawUnlit(robot, agentIndex, baseY, pose.hidden);
        drawFlame(robot, agentIndex, baseY, pose.hidden);
        drawMarker(robot, agentIndex, baseY, pose.hidden);
      }

      drawRing();
      refreshHitBoxes();
      commit();
    },

    pick(camera: PerspectiveCamera, ndcX: number, ndcY: number): ForegroundHit | null {
      const caster = new Raycaster();
      caster.setFromCamera(new Vector2(ndcX, ndcY), camera);

      let best: ForegroundHit | null = null;

      for (const [id, box] of hitBoxes) {
        const point = caster.ray.intersectBox(box, new Vector3());

        if (point === null) continue;

        const distance = caster.ray.origin.distanceTo(point);

        if (best === null || distance < best.distance) best = { id, distance };
      }

      return best;
    },

    has(id: string): boolean {
      return robots.some((robot) => robot.state.id === id);
    },

    dispose(): void {
      bodyGeometry.dispose();
      unlitGeometry.dispose();
      flameGeometry.dispose();
      markerGeometry.dispose();
      ringGeometry.dispose();
      bodyMaterial.dispose();
      unlitMaterial.dispose();
      flameMaterial.dispose();
      markerMaterial.dispose();
      ringMaterial.dispose();
      // Releases the instance matrix and colour attributes, which are buffers
      // of their own and not part of any geometry.
      body.dispose();
      unlit.dispose();
      flame.dispose();
      markers.dispose();
    },
  };
}
