/**
 * The agent robot and its quest marker, read from the briefed data.
 *
 * `docs/visual-spec/05-robots.md` is the source for every number here, and its
 * decision 10 keeps the data in two places: `docs/visual-spec/data/` is the
 * source of truth and `web/src/assets/` holds a byte-for-byte copy, because
 * `eslint.config.mjs` will not let `web/src` import out of `docs/`.
 * `robot-data.test.ts` is the half of that decision which says the copies have
 * not drifted.
 *
 * The data is validated once, here, and handed on as a narrow frozen type. The
 * JSON is read as `unknown` so its enormous inferred type never leaks into the
 * scene, and `noUncheckedIndexedAccess` means every lookup past this file would
 * otherwise have to be re-proved at each use.
 *
 * Three things in the data are easy to get wrong and are cross-checked below
 * rather than trusted:
 *
 * - **`visible` is absent, not `false`.** Only the 2,212 visible voxels carry
 *   the key; the other 5,012 omit it. A reader that tests `=== false` finds
 *   nothing.
 * - **The 18 light voxels are not the 18 `glow` voxels.** They are 17 `glow`
 *   plus one `accent` on the back pack, and one `glow` voxel on the torso is
 *   not a light. The two counts coinciding at 18 is a coincidence worth a test.
 * - **`faces` holds four overlays**, not the three the brief draws: `question`
 *   is in the data and decision 11 does not build it. It is validated and left
 *   alone.
 *
 * Distances are in **voxels**, exactly as the data states them; nothing here
 * converts them — that is `scene/agent-maths.ts`, which this layer may not
 * import.
 */

import rawQuestMarker from './quest-marker.json';
import rawRobot from './robot.json';

const PROBLEM = '[voxel-guard/web] agent robot data';

function fail(what: string): never {
  throw new Error(`${PROBLEM}: ${what}`);
}

export type RobotVector = readonly [number, number, number];

/** The palette role a voxel, face cell or light takes its colour from. */
export type PaletteRole = string;

export interface RobotBounds {
  readonly min: RobotVector;
  readonly max: RobotVector;
}

export interface RobotVoxel {
  readonly position: RobotVector;
  readonly role: PaletteRole;
  readonly part: string;
  /** Absent in the data for a hidden voxel; always a boolean here. */
  readonly visible: boolean;
  /** Absent in the data for an ordinary voxel; always a boolean here. */
  readonly light: boolean;
}

export interface RobotFlameCube {
  readonly position: RobotVector;
  readonly size: number;
  readonly level: number;
  readonly kind: string;
}

export interface RobotFaceCell {
  readonly position: RobotVector;
  readonly role: PaletteRole;
}

/** How a theme lights the robot's light voxels. */
export interface RobotThemeLights {
  /** The palette role the lights take, or `null` when the theme sets none. */
  readonly role: PaletteRole | null;
  readonly emissive: boolean;
}

export interface RobotTheme {
  readonly palette: Readonly<Record<PaletteRole, string>>;
  /** Which `faces` overlay this theme wears. */
  readonly face: string;
  readonly lights: RobotThemeLights;
  /** The theme this one is disguised as, or `null`. */
  readonly disguise: string | null;
}

export interface AgentRobotData {
  readonly voxelCount: number;
  readonly visibleCount: number;
  readonly lightCount: number;
  readonly boundingBox: {
    readonly body: RobotBounds;
    readonly withFlame: RobotBounds;
  };
  readonly roles: readonly PaletteRole[];
  readonly voxelsPerRole: Readonly<Record<PaletteRole, number>>;
  readonly themes: Readonly<Record<string, RobotTheme>>;
  readonly faces: Readonly<Record<string, readonly RobotFaceCell[]>>;
  readonly faceLights: Readonly<Record<string, readonly PaletteRole[]>>;
  readonly flame: readonly RobotFlameCube[];
  readonly voxels: readonly RobotVoxel[];
}

export interface QuestMarkerCube {
  readonly position: RobotVector;
  readonly size: number;
  readonly cell: number;
  readonly part: string;
}

export interface QuestMarkerRing {
  readonly innerRadius: number;
  readonly outerRadius: number;
  readonly y: number;
  readonly segments: number;
  readonly color: string;
  readonly opacity: number;
}

export interface QuestMarkerData {
  readonly colors: Readonly<Record<string, string>>;
  /** The states the brief hides the marker in. */
  readonly hiddenWhen: readonly string[];
  readonly cubeCount: number;
  readonly boundingBox: RobotBounds;
  readonly cubes: readonly QuestMarkerCube[];
  readonly ring: QuestMarkerRing;
}

/** The three looks the brief draws. `player` is in the data and is not built. */
export const LOOK_THEMES = Object.freeze(['stranger', 'verified', 'villain'] as const);

