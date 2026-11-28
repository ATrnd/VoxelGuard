/**
 * A developer page for playing a whole round by hand.
 *
 * Plain buttons and plain text, deliberately: this is a harness, not the game.
 * It is **not** the roadmap, the Agent Card, the service window or the order
 * tracker, and nothing here should be read as a hint about how those will look
 * — they get specified one change at a time. There is no stylesheet on purpose.
 *
 * Everything it knows about the game arrives through the `RoundRuntime`
 * interface, exactly as the real interface will: the session builds the runtime,
 * and a lint rule on this file forbids it the stand-ins and the services layer
 * so that cannot quietly stop being true.
 *
 * See openspec/specs/dev-round-page.
 */

import {
  allOrders,
  ROUND_FINISHED,
  ROUND_STEPS,
  roundStepPosition,
  toOrderRef,
  toServiceId,
  type AgentId,
  type OrderRef,
  type RoundState,
  type RuntimeNotice,
  type Unsubscribe,
  type VerificationResult,
} from '../game/index';

import {
  CAST_ROLES,
  castAgentId,
  createRoundSession,
  defaultCast,
  payAmountFor,
  type Cast,
  type CastMember,
  type CastRole,
  type RoundSession,
} from './round-session';

/** Unique marker proving the harness never reaches a production build. */
export const DEV_ROUND_PAGE_SENTINEL = 'VG_DEV_ROUND_PAGE_ONLY_3c7d04';

/** The one service the MVP sells. The harness invents no catalogue. */
const SERVICE = toServiceId('market-data');

// What the pay control offers now depends on the cast: the stand-in takes any
// text, the server takes atomic units. `payAmountFor` owns that choice.

/** The marker in the address that asks for the harness. */
const MARKER = 'dev-round';

/**
 * Whether the address asks for the harness.
 *
 * Pure and exported so it can be tested without a browser, and so the entry
 * point has no decision of its own to get wrong.
 */
