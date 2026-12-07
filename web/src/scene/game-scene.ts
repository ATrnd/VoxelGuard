/**
 * The stage: one full-window renderer, the background, the camera, the orbit
 * controls and the light rig.
 *
 * Every setting is from `docs/visual-spec/01-scene-camera-lighting.md`, and
 * every one is set here rather than inherited. The brief's values were measured
 * through a library that supplies its own defaults; this codebase has none, so
 * a setting left out would be three's default and not the brief's.
 *
 * In the scene: the lights, the grid floor, the torii gate and its portal wall.
 * The robots and the service window each arrive with their own brief — until
 * they do a player sees the gate standing on the floor, which is what the
 * briefs say to expect.
 *
 * The handle this returns carries plain numbers only. `web/src/game-page.ts`
 * composes the page and may import a service, but `eslint.config.mjs` forbids
 * it three — so no camera, vector or object from three crosses this boundary,
 * and a later change can hand a round's step in and read a pose back without
 * the composition root ever meeting three.
 */

import {
  ACESFilmicToneMapping,
  Color,
  ColorManagement,
  MOUSE,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  TOUCH,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import {
  BASE_FAR_PLANE,
  DAMPING_FACTOR,
  FIELD_OF_VIEW,
  HOVER_LIGHT_INTENSITY,
  MAX_DISTANCE,
  MAX_POLAR_ANGLE,
  MIN_DISTANCE,
  MIN_POLAR_ANGLE,
  NEAR_PLANE,
  START_CAMERA_POSITION,
  START_TARGET,
  allowedMaxPolarAngle,
  clampPanTarget,
  clampTargetHeight,
  farPlaneFor,
  pixelRatioFor,
  radiansToDegrees,
} from './camera-limits';
import { createAgentRobots, type AgentSceneState } from './agent-robots';
import { hoverLightTarget, type GateState } from './gate-maths';
import { createGatePointer } from './gate-pointer';
import { createGatePortal } from './gate-portal';
import { createGridFloor } from './grid-floor';
import { createLightRig, stepHoverLight } from './light-rig';
import { createToriiGate } from './torii-gate';

/** The one colour the page, the canvas and the scene all share. */
export const BACKGROUND_COLOUR = 0x14171f;

/** The longest frame the hover light's ease is allowed to see, in seconds. */
const MAX_FRAME_SECONDS = 0.1;

export interface ScenePoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where the camera is, in plain numbers — no three types. */
export interface ScenePose {
  readonly camera: ScenePoint;
  readonly target: ScenePoint;
  readonly distance: number;
  readonly polarDegrees: number;
  readonly azimuthDegrees: number;
}

export interface GameSceneOptions {
  /**
   * Called when the player stops moving the camera. The scene reports a pose
   * and forms no opinion about what to do with it; today the page writes it to
   * the console, which is how the by-hand check reads a limit off the screen.
   */
  readonly onPoseSettled?: (pose: ScenePose) => void;
  /**
   * Called once when the player clicks the free gate.
   *
   * A plain event with no payload: the scene says what happened and forms no
   * opinion about what it means. The page opens the service window on it and
   * sets the gate to `'service-window-open'`; the scene knows nothing of either.
   */
  readonly onGateClicked?: () => void;
  /**
   * Called once when the player selects an agent, with that agent's id.
   *
   * A plain string, and the scene forms no opinion about it either. The page
   * logs it for now; the agent card is spec 07.
   */
  readonly onAgentSelected?: (id: string) => void;
  /**
   * Called at the end of every frame, with that frame's length in
   * milliseconds.
   *
   * The scene owns the clock, so anything that has to move with the view has
   * to move on the scene's frame rather than on one of its own. The card uses
   * it to follow its robot; the scene forms no opinion about what else might.
   */
  readonly onFrame?: (dtMs: number) => void;
}

/**
 * A point on the canvas, in CSS pixels, with whether it is in view at all.
 *
 * Plain numbers: this is how a projected position leaves the scene, so no type
 * from the rendering library crosses the boundary. Distinct from `ScenePoint`
 * above, which is a position in the world and carries a z.
 */
export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
  readonly onScreen: boolean;
}