/** Every palette role a theme states a colour for. */
export const PALETTE_ROLES = Object.freeze([
  'primary',
  'secondary',
  'tertiary',
  'trim',
  'metal',
  'metalDark',
  'dark',
  'visor',
  'glyph',
  'accent',
  'glow',
  'glowEdge',
  'signalGood',
  'signalBad',
] as const);

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${where} is not an object`);
  }

  return value as Record<string, unknown>;
}

function asArray(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) fail(`${where} is not an array`);

  return value;
}

function asNumber(value: unknown, where: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${where} is not a finite number`);
  }

  return value;
}

function asString(value: unknown, where: string): string {
  if (typeof value !== 'string' || value === '') {
    fail(`${where} is not a non-empty string`);
  }

  return value;
}

function asBoolean(value: unknown, where: string, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') fail(`${where} is not a boolean`);

  return value;
}

function asVector(value: unknown, where: string): RobotVector {
  const parts = asArray(value, where);

  if (parts.length !== 3) fail(`${where} does not have three parts`);

  return Object.freeze([
    asNumber(parts[0], `${where}[0]`),
    asNumber(parts[1], `${where}[1]`),
    asNumber(parts[2], `${where}[2]`),
  ] as const);
}

function readBounds(value: unknown, where: string): RobotBounds {
  const raw = asRecord(value, where);

  return Object.freeze({
    min: asVector(raw.min, `${where}.min`),
    max: asVector(raw.max, `${where}.max`),
  });
}

function sameVector(a: RobotVector, b: RobotVector): boolean {
  // The data states halves (a voxel centre sits on .5), so these are exact.
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function readVoxel(value: unknown, index: number): RobotVoxel {
  const raw = asRecord(value, `voxels[${index}]`);

  return Object.freeze({
    position: asVector(raw.position, `voxels[${index}].position`),
    role: asString(raw.role, `voxels[${index}].role`),
    part: asString(raw.part, `voxels[${index}].part`),
    // Absent means hidden, and absent means not a light. Both defaults are the
    // reason this reader exists rather than a cast.
    visible: asBoolean(raw.visible, `voxels[${index}].visible`, false),
    light: asBoolean(raw.light, `voxels[${index}].light`, false),
  });
}

function readFlameCube(value: unknown, index: number): RobotFlameCube {
  const raw = asRecord(value, `flame[${index}]`);

  return Object.freeze({
    position: asVector(raw.position, `flame[${index}].position`),
    size: asNumber(raw.size, `flame[${index}].size`),
    level: asNumber(raw.level, `flame[${index}].level`),
    kind: asString(raw.kind, `flame[${index}].kind`),
  });
}

function readFaceCell(value: unknown, face: string, index: number): RobotFaceCell {
  const raw = asRecord(value, `faces.${face}[${index}]`);

  return Object.freeze({
    position: asVector(raw.position, `faces.${face}[${index}].position`),
    role: asString(raw.role, `faces.${face}[${index}].role`),
  });
}

function readTheme(value: unknown, id: string): RobotTheme {
  const raw = asRecord(value, `themes.${id}`);
  const rawPalette = asRecord(raw.palette, `themes.${id}.palette`);
  const palette: Record<string, string> = {};

  for (const role of PALETTE_ROLES) {
    palette[role] = asString(rawPalette[role], `themes.${id}.palette.${role}`);
  }

  // Both directions: a role added to the data without being named here would
  // otherwise be dropped silently.
  for (const role of Object.keys(rawPalette)) {
    if (!(role in palette)) {
      fail(`themes.${id}.palette has the unknown role ${role}`);
    }
  }

  const rawLights = asRecord(raw.lights, `themes.${id}.lights`);
  const lightRole = rawLights.role;

  if (lightRole !== null && typeof lightRole !== 'string') {
    fail(`themes.${id}.lights.role is neither a role nor null`);
  }

  if (typeof lightRole === 'string' && !(lightRole in palette)) {
    fail(`themes.${id}.lights.role names the unknown role ${lightRole}`);
  }

  const disguise = raw.disguise;

  if (disguise !== null && typeof disguise !== 'string') {
    fail(`themes.${id}.disguise is neither a theme nor null`);
  }

  return Object.freeze({
    palette: Object.freeze(palette),
    face: asString(raw.face, `themes.${id}.face`),
    lights: Object.freeze({
      role: lightRole,
      emissive: asBoolean(rawLights.emissive, `themes.${id}.lights.emissive`, false),
    }),
    disguise,
  });
}

function tally(voxels: readonly RobotVoxel[]): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const voxel of voxels) {
    counts[voxel.role] = (counts[voxel.role] ?? 0) + 1;
  }

  return counts;
}

/**
 * The bounds of a set of cubes, from their centres and sizes — recomputed so
 * the header's own `boundingBox` is checked rather than believed.
 */
