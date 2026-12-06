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
 * The service window was the first thing to make that wiring real. The scene
 * says the gate was clicked and knows nothing more; this file opens the window
 * and tells the scene the gate has gone busy. The window, in the `ui` layer,
 * may not import `scene` at all — so here is the only place the two meet.
 *
 * Choosing a service is now the second: it forms a cast and pushes it into the
 * scene as plain values, and the scene cannot reach back for it. What the
 * player sees of an agent — its look and its marker — is decided in `game` by
 * `appearanceOf` and arrives here already decided, because what a verdict
 * means is the game's business and drawing it is the scene's.
 *
 * Verification and payment are **not** wired: that is the next change. So
 * every agent here stands in its slot unverified, which is exactly what
 * decision 1 says an arriving agent looks like, and the verdict looks are
 * proven by test rather than reachable by hand yet.
 */

import {
  CAST_AGENT_IDS,
  ROUND_FINISHED,
  appearanceOf,
  arrivingView,
  buildCastPlan,
  castAgentFor,
  findService,
  toAgentId,
  type ActionResult,
  type AgentView,
} from './game/index';
import { createOrderRefs } from './services/order-ref';
import { PAYMENT_TIMEOUT_MS, SERVER_TIMEOUT_MS, serverUrl } from './services/server-url';
import {
  createDeliveryPort,
  createPaymentPort,
  createRoundRuntime,
  createVerificationPort,
} from './services/index';
import { createGameScene, type AgentSceneState, type ScenePose } from './scene/index';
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

/**
 * Why the runtime would not do something, or `null` if it did it.
 *
 * `ActionResult` says `accepted`, `refused` with a guard's reason, or
 * `rejected` with the rules' reason. The page treats the two noes the same —
 * it reports them and stops — but it must not flatten them into a boolean,
 * because which of the two came back is the whole diagnostic.
 */
function refusalOf(result: ActionResult): string | null {
  if (result.outcome === 'accepted') return null;
  if (result.outcome === 'refused') return `refused: ${result.refusal}`;

  return `rejected: ${result.reason}`;
}

/**
 * The round's cast, as the scene draws it.
 *
 * One list, rebuilt whenever anything about an agent changes, because the
 * scene takes the whole cast and diffs it by id. The look and the marker come
 * from `appearanceOf`, so the table that decides them exists once, in `game`.
 */
function sceneStateFor(
  views: readonly AgentView[],
  leaving: ReadonlySet<string>,
): AgentSceneState[] {
  return views.map((view) => {
    const appearance = appearanceOf(view);

    return {
      id: view.id,
      slot: view.slot,
      look: appearance.look,
      marker: appearance.marker,
      markerHidden: appearance.markerHidden,
      leaving: leaving.has(view.id),
    };
  });
}

const root = document.querySelector<HTMLElement>('#game');