export interface GameScene {
  /** Where the camera is now. */
  pose(): ScenePose;
  /** Fit the view to the window, on the next frame. */
  resize(): void;
  /**
   * Tell the scene which of its three states the gate is in.
   *
   * A plain value, by decision 7: the portal's colour switches instantly and
   * the hover is re-decided, so a round starting under a resting pointer turns
   * the light and the cursor off without the pointer moving — and so does the
   * service window opening over it.
   */
  setGateState(state: GateState): void;
  /**
   * Hand the scene the round's cast, as plain values.
   *
   * The whole list each time, by id: one that is new steps out of the portal,
   * one already here keeps its clock, and one that has gone or is leaving
   * glides back. The scene owns the timing because decision 9 gives everything
   * one clock, and that clock is in here.
   */
  setAgents(agents: readonly AgentSceneState[]): void;
  /**
   * Ask the gate's hover light to come up or go down.
   *
   * The pointer drives this itself now. It stays on the handle because it is
   * the one way to see the rig's ease without a pointer, which is what the
   * by-hand check uses it for.
   */
  setHoverLight(on: boolean): void;
  /**
   * Where an agent's card should hang, in CSS pixels, or `null` when that
   * agent is not drawn.
   *
   * The scene is the only layer that can answer this — it holds the camera and
   * the canvas — and it answers in plain numbers, so the card never sees
   * either. The anchor excludes the robot's bob, so a card placed from it does
   * not float.
   */
  cardAnchor(id: string): CanvasPoint | null;
  /**
   * Light an agent's selection ring, or none.
   *
   * The scene lights it itself when the player clicks a robot, because a
   * selection has to show whether or not anybody is listening. This is for the
   * other direction: a card hidden or an agent sent away clears the ring, and
   * only the page knows that happened.
   */
  select(id: string | null): void;
  /**
   * Whether this agent has finished walking out of the portal.
   *
   * The scene owns the walk's clock, so the page asks rather than keeping a
   * second copy of the timing — the brief's "no card opens while the robots
   * are still arriving" rests on this answer.
   */
  hasArrived(id: string): boolean;
  /** The canvas's own size in CSS pixels, which a placement is measured in. */
  viewport(): { readonly width: number; readonly height: number };
  /** Stop the frame loop and give up the context. */
  dispose(): void;
}

export interface CameraFrame {
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly distance: number;
}

export interface CameraFrameLimits {
  readonly maxPolarAngle: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly far: number;
}

/**
 * The parts of one frame that touch the camera, as plain numbers.
 *
 * The frame's *order* is the thing worth testing, and it cannot be tested
 * through a renderer. So the loop talks to the controls through this, and
 * `runCameraFrame` below is the whole sequence, testable with a stand-in.
 */
export interface CameraFramePorts {
  /** The focus point and distance as they are right now. */
  readFrame(): CameraFrame;
  setMaxPolarAngle(angle: number): void;
  setFarPlane(far: number): void;
  /** The controls' own step. This is where the player's input lands. */
  update(): void;
  /** Move the focus point and the camera together, by the same amount. */
  slide(dx: number, dy: number, dz: number): void;
}

/**
 * One frame of camera work, in the order that matters.
 *
 * The angle limit is set **before** the update, because the controls clamp the
 * polar angle inside their own step and read the limit fresh each time. The
 * focus point is pulled back **after** it, because the update is what applies
 * the player's pan — clamping first would clamp last frame's pan and let this
 * frame's through, leaving the frame to render, and the pose to be reported,
 * from outside the limit.
 *
 * That is not a theoretical ordering: clamping first was the first version of
 * this loop, and a by-hand pan reached a target height of 67.5 against a limit
 * of 67.2 and a pan radius of 60.1 against a limit of 60.
 */
export function runCameraFrame(ports: CameraFramePorts): void {
  const before = ports.readFrame();
  ports.setMaxPolarAngle(allowedMaxPolarAngle(before.targetY, before.distance));

  ports.update();

  const after = ports.readFrame();
  const limits = cameraFrameLimits(after);
  ports.slide(
    limits.targetX - after.targetX,
    limits.targetY - after.targetY,
    limits.targetZ - after.targetZ,
  );
  ports.setFarPlane(limits.far);
}