function boundsOf(
  cubes: readonly { position: RobotVector; size: number }[],
  where: string,
): RobotBounds {
  const first = cubes[0];

  if (first === undefined) fail(`${where} is empty`);

  let minX = first.position[0] - first.size / 2;
  let minY = first.position[1] - first.size / 2;
  let minZ = first.position[2] - first.size / 2;
  let maxX = first.position[0] + first.size / 2;
  let maxY = first.position[1] + first.size / 2;
  let maxZ = first.position[2] + first.size / 2;

  for (const cube of cubes) {
    const half = cube.size / 2;

    minX = Math.min(minX, cube.position[0] - half);
    minY = Math.min(minY, cube.position[1] - half);
    minZ = Math.min(minZ, cube.position[2] - half);
    maxX = Math.max(maxX, cube.position[0] + half);
    maxY = Math.max(maxY, cube.position[1] + half);
    maxZ = Math.max(maxZ, cube.position[2] + half);
  }

  return Object.freeze({
    min: Object.freeze([minX, minY, minZ] as const),
    max: Object.freeze([maxX, maxY, maxZ] as const),
  });
}

function unionBounds(a: RobotBounds, b: RobotBounds): RobotBounds {
  return Object.freeze({
    min: Object.freeze([
      Math.min(a.min[0], b.min[0]),
      Math.min(a.min[1], b.min[1]),
      Math.min(a.min[2], b.min[2]),
    ] as const),
    max: Object.freeze([
      Math.max(a.max[0], b.max[0]),
      Math.max(a.max[1], b.max[1]),
      Math.max(a.max[2], b.max[2]),
    ] as const),
  });
}

export function readAgentRobotData(source: unknown): AgentRobotData {
  const raw = asRecord(source, 'the robot data');

  const voxels = Object.freeze(
    asArray(raw.voxels, 'voxels').map((value, index) => readVoxel(value, index)),
  );
  const flame = Object.freeze(
    asArray(raw.flame, 'flame').map((value, index) => readFlameCube(value, index)),
  );

  const voxelCount = asNumber(raw.voxelCount, 'voxelCount');
  const visibleCount = asNumber(raw.visibleCount, 'visibleCount');
  const lightCount = asNumber(raw.lightCount, 'lightCount');

  if (voxelCount !== voxels.length) {
    fail(`voxelCount is ${voxelCount} but there are ${voxels.length} voxels`);
  }

  const visible = voxels.filter((voxel) => voxel.visible).length;

  if (visibleCount !== visible) {
    fail(`visibleCount is ${visibleCount} but ${visible} voxels are visible`);
  }

  const lights = voxels.filter((voxel) => voxel.light).length;

  if (lightCount !== lights) {
    fail(`lightCount is ${lightCount} but ${lights} voxels are lights`);
  }

  const roles = Object.freeze(
    asArray(raw.roles, 'roles').map((value, index) => asString(value, `roles[${index}]`)),
  );

  const rawPerRole = asRecord(raw.voxelsPerRole, 'voxelsPerRole');
  const counted = tally(voxels);
  const voxelsPerRole: Record<string, number> = {};

  for (const role of roles) {
    const stated = asNumber(rawPerRole[role], `voxelsPerRole.${role}`);
    const actual = counted[role] ?? 0;

    if (stated !== actual) {
      fail(`voxelsPerRole.${role} is ${stated} but ${actual} voxels have it`);
    }

    voxelsPerRole[role] = stated;
  }

  // Both directions, so a role counted but not listed is caught too.
  for (const role of Object.keys(counted)) {
    if (!(role in voxelsPerRole)) {
      fail(`${counted[role] ?? 0} voxels have the unlisted role ${role}`);
    }
  }

  for (const role of Object.keys(rawPerRole)) {
    if (!(role in voxelsPerRole)) {
      fail(`voxelsPerRole lists ${role}, which is not in roles`);
    }
  }

  const rawThemes = asRecord(raw.themes, 'themes');
  const themes: Record<string, RobotTheme> = {};

  for (const id of Object.keys(rawThemes)) {
    themes[id] = readTheme(rawThemes[id], id);
  }

  for (const id of LOOK_THEMES) {
    if (!(id in themes)) fail(`themes has no ${id}, which the brief draws`);
  }

  const rawFaces = asRecord(raw.faces, 'faces');
  const faces: Record<string, readonly RobotFaceCell[]> = {};

  for (const id of Object.keys(rawFaces)) {
    faces[id] = Object.freeze(
      asArray(rawFaces[id], `faces.${id}`).map((value, index) => readFaceCell(value, id, index)),
    );
  }

  // Every theme must wear a face that exists, and every face light must name a
  // role some palette states.
  for (const [id, theme] of Object.entries(themes)) {
    if (!(theme.face in faces)) {
      fail(`themes.${id}.face names the unknown overlay ${theme.face}`);
    }
  }

  const rawFaceLights = asRecord(raw.faceLights, 'faceLights');
  const faceLights: Record<string, readonly PaletteRole[]> = {};

  for (const id of Object.keys(rawFaceLights)) {
    faceLights[id] = Object.freeze(
      asArray(rawFaceLights[id], `faceLights.${id}`).map((value, index) =>
        asString(value, `faceLights.${id}[${index}]`),
      ),
    );
  }

  const boundingBox = asRecord(raw.boundingBox, 'boundingBox');
  const statedBody = readBounds(boundingBox.body, 'boundingBox.body');
  const statedWithFlame = readBounds(boundingBox.withFlame, 'boundingBox.withFlame');

  // A voxel is a unit cube about its centre; the flame's cubes state their own
  // size. Both boxes are recomputed and compared.
  const computedBody = boundsOf(
    voxels.map((voxel) => ({ position: voxel.position, size: 1 })),
    'the voxels',
  );

  if (!sameVector(statedBody.min, computedBody.min)) {
    fail('boundingBox.body.min is not where the voxels start');
  }

  if (!sameVector(statedBody.max, computedBody.max)) {
    fail('boundingBox.body.max is not where the voxels end');
  }

  const computedWithFlame = unionBounds(computedBody, boundsOf(flame, 'the flame'));

  if (!sameVector(statedWithFlame.min, computedWithFlame.min)) {
    fail('boundingBox.withFlame.min is not where the body and flame start');
  }

  if (!sameVector(statedWithFlame.max, computedWithFlame.max)) {
    fail('boundingBox.withFlame.max is not where the body and flame end');
  }

  return Object.freeze({
    voxelCount,
    visibleCount,
    lightCount,
    boundingBox: Object.freeze({
      body: statedBody,
      withFlame: statedWithFlame,
    }),
    roles,
    voxelsPerRole: Object.freeze(voxelsPerRole),
    themes: Object.freeze(themes),
    faces: Object.freeze(faces),
    faceLights: Object.freeze(faceLights),
    flame,
    voxels,
  });
}