export function shouldMountRoundPage(search: string): boolean {
  return new URLSearchParams(search).has(MARKER);
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/**
 * A control, addressed by what it does rather than by what it says.
 *
 * Tests press `[data-action="pay"]`, so relabelling a button never breaks them.
 * Nothing is ever disabled: pressing Pay on an unverified agent and seeing the
 * refusal is one of the things this page exists to show.
 */
function control(
  action: string,
  label: string,
  press: () => void,
  subject?: { readonly agent?: AgentId; readonly order?: OrderRef },
): HTMLButtonElement {
  const button = element('button', label);
  button.dataset.action = action;
  if (subject?.agent !== undefined) {
    button.dataset.agent = subject.agent;
  }
  if (subject?.order !== undefined) {
    button.dataset.order = subject.order;
  }
  button.addEventListener('click', () => {
    press();
  });
  return button;
}

/** Where the round stands, by number and by name. */
function describeStep(round: RoundState): string {
  if (round.phase === ROUND_FINISHED) {
    return `round ${round.round} — finished`;
  }
  return `round ${round.round} — step ${roundStepPosition(round.phase)} of ${ROUND_STEPS.length} — ${round.phase}`;
}

/** An order's status, with whatever the status carries with it. */
function describeOrderStatus(order: { readonly status: OrderStatusLike }): string {
  switch (order.status.kind) {
    case 'paid':
      return 'paid, awaiting delivery';
    case 'delivered':
      return `delivered (${order.status.deliveryRef})`;
    case 'collected':
      return `collected (${order.status.deliveryRef})`;
    case 'delivery-failed':
      return `delivery failed (${order.status.reason})`;
  }
}

/**
 * What a verification found, in a few words.
 *
 * A failed verdict names the checks that did not hold — the question somebody
 * actually has. A passed one says only that it passed: listing fourteen passing
 * checks would bury the readout. An outage gives its reason and no checks.
 */
function describeFinding(result: VerificationResult | undefined): string {
  if (result === undefined) {
    return '';
  }
  if (result.outcome === 'unavailable') {
    return ` — could not be checked: ${result.reason}`;
  }
  if (result.outcome === 'passed') {
    return ' — passed every check';
  }
  const failing = result.checks.filter((check) => !check.passed).map((check) => check.name);
  return failing.length === 0 ? ' — failed' : ` — failed: ${failing.join(', ')}`;
}

/** The shape `describeOrderStatus` reads. The game layer owns the real type. */
type OrderStatusLike =
  | { readonly kind: 'paid' }
  | { readonly kind: 'delivered'; readonly deliveryRef: string }
  | { readonly kind: 'collected'; readonly deliveryRef: string }
  | { readonly kind: 'delivery-failed'; readonly reason: string };

/**
 * A reason the server gives when it refused *our own* request.
 *
 * Shown differently from an ordinary outage: a rejected request is a bug in
 * what the browser sent, and reading it as "the service was unavailable" would
 * hide that for as long as it took somebody to open the console.
 */
const REJECTED_REASON = 'the verification request was rejected';

/** One line per notice, naming the reason it carries. */
function describeNotice(notice: RuntimeNotice): string | null {
  switch (notice.kind) {
    case 'event-accepted':
      if (
        notice.event.type === 'verification-unavailable' &&
        notice.event.reason === REJECTED_REASON
      ) {
        return 'BAD REQUEST: the server refused what we sent — see the console';
      }
      return `accepted: ${notice.event.type}`;
    case 'event-rejected':
      return `rejected: ${notice.event.type} — ${notice.reason}`;
    case 'action-refused':
      return `refused: ${notice.refusal}`;
    case 'state-changed':
      // Not activity: it says something changed, which the readouts already
      // show. Logging it would bury what actually happened.
      return null;
  }
}

/**
 * Build the page inside `host`.
 *
 * The readouts are rewritten whole from the runtime on every notice, and no
 * copy of the round, the orders or what is in flight is kept anywhere here —
 * so a readout cannot disagree with the game. The activity list is the single
 * thing that accumulates, and it is a record of what happened rather than a
 * claim about how things stand.
 */
export function mountDevRoundPage(host: HTMLElement): void {
  // Logged rather than merely exported, so the sentinel is part of the mount
  // path: a build that contains the harness contains this string, and the grep
  // that looks for it in `dist` is proving something.
  console.info(`[voxel-guard] round harness mounted: ${DEV_ROUND_PAGE_SENTINEL}`);

  let cast: Cast = defaultCast();
  let session: RoundSession = createRoundSession(cast);
  let unsubscribe: Unsubscribe = () => undefined;

  const castBox = element('div');
  const actionBox = element('div');
  const agentBox = element('div');
  const orderBox = element('div');
  const unresolvedBox = element('div');
  const readout = element('pre');
  const activity = element('ul');

  host.append(
    element('h1', 'Voxel Guard — developer round harness'),
    element('p', 'Plain controls and plain text. Not the game interface.'),
    castBox,
    actionBox,
    agentBox,
    orderBox,
    unresolvedBox,
    readout,
    element('p', 'activity'),
    activity,
  );

  // --- the activity list ---------------------------------------------------

  function note(notice: RuntimeNotice): void {
    const line = describeNotice(notice);
    if (line !== null) {
      activity.append(element('li', line));
    }
  }

  function clearActivity(): void {
    activity.replaceChildren();
  }

  // --- the readouts --------------------------------------------------------

  function render(): void {
    const round = session.runtime.round();
    const orders = allOrders(session.runtime.orders());
    const inFlight = session.runtime.inFlight();
    const findings = session.runtime.findings();
    const unresolved = Object.entries(session.runtime.unresolved());

    readout.textContent = [
      describeStep(round),
      `service: ${round.chosenService ?? 'none chosen'}`,
      'agents:',
      ...(round.agents.length === 0
        ? ['  (nobody has arrived)']
        : round.agents.map(
            (agent) =>
              `  ${agent.agentId} — ${agent.status}${describeFinding(findings[agent.agentId])}`,
          )),
      'orders:',
      ...(orders.length === 0
        ? ['  (no orders)']
        : orders.map(
            (order) =>
              `  ${order.orderRef} — ${describeOrderStatus(order)} — round ${order.round}, ${order.agentId}, ${order.amount}`,
          )),
      'in flight:',
      `  verifying: ${inFlight.verifying.length === 0 ? 'nothing' : inFlight.verifying.join(', ')}`,
      `  paying: ${inFlight.paying ? 'yes' : 'no'}`,
      `  delivering: ${inFlight.delivering.length === 0 ? 'nothing' : inFlight.delivering.join(', ')}`,
      'unresolved payments:',
      ...(unresolved.length === 0
        ? ['  (none)']
        : unresolved.map(
            ([ref, payment]) =>
              `  ${ref} — ${payment.reason} — ${payment.transactionRef}, round ${String(payment.round)}`,
          )),
    ].join('\n');

    renderAgentControls();
    renderOrderControls();
    renderUnresolvedControls();
  }

  // --- the controls --------------------------------------------------------

  /**
   * One row per cast member, present whether or not that agent has arrived.
   *
   * Deliberately not filtered by what the round would allow: the page re-derives
   * no rule, so the runtime is the only thing that ever says no.
   */
  function renderAgentControls(): void {
    agentBox.replaceChildren(element('p', 'agents'));
    cast.members.forEach((member) => {
      const id = member.agentId;
      const row = element('div');
      row.append(
        element('span', `${id} (${member.role}) `),
        control(
          'arrive',
          'arrives',
          () => {
            arrive(id);
          },
          { agent: id },
        ),
        control('pick', 'pick', () => void session.runtime.pickAgent(id), { agent: id }),
        control('verify', 'verify', () => void session.runtime.verifyAgent(id), { agent: id }),
        control(
          'pay',
          `pay ${payAmountFor(cast).label}`,
          () => void session.runtime.payAgent(id, payAmountFor(cast).amount),
          { agent: id },
        ),
        control('send-away', 'send away', () => void session.runtime.sendAgentAway(id), {
          agent: id,
        }),
      );
      agentBox.append(row);
    });
  }

  function renderOrderControls(): void {
    orderBox.replaceChildren(element('p', 'orders'));
    allOrders(session.runtime.orders()).forEach((order) => {
      const ref = order.orderRef;
      const row = element('div');
      row.append(
        element('span', `${ref} `),
        control('collect', 'collect', () => void session.runtime.collectDelivery(ref), {
          order: ref,
        }),
        control('retry', 'retry delivery', () => void session.runtime.retryDelivery(ref), {
          order: ref,
        }),
      );
      orderBox.append(row);
    });
  }

  /**
   * One row per unresolved payment, each offering to ask again.
   *
   * Plain text and one control, like everything else here. Nothing about how
   * this looks is a decision about the real interface.
   */
  function renderUnresolvedControls(): void {
    unresolvedBox.replaceChildren(element('p', 'unresolved payments — ask again'));
    Object.keys(session.runtime.unresolved()).forEach((ref) => {
      const order = toOrderRef(ref);
      const row = element('div');
      row.append(
        element('span', `${ref} `),
        control('resolve', 'resolve', () => void session.runtime.resolvePayment(order), {
          order,
        }),
      );
      unresolvedBox.append(row);
    });
  }

  /**
   * Send in a cast member.
   *
   * The session decides what an agent of each role claims about itself, so the
   * page looks the arrival up rather than building one — there is exactly one
   * place that knows how a cast member becomes an agent.
   */
  function arrive(agentId: AgentId): void {
    const agent = session.arrivals.find((candidate) => candidate.id === agentId);
    if (agent !== undefined) {
      session.runtime.agentArrives(agent);
    }
  }

  function renderActions(): void {
    actionBox.replaceChildren(
      element('p', 'the round'),
      control(
        'request-round',
        'request a round (again: the next round)',
        () => void session.runtime.requestRound(),
      ),
      control(
        'choose-service',
        `choose ${SERVICE}`,
        () => void session.runtime.chooseService(SERVICE),
      ),
      control('end-round', 'end the round', () => void session.runtime.endRound()),
      control('release', 'release a held answer', () => {
        session.release();
      }),
      control('reset', 'reset (new runtime, orders discarded)', () => {
        restart();
      }),
    );
  }

  // --- the cast ------------------------------------------------------------

  /**
   * Changing anything here starts a fresh session, because the stand-ins are
   * built from the cast: a round already under way cannot retroactively have
   * been played against a different one.
   */
  function renderCast(): void {
    castBox.replaceChildren(element('p', 'cast — changing any of these starts a fresh session'));

    CAST_ROLES.forEach((role) => {
      const label = element('label');
      const box = element('input');
      box.type = 'checkbox';
      box.dataset.cast = role;
      box.checked = cast.members.some((member) => member.role === role);
      box.addEventListener('change', () => {
        setMember(role, box.checked);
      });
      label.append(box, element('span', ` ${role} `));
      castBox.append(label);
    });

    castBox.append(
      switchFor('payment-fails', 'payments fail', cast.paymentFails, (on) => {
        cast = { ...cast, paymentFails: on };
      }),
      switchFor(
        'payment-pending',
        'payments come back pending, to resolve by hand (stand-in only)',
        cast.paymentPending,
        (on) => {
          cast = { ...cast, paymentPending: on };
        },
      ),
      switchFor('delivery-fails', 'deliveries fail', cast.deliveryFails, (on) => {
        cast = { ...cast, deliveryFails: on };
      }),
      switchFor('hold-answers', 'hold answers until released', cast.holdAnswers, (on) => {
        cast = { ...cast, holdAnswers: on };
      }),
      switchFor(
        'real-verification',
        'verify against the real server (deliver stays stood in)',
        cast.realVerification,
        (on) => {
          // Turning real verification off takes real payment with it: the
          // server verifies again before paying, so the two cannot disagree
          // about who the agent is. `createRoundSession` refuses the
          // combination, and this is what keeps it unreachable from here.
          cast = { ...cast, realVerification: on, realPayment: on && cast.realPayment };
        },
      ),
      switchFor(
        'real-payment',
        'pay for real — SPENDS REAL TESTNET EUDEMO (needs the real server)',
        cast.realPayment,
        (on) => {
          // Ticking this on turns real verification on with it, for the same
          // reason. `restart` redraws the boxes, so both show what is true.
          cast = { ...cast, realPayment: on, realVerification: on || cast.realVerification };
        },
      ),
    );
  }

  function switchFor(
    name: string,
    text: string,
    on: boolean,
    change: (on: boolean) => void,
  ): HTMLLabelElement {
    const label = element('label');
    const box = element('input');
    box.type = 'checkbox';
    box.dataset.cast = name;
    box.checked = on;
    box.addEventListener('change', () => {
      change(box.checked);
      restart();
    });
    label.append(box, element('span', ` ${text} `));
    return label;
  }

  /** Put a role in the cast or take it out, keeping the cast's order. */
  function setMember(role: CastRole, wanted: boolean): void {
    const members: readonly CastMember[] = wanted
      ? [...cast.members, { agentId: castAgentId(role), role }]
      : cast.members.filter((member) => member.role !== role);
    cast = { ...cast, members };
    restart();
  }

  // --- a session, and starting another ------------------------------------

  /**
   * Throw the runtime away and build another from the cast as it stands.
   *
   * The old listener is dropped first: a runtime nobody listens to is harmless,
   * but a listener still writing to these readouts would make them show two
   * games at once.
   */
  function restart(): void {
    unsubscribe();
    session = createRoundSession(cast);
    unsubscribe = session.runtime.subscribe((notice) => {
      note(notice);
      render();
    });
    clearActivity();
    renderCast();
    renderActions();
    render();
  }

  restart();
}