/**
 * The limits for one frame, as plain numbers.
 *
 * Exported and named so it can be tested: a renderer cannot be built under
 * Vitest, so the loop that uses this is judged by hand, but what the loop
 * *decides* is checked here.
 *
 * It is recomputed every frame rather than set once because the brief says a
 * plain minimum and maximum will not do — how far the camera may swing down
 * depends on where it is looking and how far away it is, and both change as
 * the player moves.
 */
export function cameraFrameLimits(frame: CameraFrame): CameraFrameLimits {
  const panned = clampPanTarget(frame.targetX, frame.targetZ);

  return {
    maxPolarAngle: allowedMaxPolarAngle(frame.targetY, frame.distance),
    targetX: panned.x,
    targetY: clampTargetHeight(frame.targetY),
    targetZ: panned.z,
    far: farPlaneFor(frame.distance),
  };
}

export function createGameScene(container: HTMLElement, options: GameSceneOptions = {}): GameScene {
  // Colour management on. It is three's default, but the brief names it, and a
  // default is exactly what this module exists not to rely on.
  ColorManagement.enabled = true;

  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  // No shadows anywhere: nothing casts and nothing receives. A glowing part
  // added later skips tone mapping per material, which is what keeps an unlit
  // colour exact while the rig above it stays filmic.
  renderer.shadowMap.enabled = false;

  const canvas = renderer.domElement;
  // Fixed and inset 0, so the view fills the window whatever the page around
  // it does. The background matches the page's own, set in index.html, so the
  // first paint is already the right colour.
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.display = 'block';
  canvas.style.background = '#14171f';
  container.append(canvas);

  const scene = new Scene();
  scene.background = new Color(BACKGROUND_COLOUR);
  // No fog, no sky, no horizon, no environment map. Named so that adding one
  // is a deliberate edit here.
  scene.fog = null;
  scene.environment = null;

  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, NEAR_PLANE, BASE_FAR_PLANE);
  camera.up.set(0, 1, 0);
  camera.zoom = 1;
  // The final pose from the first frame, so no frame ever looks at the wrong
  // point.
  camera.position.set(START_CAMERA_POSITION.x, START_CAMERA_POSITION.y, START_CAMERA_POSITION.z);

  const controls = new OrbitControls(camera, canvas);
  // Constructed with the canvas on purpose: three 0.187's `connect()` requires
  // an element, and passing the element here connects and updates already.
  controls.target.set(START_TARGET.x, START_TARGET.y, START_TARGET.z);
  controls.enableDamping = true;
  controls.dampingFactor = DAMPING_FACTOR;
  controls.rotateSpeed = 1;
  controls.zoomSpeed = 1;
  controls.panSpeed = 1;
  controls.enableRotate = true;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
  controls.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
  controls.autoRotate = false;
  controls.zoomToCursor = false;
  // Unlimited sideways: the player can go all the way around.
  controls.minAzimuthAngle = Number.NEGATIVE_INFINITY;
  controls.maxAzimuthAngle = Number.POSITIVE_INFINITY;
  controls.minDistance = MIN_DISTANCE;
  controls.maxDistance = MAX_DISTANCE;
  controls.minPolarAngle = MIN_POLAR_ANGLE;
  controls.maxPolarAngle = MAX_POLAR_ANGLE;
  // Keys are off, which in three 0.187 means never calling
  // `listenToKeyEvents`. There is no `enableKeys` to set false any more.

  // The constructor already updated once, against the default target. Updating
  // again now settles the camera on the brief's actual target before anything
  // renders, so no frame ever looks at the wrong point.
  controls.update();

  const rig = createLightRig();
  // The lights belong to the world, not the camera — so moving the camera
  // changes what is lit, never how.
  scene.add(rig.fill, rig.key, rig.rim, rig.hover);

  // The floor. Added on its own line rather than folded in above, because it
  // is not a light and nothing in the frame loop touches it: it is built once
  // and stands still, which is the grid brief's second decision.
  const floor = createGridFloor();
  scene.add(floor.mesh);

  // The gate always shows free until the round flow exists — decision 7. The
  // page can change it; nothing in here does.
  let gateState: GateState = 'free';

  // The gate: 225 lit boxes and 8 lights, two draw calls, every position from
  // the brief's own data file.
  const gate = createToriiGate();
  scene.add(gate.lit, gate.lights);

  // The portal wall, drawn last and added on its own line: it is the one thing
  // in this scene that moves every frame.
  const portal = createGatePortal(gateState);
  scene.add(portal.mesh);

  // The robots. Added once and empty: nothing is drawn until a cast arrives,
  // and their instances stand ready rather than being allocated mid-round.
  const robots = createAgentRobots();
  scene.add(robots.body, robots.unlit, robots.flame, robots.markers, robots.ring);

  function currentPose(): ScenePose {
    return {
      camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
      distance: controls.getDistance(),
      polarDegrees: radiansToDegrees(controls.getPolarAngle()),
      azimuthDegrees: radiansToDegrees(controls.getAzimuthalAngle()),
    };
  }

  const reportPose = (): void => {
    options.onPoseSettled?.(currentPose());
  };
  controls.addEventListener('end', reportPose);

  function fitToWindow(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;

    renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio));
    renderer.setSize(width, height);
    // The vertical field of view is kept and only the aspect changes, so a
    // wider window shows more at the sides rather than stretching what is
    // already there.
    camera.aspect = height > 0 ? width / height : 1;
    camera.updateProjectionMatrix();
  }

  fitToWindow();

  let hoverOn = false;
  let pendingResize = false;
  let lastFrameMs: number | null = null;
  let frameHandle: number | null = null;

  /**
   * Decision 5's rule, in one place: the pointer resting on a **free** gate is
   * the only thing that ever asks for the hover light. Written through
   * `hoverLightTarget` rather than as a condition here, so the rule the tests
   * prove is the rule the light obeys.
   */
  function askForHoverLight(pointerOnGate: boolean): void {
    hoverOn = hoverLightTarget(pointerOnGate, gateState) === HOVER_LIGHT_INTENSITY;
  }

  // Listening on the canvas beside the controls. Checked against the installed
  // three 0.187: `OrbitControls` calls `preventDefault()` on no pointer event
  // and `stopPropagation()` nowhere, so both sets of listeners see everything
  // — a drag still orbits while a release in place still clicks.
  /**
   * The canvas's own CSS size: what the frame's `offsetX` is measured in, and
   * what a projected point is scaled into. It fills the window, so the window
   * stands in before the style lands.
   */
  function canvasSize(): { readonly width: number; readonly height: number } {
    return {
      width: canvas.clientWidth || window.innerWidth,
      height: canvas.clientHeight || window.innerHeight,
    };
  }

  const pointer = createGatePointer({
    element: canvas,
    camera,
    state: () => gateState,
    size: canvasSize,
    onHoverChange: askForHoverLight,
    onClick: () => {
      options.onGateClicked?.();
    },
    // The robots stand in front of the gate, so they are offered the pointer
    // first and the nearer of the two wins. The pointer knows them only as
    // "something selectable at this distance".
    foreground: () => ({
      pick: (ndcX: number, ndcY: number) => robots.pick(camera, ndcX, ndcY),
    }),
    onForegroundClick: (id: string) => {
      // Selecting is the scene's own doing — the ring has to appear whether or
      // not anybody is listening — and then the page is told.
      robots.select(id);
      options.onAgentSelected?.(id);
    },
  });

  const framePorts: CameraFramePorts = {
    readFrame: () => ({
      targetX: controls.target.x,
      targetY: controls.target.y,
      targetZ: controls.target.z,
      distance: controls.getDistance(),
    }),

    setMaxPolarAngle(angle: number): void {
      controls.maxPolarAngle = angle;
    },

    setFarPlane(far: number): void {
      if (camera.far !== far) {
        camera.far = far;
        camera.updateProjectionMatrix();
      }
    },

    update(): void {
      controls.update();
    },

    // The focus point and the camera move by the same amount, so hitting the
    // edge of the pan circle slides the view to a stop rather than swinging it
    // round. Moving both leaves the offset between them untouched, so the
    // controls' next step sees the orbit it left behind.
    slide(dx: number, dy: number, dz: number): void {
      if (dx === 0 && dy === 0 && dz === 0) {
        return;
      }

      controls.target.set(controls.target.x + dx, controls.target.y + dy, controls.target.z + dz);
      camera.position.set(camera.position.x + dx, camera.position.y + dy, camera.position.z + dz);
    },
  };

  function frame(nowMs: number): void {
    frameHandle = window.requestAnimationFrame(frame);

    if (pendingResize) {
      pendingResize = false;
      fitToWindow();
    }

    // A long frame — a tab waking up — is capped rather than handed on, so the
    // ease cannot jump the whole way because the page was in the background.
    const dt = lastFrameMs === null ? 0 : Math.min((nowMs - lastFrameMs) / 1000, MAX_FRAME_SECONDS);
    lastFrameMs = nowMs;

    stepHoverLight(rig, hoverOn, dt);
    // The portal's own clock: seconds since the page opened, wrapped hourly by
    // the maths module. Not `dt`, so a long frame cannot lose it time.
    portal.setElapsedSeconds(nowMs / 1000);
    // The robots run off the same reading, which is decision 9's one clock:
    // walking, bobbing, the flame, the marker and the reveal all step together
    // and a long frame cannot put them out of phase with each other.
    robots.update(nowMs / 1000);
    // Sets the angle limit, steps the controls, then pulls the focus point
    // back inside — in that order, so nothing renders from outside a limit.
    runCameraFrame(framePorts);
    renderer.render(scene, camera);

    // Last, and after the camera has settled for this frame: anything
    // following something in the scene has to read a position that is already
    // what was just drawn, or it lags a frame behind the thing it points at.
    options.onFrame?.(dt * 1000);
  }

  frameHandle = window.requestAnimationFrame(frame);

  return {
    pose: currentPose,

    resize(): void {
      // Taken on the next frame, not here: a burst of resize events would
      // otherwise rebuild the drawing buffer once per event.
      pendingResize = true;
    },

    setGateState(state: GateState): void {
      // The portal refuses a state it has no colour for, and it is asked
      // first — so an unknown state changes nothing rather than half of it.
      portal.setState(state);
      gateState = state;
      // Re-decides the hover from where the pointer already is, which is what
      // turns the light and the cursor off without the pointer moving.
      pointer.refresh();
    },

    setAgents(agents: readonly AgentSceneState[]): void {
      robots.setAgents(agents);
      // The pointer is re-decided for the same reason the gate's state does
      // it: a robot arriving under or leaving from a resting pointer has to
      // take or give up the cursor without the pointer moving.
      pointer.refresh();
    },

    cardAnchor(id: string): CanvasPoint | null {
      const anchor = robots.cardAnchorOf(id);

      if (anchor === null) {
        return null;
      }

      const size = canvasSize();
      const point = new Vector3(anchor[0], anchor[1], anchor[2]).project(camera);

      // `project` puts z outside −1…1 when the point is behind the camera or
      // past the far plane. Either way it is not on screen, and a card placed
      // from it would be mirrored across the middle of the canvas.
      const onScreen = point.z >= -1 && point.z <= 1;

      return {
        x: ((point.x + 1) / 2) * size.width,
        // Normalised device coordinates run upwards; CSS pixels run down.
        y: ((1 - point.y) / 2) * size.height,
        onScreen,
      };
    },

    select(id: string | null): void {
      robots.select(id);
    },

    hasArrived(id: string): boolean {
      return robots.hasArrived(id);
    },

    viewport: canvasSize,

    setHoverLight(on: boolean): void {
      hoverOn = on;
    },

    dispose(): void {
      if (frameHandle !== null) {
        window.cancelAnimationFrame(frameHandle);
        frameHandle = null;
      }

      controls.removeEventListener('end', reportPose);
      pointer.dispose();
      controls.dispose();
      floor.dispose();
      gate.dispose();
      portal.dispose();
      robots.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