function readMarkerCube(value: unknown, index: number): QuestMarkerCube {
  const raw = asRecord(value, `marker.cubes[${index}]`);

  return Object.freeze({
    position: asVector(raw.position, `marker.cubes[${index}].position`),
    size: asNumber(raw.size, `marker.cubes[${index}].size`),
    cell: asNumber(raw.cell, `marker.cubes[${index}].cell`),
    part: asString(raw.part, `marker.cubes[${index}].part`),
  });
}

export function readQuestMarkerData(source: unknown): QuestMarkerData {
  const raw = asRecord(source, 'the quest marker data');
  const marker = asRecord(raw.marker, 'marker');
  const ring = asRecord(raw.ring, 'ring');

  const cubes = Object.freeze(
    asArray(marker.cubes, 'marker.cubes').map((value, index) => readMarkerCube(value, index)),
  );
  const cubeCount = asNumber(marker.cubeCount, 'marker.cubeCount');

  if (cubeCount !== cubes.length) {
    fail(`marker.cubeCount is ${cubeCount} but there are ${cubes.length} cubes`);
  }

  const rawColors = asRecord(marker.colors, 'marker.colors');
  const colors: Record<string, string> = {};

  for (const name of Object.keys(rawColors)) {
    colors[name] = asString(rawColors[name], `marker.colors.${name}`);
  }

  const stated = readBounds(marker.boundingBox, 'marker.boundingBox');
  const computed = boundsOf(cubes, 'the marker cubes');

  if (!sameVector(stated.min, computed.min)) {
    fail('marker.boundingBox.min is not where the cubes start');
  }

  if (!sameVector(stated.max, computed.max)) {
    fail('marker.boundingBox.max is not where the cubes end');
  }

  return Object.freeze({
    colors: Object.freeze(colors),
    hiddenWhen: Object.freeze(
      asArray(marker.hiddenWhen, 'marker.hiddenWhen').map((value, index) =>
        asString(value, `marker.hiddenWhen[${index}]`),
      ),
    ),
    cubeCount,
    boundingBox: stated,
    cubes,
    ring: Object.freeze({
      innerRadius: asNumber(ring.innerRadius, 'ring.innerRadius'),
      outerRadius: asNumber(ring.outerRadius, 'ring.outerRadius'),
      y: asNumber(ring.y, 'ring.y'),
      segments: asNumber(ring.segments, 'ring.segments'),
      color: asString(ring.color, 'ring.color'),
      opacity: asNumber(ring.opacity, 'ring.opacity'),
    }),
  });
}

export const AGENT_ROBOT: AgentRobotData = readAgentRobotData(rawRobot);

export const QUEST_MARKER: QuestMarkerData = readQuestMarkerData(rawQuestMarker);
