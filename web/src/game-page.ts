/**
 * The game page's composition root.
 *
 * This is where the view and the game's services are wired together, and the
 * only kind of file that may be: `eslint.config.mjs` classifies every top-level
 * file in `web/src` as an entry, and an entry is the only thing allowed to
 * import both `scene` and `services`. It may not import three, and it may not
 * import the development harness — `main.ts` is the only file that keeps that
 * last permission.
 *
 * No service is wired yet, because there is nothing to show: the scene holds no
 * game state and draws no agent. When one arrives it arrives here, pushed into
 * the scene as plain values. The scene cannot reach back for it.
 *
 * The service window is the first thing to make that wiring real. The scene says
 * the gate was clicked and knows nothing more; this file opens the window and
 * tells the scene the gate has gone busy. The window, in the `ui` layer, may not
 * import `scene` at all — so here is the only place the two meet.
 */

import { createGameScene, type ScenePose } from './scene/index';
import { createServiceWindow } from './ui/service-window';
import { MESSAGES } from './ui/service-window-maths';

/**
 * The camera's pose, written where the by-hand check can read it.
 *
 * The brief's framing cannot be compared against a screenshot until the gate
 * exists, so until then the pose is checked numerically — and a limit is read
 * off the screen by pushing the camera into it and letting go. One line per
 * settled pose, never per frame.
 */
function reportPose(pose: ScenePose): void {
  const { camera, target } = pose;
  const place = (value: number): string => value.toFixed(1);

  console.info(
    `[voxel-guard/web] camera (${place(camera.x)}, ${place(camera.y)}, ${place(camera.z)})` +
      ` target (${place(target.x)}, ${place(target.y)}, ${place(target.z)})` +
      ` distance ${place(pose.distance)} polar ${place(pose.polarDegrees)}°` +
      ` azimuth ${place(pose.azimuthDegrees)}°`,
  );
}

const root = document.querySelector<HTMLElement>('#game');

if (root === null) {
  console.error('[voxel-guard/web] game.html is missing its #game element; the view has no home');
} else {
  // The scene and the window each need the other: the scene's click opens the
  // window, and the window's open and close set the gate's state. The scene is
  // built first, so its click handler closes over a window declared just below
  // — which is safe because nothing can click a gate that is not on screen yet.
  const scene = createGameScene(root, {
    onPoseSettled: reportPose,
    onGateClicked: () => {
      console.info('[voxel-guard/web] gate clicked');
      // The scene only reports the click. Whether anything opens is this file's
      // question, and `open()` answers `false` if a window is already up.
      serviceWindow.open();
    },
  });

  /**
   * The modal the gate opens.
   *
   * Spec 03b decision 14: while it is open the gate counts as **not free** for
   * hover, so its light and its pointer cursor stay off. That is one call,
   * because `setGateState` re-decides the hover from where the pointer already
   * is — which is the only way to turn the light off under a pointer that never
   * moves, the backdrop having swallowed every event after it.
   *
   * The portal stays green throughout: by decision 10 amber means a round is
   * running, and a window standing open is a question, not a round.
   *
   * Decision 10 again for the two events: until the round flow and the caption
   * bar exist, the page logs them and nothing else happens. The texts come from
   * the window's own module so the caption-bar change inherits the wording
   * rather than inventing it twice.
   */
  const serviceWindow = createServiceWindow({
    onOpened: () => {
      scene.setGateState('service-window-open');
      console.info(`[voxel-guard/web] ${MESSAGES.opened}`);
    },
    onClosed: (reason) => {
      scene.setGateState('free');

      if (reason !== 'chosen') {
        console.info(`[voxel-guard/web] ${MESSAGES.closedWithoutChoosing}`);
      }
    },
    onServiceChosen: (id, name) => {
      console.info(`[voxel-guard/web] service chosen: ${id} — ${MESSAGES.chose(name)}`);
    },
    onNotAvailable: (name) => {
      console.warn(`[voxel-guard/web] not available: ${MESSAGES.notAvailable(name)}`);
    },
  });

  window.addEventListener('resize', () => {
    scene.resize();
  });

  reportPose(scene.pose());
}
