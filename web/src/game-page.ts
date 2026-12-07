/**
 * The game page's composition root.
 *
 * This is where the view and the game's services are wired together, and the
 * only kind of file that may be: `eslint.config.mjs` classifies every top-level
 * file in `web/src` as an entry, and an entry is the only thing allowed to
 * import both `scene` and `services`. It may not import three, and it may not
 * import the development harness — `dev-page.ts`, the harness's own page, is the
 * only file that keeps that last permission.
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
 * Verification, payment and now delivery are all wired: a player verifies an
 * agent, pays it real EUDemo, opens the report that arrives, and finishes the
 * round. **Finishing is the newest of those and the only one this file may do
 * once**: the delivery panel's Finish round is the single call to
 * `runtime.endRound`, which is what `handoff/next.md` §0a asked for and what
 * `game-page.source.test.ts` now holds.
 */

import {
  AGE_RESTRICTED_SHOP_ID,
  CAST_AGENT_IDS,
  EUDEMO_DECIMALS,
  ROUND_FINISHED,
  appearanceOf,
  arrivingView,
  buildCastPlan,
  castAgentFor,
  castOfferFor,
  findService,
  toAgentId,
  toAmount,
  type ActionResult,
  type AgentId,
  type AgentVerdict,
  type AgentView,
  type Price,
} from './game/index';
import { createOrderRefs } from './services/order-ref';
import { createAgeCheckPort } from './services/age-check';
import { answerOf, createAgeFlow } from './services/age-flow';
import { createWalletPort } from './services/wallet';
import { PAYMENT_TIMEOUT_MS, SERVER_TIMEOUT_MS, serverUrl } from './services/server-url';
import {
  createDeliveryPort,
  createPaymentPort,
  createReportTextPort,
  createRoundRuntime,
  createVerificationPort,
} from './services/index';
import { createGameScene, type AgentSceneState, type ScenePose } from './scene/index';
import { createAgentCard } from './ui/agent-card';
import { createCardFlow } from './ui/agent-card-flow';
import { placeCard } from './ui/agent-card-maths';
import { cardPaymentOf } from './ui/agent-card-payment';
import { cardViewModel } from './ui/agent-card-view';
import { createDeliveryPanel } from './ui/delivery-panel';
import { panelSnapshotFor } from './ui/delivery-panel-view';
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
  console.error('[voxel-guard/web] index.html is missing its #game element; the view has no home');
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
   * All four are reached from this page now — a verification, a payment, a
   * delivery and the report behind it — so none of them is wiring waiting for
   * a later change any more.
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

  /** The cast on screen. An agent sent away is no longer in it. */
  let cast: AgentView[] = [];
  /**
   * The whole cast, on its way out at the end of a round.
   *
   * Only the round's end uses this. A single agent sent away is dropped from
   * the cast instead, as `game/cast.ts` says it should be — this flag exists
   * because the end of a round sends everyone at once and they all have to
   * glide rather than vanish, and emptying the cast would do the latter.
   */
  const leaving = new Set<string>();
  /**
   * What each agent offers, formed with the cast and read from here after.
   *
   * Deliberately **not** on `AgentView`: that is what reaches the scene, and
   * `agents` pins its fields to the id, the slot, the claim, the stage and the
   * verdict — a price travelling that way could be read off a robot before
   * anybody verified anything.
   */
  const offers = new Map<string, Price>();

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
    // Spec 07: a selection now opens that agent's card. The ring is already on
    // screen — the scene draws that itself, because a selection has to show
    // whether or not anybody is listening here.
    onAgentSelected: (id) => {
      console.info(`[voxel-guard/web] agent selected: ${id}`);
      flow.select(toAgentId(id));
    },
    // The card follows its robot on the scene's own frame, after the camera has
    // settled for it: a position read any earlier is a frame behind the thing
    // the tail points at.
    onFrame: (dtMs) => {
      followCard(dtMs);
    },
  });

  /** Push the cast to the scene, which diffs it by id and owns the timing. */
  function showCast(): void {
    scene.setAgents(sceneStateFor(cast, leaving));
  }

  /**
   * Record an agent's verdict and redraw the floor.
   *
   * The robot's look comes from `appearanceOf` over this value, so this is the
   * one write that changes a robot after a check — and the card flow calls it
   * in the same tick as it redraws the card.
   */
  function setVerdict(id: AgentId, verdict: AgentVerdict): void {
    cast = cast.map((view) => (view.id === id ? { ...view, verdict } : view));
    showCast();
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
   * Read from the runtime rather than decided here, so the robots leave because
   * the round ended and not because this file thought it had.
   *
   * **A round can now be finished from this page**, by the delivery panel's
   * Finish round and by nothing else — `game-page.source.test.ts` holds that.
   * `handoff/next.md` §0a was the reason it could not be before: a finish calls
   * `flow.reset()`, which hides the open card on the same tick, and a player
   * would have lost "Paid · report delivered" before reading it.
   *
   * Three things answer that, and none of them weakens `flow.reset()`. The
   * control is only reachable from **inside the panel**, which opens only once
   * the report has arrived and only because the player asked — so by the time a
   * finish is possible the proof and the report are already in front of them,
   * and the card's one line is no longer the only account of the payment. The
   * panel **owns its content**, a snapshot taken when it opened, so clearing
   * the card cannot blank it. And the panel ends the round **before** it
   * closes, so a refusal leaves everything exactly as it was.
   */
  runtime.subscribe((notice) => {
    // A payment failure is the one answer the runtime announces and then keeps
    // nowhere — the round does not record a payment that did not go through,
    // which is right. So the words are forwarded to the flow, which is the
    // only party that will still have them when the card is drawn.
    if (notice.kind === 'event-accepted' && notice.event.type === 'payment-failed') {
      flow.paymentFailed(notice.event.agentId, notice.event.reason);
      return;
    }

    if (notice.kind !== 'state-changed') return;

    // An answer may have landed. The flow decides whether it may be shown yet,
    // which is where the 1200 ms floor lives.
    flow.settle();

    if (runtime.round().phase !== ROUND_FINISHED) return;
    if (cast.length === 0) return;

    flow.reset();
    sendEveryoneHome();
  });

  /**
   * Move the open card towards its robot, once per frame.
   *
   * Everything decided here is decided by `placeCard`, which is pure and has
   * the brief's six cases pinned to it. This is only the part that cannot be:
   * asking the scene where the robot is now, and asking the card how big it is.
   */
  function followCard(dtMs: number): void {
    const open = flow.openCard();

    if (open === null) {
      return;
    }

    const anchor = scene.cardAnchor(open);

    if (anchor === null) {
      // The robot has gone — sent away, or the round ended. The card hides
      // rather than pointing at where it used to be.
      card.follow(null, dtMs);
      return;
    }

    card.follow(placeCard(anchor, card.size(), scene.viewport()), dtMs);
  }

  /**
   * The card that opens beside a selected robot.
   *
   * It is handed an already-projected anchor and a view model, and decides
   * neither: `eslint.config.mjs` does not let the `ui` layer see `scene`, so
   * here is the only place the robot and its card meet. Every button reports
   * through the flow below, which is where the rules are and which is testable.
   */
  const card = createAgentCard({
    onVerify: (id) => {
      flow.verify(id);
    },
    onTryAgain: (id) => {
      // Two states offer Try again and they mean different things; the flow
      // decides which, because this file cannot be tested.
      flow.tryAgain(id);
    },
    onPay: (id) => {
      flow.pay(id);
    },
    onCheckAgain: (id) => {
      flow.checkPayment(id);
    },
    onOpenReport: (id) => {
      flow.openReport(id);
    },
    onSendAway: (id) => {
      flow.sendAway(id);
    },
    onHidden: (id, reason) => {
      console.info(`[voxel-guard/web] card hidden for ${id} by ${reason}`);
      flow.hide();
    },
  });

  /**
   * The card's part of a round: which card is open, and when a verdict shows.
   *
   * Every rule is in `agent-card-flow.ts` because this file cannot be tested —
   * it builds a real renderer, and its own test reads it as text. What is left
   * here is the wiring, and each port below is one line for that reason.
   */
  const flow = createCardFlow({
    now: () => performance.now(),
    later: (run, afterMs) => {
      const handle = window.setTimeout(run, afterMs);
      return () => {
        window.clearTimeout(handle);
      };
    },
    // The scene owns the walk's clock, so it is asked rather than guessed: no
    // card opens on a robot still stepping out of the portal.
    canSelect: (id) => scene.hasArrived(id),
    findingFor: (id) => runtime.findings()[id] ?? null,
    // The round's third step, which a card is the only thing that takes. The
    // page skipped it until a by-hand round found every Verify refused
    // `out-of-order`: `openspec/specs/round-steps` fixes the order as request,
    // choose a service, **pick an agent**, verify, pay, receive, and
    // `round-runtime` is explicit that the runtime never picks on a caller's
    // behalf. A refusal here is not acted on — see the port's own note.
    pick: (id) => {
      const refused = refusalOf(runtime.pickAgent(id));

      if (refused !== null) {
        console.info(`[voxel-guard/web] picking ${id} was ${refused}, which the check decides`);
      }
    },
    verify: (id) => {
      const refused = refusalOf(runtime.verifyAgent(id));

      if (refused !== null) {
        console.error(`[voxel-guard/web] verifying ${id} was ${refused}`);
      }

      return refused;
    },
    sendAway: (id) => {
      const refused = refusalOf(runtime.sendAgentAway(id));

      if (refused !== null) {
        console.error(`[voxel-guard/web] sending ${id} away was ${refused}`);
        return;
      }

      // Dropped from the cast rather than flagged in it, which is the model
      // `game/cast.ts` states: "an agent the player sent away is an agent no
      // longer in the list, and its robot leaves because it is gone rather
      // than because it holds a state saying so". Keeping it listed and
      // flagged is what had an agent resurrected and replaying its exit every
      // time another was sent away. The scene still glides it home, because an
      // id that disappears from the list turns back like any other.
      cast = cast.filter((view) => view.id !== id);
      offers.delete(id);
      showCast();
    },
    show: (id, phase, result, payment) => {
      const view = cast.find((candidate) => candidate.id === id);
      const offer = offers.get(id);

      if (view === undefined || offer === undefined) {
        return;
      }

      const model = cardViewModel({
        slot: view.slot,
        claimed: view.claimed,
        offer,
        decimals: EUDEMO_DECIMALS,
        phase,
        result,
        paymentError: payment?.reason ?? null,
        transaction: payment?.transaction ?? null,
      });

      if (card.shownAgent() === id) {
        card.update(id, model);
      } else {
        card.showFor(id, model);
      }
    },
    hide: () => {
      card.hide();
    },
    setVerdict,
    // Where this agent's payment has got to, decided by a pure function over
    // the three parts of the runtime's readable state that bear on it. The
    // reasoning is in `agent-card-payment.ts` and tested there; this is the
    // handing-over.
    paymentFor: (id) =>
      cardPaymentOf(
        {
          paying: runtime.inFlight().paying,
          orders: runtime.orders(),
          unresolved: runtime.unresolved(),
        },
        id,
      ),
    pay: (id) => {
      // The amount is the agent's own offer, which is its own data — decision
      // 14 of spec 07. The server checks it against its own price and refuses
      // a mismatch, so an undercutting villain never settles.
      const offer = offers.get(id);

      if (offer === undefined) {
        return 'that agent made no offer';
      }

      const result = runtime.payAgent(id, toAmount(offer.amount));

      if (result.outcome === 'accepted') {
        return null;
      }

      return result.outcome === 'refused' ? result.refusal : result.reason;
    },
    checkPayment: (order) => {
      runtime.resolvePayment(order);
    },
    retryDelivery: (order) => {
      runtime.retryDelivery(order);
    },
    /**
     * Open the delivery panel for this order.
     *
     * Everything it will show is assembled by `panelSnapshotFor`, which is pure
     * and tested on its own — this is the handing-over and nothing else. A
     * `null` means the runtime offers no delivery for that order, which is what
     * it answers for one that is unpaid, awaiting delivery or whose delivery
     * failed; no panel opens over a report that is not there.
     */
    openReport: (order) => {
      const held = runtime.orders()[order];

      if (held === undefined) {
        console.error(`[voxel-guard/web] no order ${order} to open a report for`);
        return;
      }

      const snapshot = panelSnapshotFor({
        order: held,
        delivery: runtime.deliveries()[order],
        service: findService(held.service),
        verdict: runtime.findings()[held.agentId] ?? null,
        decimals: EUDEMO_DECIMALS,
      });

      if (snapshot === null) {
        console.error(`[voxel-guard/web] ${order} has no delivery to open`);
        return;
      }

      panel.open(snapshot);
    },
    setSelected: (id) => {
      scene.select(id);
    },
  });

  /**
   * The delivery panel, and the only thing on this page that ends a round.
   *
   * `finishRound` asks the runtime **first** and the panel closes only if that
   * was accepted. Ending is all-or-none — `round-runtime`'s own requirement —
   * so a refusal means nothing changed, and a panel that closed anyway would
   * tell the player their round had ended when it had not.
   *
   * What follows an accepted ending is already here: the subscriber below sees
   * the finished phase and does what it has always done. So the card being
   * cleared is exactly what the player pressed for, rather than something that
   * happened to them — and the panel keeps its own copy of the proof and the
   * report, so `flow.reset()` cannot blank what they were reading.
   */
  const panel = createDeliveryPanel({
    ports: {
      readReport: createReportTextPort({
        serverUrl: serverUrl(),
        timeoutMs: SERVER_TIMEOUT_MS,
      }).read,
      finishRound: () => {
        const refused = refusalOf(runtime.endRound());

        if (refused === null) {
          return { finished: true };
        }

        console.error(`[voxel-guard/web] finishing the round was ${refused}`);

        return { finished: false, reason: refused };
      },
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
  /**
   * The age check, behind the shop card's 18+ lock.
   *
   * Built here because the lock is `ui` and may not reach a server, exactly as
   * the card's and the panel's ports are. **Nothing is asked of the wallet or
   * the server by building it**: the flow is idle until a control is pressed,
   * so a page that loads and is never touched connects nothing and spends
   * nothing — which is `11-age-lock.md` decision 1 and the requirement that no
   * connection is requested on load.
   */
  const ageWallet = createWalletPort();
  const ageFlow = createAgeFlow({
    checks: createAgeCheckPort({ serverUrl: serverUrl(), timeoutMs: PAYMENT_TIMEOUT_MS }),
    wallet: ageWallet,
    changed: () => {
      showAgeLock();
    },
  });

  /** Whether the player has opened the area. The lock's own expand state. */
  let ageExpanded = false;
  /** The connected account, for the header's badge. `null` until connected. */
  let ageAccount: string | null = null;

  /**
   * Hand the window the lock's snapshot.
   *
   * A projection and nothing else: every decision about what that becomes on
   * screen is `ageLockView`'s, which is tested without a browser. The page
   * names no state, no message and no step of its own — `game-page.source.test.ts`
   * holds that, because this is the file whose gaps hid both of `agent-card`'s
   * by-hand bugs.
   */
  function showAgeLock(): void {
    const gate = ageFlow.gate();
    serviceWindow.showAgeLock(
      {
        expanded: ageExpanded,
        connected: ageAccount !== null,
        gateUnlocked: gate === null ? null : gate === 'unlocked',
        answer: answerOf(ageFlow.step()),
      },
      ageAccount,
    );
  }

  /**
   * Remember the account the wallet is connected to, if it is.
   *
   * Asked after anything that could have connected one. It shows no prompt, so
   * asking costs nothing and cannot surprise a player.
   */
  async function rememberAccount(): Promise<void> {
    ageAccount = await ageWallet.account();
    showAgeLock();
  }

  /**
   * A rejection from the flow, which is not supposed to produce one.
   *
   * Every way an age check can fail is one of its own answers — that is what
   * `AgeStopCause` is for — so reaching this means a bug rather than a refusal,
   * and it is reported as one instead of being drawn as an age result.
   */
  function reportAgeFailure(error: unknown): void {
    console.error('[voxel-guard/web] the age check threw, which it should not', error);
  }

  const serviceWindow = createServiceWindow({
    ageLock: {
      serviceId: AGE_RESTRICTED_SHOP_ID,
      ports: {
        prove: () => {
          if (!ageExpanded) {
            // The first press expands and nothing else. `open` starts the proof
            // library downloading, calls no route, mints no session and spends
            // nothing — so a player who reads the explanation and changes their
            // mind has cost the facilitator nothing at all.
            ageExpanded = true;
            showAgeLock();
            void ageFlow.open();

            return;
          }

          void ageFlow.begin().then(rememberAccount, reportAgeFailure);
        },
        connect: () => {
          void ageFlow.connectWallet().then(rememberAccount, reportAgeFailure);
        },
        tryAgain: () => {
          void ageFlow.begin().then(rememberAccount, reportAgeFailure);
        },
        notNow: () => {
          ageExpanded = false;
          showAgeLock();
        },
      },
    },
    onOpened: () => {
      scene.setGateState('service-window-open');
      console.info(`[voxel-guard/web] ${MESSAGES.opened}`);
      // The window has just built the lock's nodes, so this is what puts the
      // check's current state on them — including a check that finished while
      // the window was shut.
      showAgeLock();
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
      offers.clear();
      flow.reset();
      // The floor is cleared before the new cast is formed, so the scene stops
      // being told about last round's departures and forgets them — which is
      // what lets the same three ids walk out again.
      showCast();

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
        // The offer is formed here, where the kind is known for the last time,
        // and read off the agent afterwards — exactly as its claimed token is.
        // Nothing downstream ever asks what kind an agent is to price it.
        offers.set(agent.id, castOfferFor(entry.kind, service));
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