if (root === null) {
  console.error('[voxel-guard/web] game.html is missing its #game element; the view has no home');
} else {
  /**
   * The round.
   *
   * The runtime decides neither who arrives nor how many — its own first
   * requirement says so — so the cast is formed here and fed in. Its four
   * ports are the real ones: a port is a closure over a URL and a timeout and
   * touches nothing at construction, so there is no stand-in here and no code
   * path that exists only for a demo.
   *
   * Verification and payment are not reachable from this page yet, which is
   * this change's scope and not an accident. The ports are wired because the
   * runtime requires them and because the next change should find them
   * already in place, not because anything calls them today.
   */
  const runtime = createRoundRuntime({
    verification: createVerificationPort({
      serverUrl: serverUrl(),
      timeoutMs: SERVER_TIMEOUT_MS,
    }),
    payment: createPaymentPort({ serverUrl: serverUrl(), timeoutMs: PAYMENT_TIMEOUT_MS }),
    delivery: createDeliveryPort({ serverUrl: serverUrl(), timeoutMs: SERVER_TIMEOUT_MS }),
    newOrderRef: createOrderRefs(),
  });

  /** The cast on screen, and which of them are on their way out. */
  let cast: AgentView[] = [];
  const leaving = new Set<string>();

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
    // Decision 10's other plain event, and the agent card is spec 07: the id
    // is logged and nothing else consumes it yet. The ring is already on
    // screen — the scene draws that itself, because a selection has to show
    // whether or not anybody is listening here.
    onAgentSelected: (id) => {
      console.info(`[voxel-guard/web] agent selected: ${id}`);
    },
  });

  /** Push the cast to the scene, which diffs it by id and owns the timing. */
  function showCast(): void {
    scene.setAgents(sceneStateFor(cast, leaving));
  }

  /**
   * Send the whole cast home, which is what the round ending looks like.
   *
   * The agents stay in the list while they glide back: the scene drops a robot
   * once it reaches the portal, and dropping it here instead would take it off
   * screen on the spot rather than over the brief's 0.8 seconds.
   */
  function sendEveryoneHome(): void {
    for (const view of cast) leaving.add(view.id);
    showCast();
    scene.setGateState('free');
  }

  /**
   * The round finishing is what sends the robots home.
   *
   * Read from the runtime rather than decided here, so the robots leave
   * because the round ended and not because this file thought it had. Nothing
   * on this page can finish a round yet — the steps past choosing a service
   * are verification and payment, which the next change wires — so this is
   * reached by test and not yet by hand.
   */
  runtime.subscribe((notice) => {
    if (notice.kind !== 'state-changed') return;
    if (runtime.round().phase !== ROUND_FINISHED) return;
    if (cast.length === 0) return;

    sendEveryoneHome();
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
      if (reason !== 'chosen') {
        // Only a window closed without choosing hands the gate back. A choice
        // starts a round, and `onServiceChosen` turns the gate amber for it —
        // so setting it free here would undo that, whichever order the two
        // callbacks happen to fire in.
        scene.setGateState('free');
        console.info(`[voxel-guard/web] ${MESSAGES.closedWithoutChoosing}`);
      }
    },
    onServiceChosen: (id, name) => {
      console.info(`[voxel-guard/web] service chosen: ${id} — ${MESSAGES.chose(name)}`);

      const service = findService(id);

      if (service === undefined) {
        console.error(`[voxel-guard/web] no service ${id} to form a cast for`);
        return;
      }

      // One of each kind, in a shuffled slot order, sized from the service's
      // own agent count — so the window's promise and the floor cannot
      // disagree. `buildCastPlan` throws rather than send the wrong number.
      const plan = buildCastPlan(service, Math.random);

      // The round, through the runtime: request it, choose the service, then
      // feed the arrivals in. The runtime refuses anything out of order, so a
      // refusal here is a real disagreement and is reported rather than
      // swallowed.
      const started = refusalOf(runtime.requestRound());

      if (started !== null) {
        console.error(`[voxel-guard/web] the round was ${started}`);
        return;
      }

      const chosen = refusalOf(runtime.chooseService(id));

      if (chosen !== null) {
        console.error(`[voxel-guard/web] the service was ${chosen}`);
        return;
      }

      leaving.clear();
      cast = [];

      // The plan is consumed here and dropped: after this nothing knows which
      // slot holds which kind, which is what stops a slot hinting at a role.
      for (const entry of plan) {
        const agent = castAgentFor(entry.kind, toAgentId(CAST_AGENT_IDS[entry.kind]));
        const arrived = refusalOf(runtime.agentArrives(agent));

        if (arrived !== null) {
          console.error(`[voxel-guard/web] ${agent.id} was ${arrived}`);
          continue;
        }

        cast.push(arrivingView(agent, entry.slot));
      }

      // Amber means a round is running, by `game-scene`'s own wording — and
      // this is the first time the page has had a round to turn it amber for.
      scene.setGateState('round-running');
      showCast();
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
