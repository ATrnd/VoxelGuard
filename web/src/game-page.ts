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
 */

import { createGameScene, type ScenePose } from './scene/index';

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
  const scene = createGameScene(root, {
    onPoseSettled: reportPose,
    // Decision 6: the click is reported and logged, and nothing opens. The
    // service window is spec 03b's, and `openspec/config.yaml` forbids
    // inventing a placeholder for it here.
    onGateClicked: () => {
      console.info('[voxel-guard/web] gate clicked');
    },
  });

  window.addEventListener('resize', () => {
    scene.resize();
  });

  reportPose(scene.pose());
}
