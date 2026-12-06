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

import type { AnchorStanding, LogEntry, LogVerdict } from '@voxel-guard/shared-types';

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
  canCancel,
  createAgePanel,
  describeStep as describeAgeStep,
  type AgePanel,
} from './age-panel';

import {
  CAST_ROLES,
  castAgentId,
  createRoundSession,
  defaultCast,
  payAmountFor,
  type Cast,
  type CastMember,
  type CastRole,
  type AnchorWriting,
  type LogReading,
  type RoundSession,
  type SessionParts,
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

/**
 * What an entry is about, in one line.
 *
 * Reads the payload as the server wrote it. No rule here reads a record, so
 * this only has to be legible.
 */
function describeEntryPayload(payload: LogEntry['payload']): string {
  if (payload.kind === 'verification') {
    const token = payload.claimedToken ?? 'no token';
    if (payload.outcome === 'unavailable') {
      return `verification ${token} — could not be checked: ${payload.reason}`;
    }
    const failing = payload.checks.filter((check) => !check.passed).map((check) => check.name);
    const checks =
      failing.length === 0
        ? `passed every one of ${String(payload.checks.length)} checks`
        : `failed: ${failing.join(', ')}`;
    return `verification ${token} — ${payload.outcome}, ${checks}`;
  }
  if (payload.kind === 'payment') {
    const transaction =
      payload.outcome === 'paid' || payload.outcome === 'pending'
        ? `, transaction ${payload.transaction}`
        : '';
    return `payment ${payload.order} — ${payload.outcome}${transaction}`;
  }
  if (payload.kind === 'delivery') {
    if (payload.what === 'served') {
      return `delivery ${payload.order} — served, ${payload.form}`;
    }
    if (payload.what === 'kept') {
      return `delivery ${payload.order} — kept`;
    }
    return `delivery ${payload.order} — ${payload.what}: ${payload.reason}`;
  }
  // Narrowed by kind rather than by elimination, which is what the delivery
  // branch above used to do. A fourth entry kind broke that, and it should
  // have: a readout that silently stopped describing one kind of entry is a
  // readout that lies about the record by omission.
  if (payload.outcome === 'passed') {
    return `age check — passed, anchor ${payload.anchorTransaction}, record ${payload.recordHash}`;
  }
  // Says "could not be checked" for an outage rather than anything about an
  // age, because the whole reason the outcome has three results is that a node
  // which could not be asked is not a player who is too young.
  return payload.outcome === 'unavailable'
    ? `age check — could not be checked: ${payload.reason}`
    : `age check — failed: ${payload.reason}`;
}

/** One line per entry: where it sits, where it came from, what it says. */
function describeEntry(entry: LogEntry): string {
  return `${String(entry.seq)}. [${entry.source}] ${describeEntryPayload(entry.payload)}`;
}

/**
 * What the verdict means, said so that nobody reads more into it than it says.
 *
 * **"Intact" is not "untampered".** A chain in a file its holder can rewrite
 * proves only that the entries agree with one another: edit one and rehash the
 * rest and this line still reads intact. Saying so here is the difference
 * between a readout that informs and one that reassures, and the anchor on
 * chain is what will close the gap.
 */
function describeVerdict(verdict: LogVerdict, anchor: AnchorStanding): string {
  if (verdict.outcome === 'intact') {
    // The caveat is dropped only when an anchor actually confirms the record.
    // With no anchor, or an unconfirmed one, or a contradicted one, the chain
    // alone still means no more than it ever did — and saying otherwise would
    // be the exact reassurance this line exists to refuse.
    const held = `the chain holds together: ${String(verdict.entries)} entries, each carrying the hash of the one before it.`;
    return anchor.outcome === 'anchored'
      ? `${held} The anchor on chain confirms it up to entry ${String(anchor.seq)}.`
      : `${held} Consistent with itself — not proof it is the record that was written.`;
  }
  return `the chain is BROKEN at entry ${String(verdict.at)}: ${verdict.problem}`;
}

/**
 * What the chain says about the record.
 *
 * Four sentences for four outcomes, and the differences between them are the
 * point: `anchored` says how far it reaches *and* what it does not cover,
 * `contradicted` is the one accusation this page can make, and `unconfirmed`
 * says plainly that nothing was learned either way.
 */
function describeStanding(anchor: AnchorStanding): string {
  switch (anchor.outcome) {
    case 'none':
      return 'nothing is anchored: the record has never been written to the chain, so it is only as good as this file.';
    case 'anchored': {
      const beyond =
        anchor.beyond === 0
          ? 'nothing has been recorded since'
          : `${String(anchor.beyond)} ${anchor.beyond === 1 ? 'entry' : 'entries'} recorded since, which the anchor does not cover`;
      return `anchored up to entry ${String(anchor.seq)} — ${beyond}. Transaction ${anchor.transaction}`;
    }
    case 'contradicted':
      return `CONTRADICTED at entry ${String(anchor.seq)}: the chain holds a different hash for that position, so this is NOT the record that was written. Transaction ${anchor.transaction}`;
    case 'unconfirmed':
      return `the anchor could not be confirmed: ${anchor.reason}. This says nothing either way about the record.`;
  }
}

/** What the readout says after the anchor control was pressed. */
function describeAnchoring(writing: AnchorWriting | null): string {
  if (writing === null) {
    return '';
  }
  switch (writing.outcome) {
    case 'anchored':
      return `anchored entry ${String(writing.anchor.seq)} as transaction ${writing.anchor.transaction}`;
    case 'nothing-to-anchor':
      return 'there was nothing to anchor: the record is empty';
    case 'failed':
      return `the record was not anchored: ${writing.reason}`;
    case 'unreachable':
      return writing.reason;
  }
}

/** What the readout says before anything has been recorded, or read. */
function describeReading(reading: LogReading | null): string {
  if (reading === null) {
    return 'the log has not been read yet';
  }
  if (reading.outcome === 'unreachable') {
    return reading.reason;
  }
  return reading.view.entries.length === 0
    ? 'nothing has been recorded yet'
    : describeVerdict(reading.view.verdict, reading.view.anchor);
}

/** The standing line, or nothing when the record could not be read at all. */
function describeReadingStanding(reading: LogReading | null): string {
  return reading === null || reading.outcome !== 'read'
    ? ''
    : describeStanding(reading.view.anchor);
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
/**
 * Mount the harness.
 *
 * `parts` is how a test asks for predictable order references. Nothing a
 * player reaches passes it, so the page they get mints references unique
 * across sessions — and a control that chose between the two would be the
 * demo-only code path `openspec/config.yaml` forbids.
 */
export function mountDevRoundPage(host: HTMLElement, parts: SessionParts = {}): void {
  // Logged rather than merely exported, so the sentinel is part of the mount
  // path: a build that contains the harness contains this string, and the grep
  // that looks for it in `dist` is proving something.
  console.info(`[voxel-guard] round harness mounted: ${DEV_ROUND_PAGE_SENTINEL}`);

  let cast: Cast = defaultCast();
  let session: RoundSession = createRoundSession(cast, parts);
  let unsubscribe: Unsubscribe = () => undefined;
  /** The last read of the record. `null` until it has been asked for once. */
  let reading: LogReading | null = null;
  /** What the last press of the anchor control answered, if there has been one. */
  let anchoring: AnchorWriting | null = null;
  /**
   * The age panel, built once the panel is opened and not before.
   *
   * `null` until then, which is what keeps opening the harness from downloading
   * several megabytes of proof library for somebody who came to watch a
   * payment.
   */
  let agePanel: AgePanel | null = null;

  const castBox = element('div');
  const actionBox = element('div');
  const agentBox = element('div');
  const orderBox = element('div');
  const unresolvedBox = element('div');
  const readout = element('pre');
  const reportBox = element('div');
  const logBox = element('div');
  const anchorBox = element('div');
  const ageBox = element('div');
  const logEntries = element('pre');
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
    reportBox,
    element('p', 'the age check'),
    ageBox,
    element('p', 'the log'),
    logBox,
    anchorBox,
    logEntries,
    element('p', 'activity'),
    activity,
  );

  // --- the age check --------------------------------------------------------

  /**
   * Show where the age check has got to, and offer the one control that fits.
   *
   * Rewritten whole on every change, as every other readout here is: a panel
   * that patched itself could show a wait that had already ended.
   */
  function renderAge(): void {
    ageBox.dataset.age = 'panel';

    if (agePanel === null) {
      // Closed. Opening it is what starts the proof library downloading, and
      // nothing else: no session begins and no fee is spent.
      ageBox.replaceChildren(
        control('open-age-check', 'open the age check', () => {
          void openAge();
        }),
        element('p', 'closed — opening this loads the proof library and begins nothing'),
      );
      return;
    }

    const step = agePanel.step();
    const gate = agePanel.gate();
    const buttons: HTMLButtonElement[] = [];

    if (step.step === 'ready' || step.step === 'done' || step.step === 'stopped') {
      // A check that ended can be begun again. It will be a new session with a
      // new anchor and a new fee, which the README says out loud.
      buttons.push(
        control('begin-age-check', 'prove my age', () => {
          void beginAge();
        }),
      );
    }
    if (canCancel(step)) {
      buttons.push(
        control('cancel-age-check', 'cancel', () => {
          agePanel?.cancel();
        }),
      );
    }

    ageBox.replaceChildren(
      ...buttons,
      // The step always says something. There is no state in which this is
      // blank, which is the whole point of naming each wait.
      element('p', `step: ${describeAgeStep(step)}`),
      element('p', `age-restricted features: ${gate === null ? 'not asked yet' : gate}`),
    );
  }

  /** Open the panel, which starts the library loading and nothing else. */
  async function openAge(): Promise<void> {
    agePanel = createAgePanel({
      checks: session.ageChecks,
      wallet: session.wallet,
      changed: renderAge,
    });
    renderAge();
    await agePanel.open();
  }

  async function beginAge(): Promise<void> {
    await agePanel?.begin();
  }

  // --- the log -------------------------------------------------------------

  /**
   * Show the record as the server holds it.
   *
   * Nothing is kept between reads: a readout showing a remembered copy could
   * not show the record being tampered with, which is the one thing it exists
   * to be able to do.
   */
  function renderLog(): void {
    logBox.dataset.log = 'verdict';
    anchorBox.dataset.log = 'anchor';
    logEntries.dataset.log = 'entries';
    logBox.replaceChildren(
      control('refresh-log', 'refresh the log', () => {
        void refreshLog();
      }),
      element('p', describeReading(reading)),
    );

    // The standing sits beside the verdict, never instead of it: an intact
    // chain and a contradicted anchor are both true at once, and that pairing
    // is exactly what a rewritten record looks like.
    anchorBox.replaceChildren(
      control('anchor', 'anchor the record now', () => {
        void anchorNow();
      }),
      element('p', describeReadingStanding(reading)),
      element('p', describeAnchoring(anchoring)),
    );

    const entries = reading !== null && reading.outcome === 'read' ? reading.view.entries : [];
    logEntries.textContent = entries.map(describeEntry).join('\n');
  }

  async function refreshLog(): Promise<void> {
    reading = await session.log();
    renderLog();
  }

  /**
   * Ask the server to anchor, then read the record again.
   *
   * Nothing is sent and nothing is decided here: the page shows what the server
   * answered, and the standing it shows afterwards comes from reading the
   * record again rather than from assuming the press worked.
   */
  async function anchorNow(): Promise<void> {
    anchoring = await session.anchor();
    reading = await session.log();
    renderLog();
  }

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
    renderAge();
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
      `  paying: ${inFlight.paying ?? 'nobody'}`,
      `  delivering: ${inFlight.delivering.length === 0 ? 'nothing' : inFlight.delivering.join(', ')}`,
      'unresolved payments:',
      ...(unresolved.length === 0
        ? ['  (none)']
        : unresolved.map(
            ([ref, payment]) =>
              `  ${ref} — ${payment.kind} — ${payment.reason} — ${payment.transactionRef ?? 'no transaction'}, round ${String(payment.round)}`,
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

  /**
   * One row per order, and the report's two controls on the ones that have it.
   *
   * View and download appear only for an order the **runtime** reports a
   * delivery for, which is the same rule as everything else on this page: the
   * page re-derives nothing. An order that is unpaid, awaiting delivery or
   * failed has no delivery in the map, so it gets neither control — not
   * because the page decided that, but because there is nothing to offer.
   */
  function renderOrderControls(): void {
    orderBox.replaceChildren(element('p', 'orders'));
    const deliveries = session.runtime.deliveries();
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

      const delivery = deliveries[ref];
      if (delivery !== undefined) {
        row.append(
          control(
            'view',
            'view report',
            () => {
              void showReport(ref, delivery.viewHandle);
            },
            { order: ref },
          ),
          downloadLink(ref, delivery.downloadHandle),
        );
      }

      orderBox.append(row);
    });
  }

  /**
   * The download: the browser's own anchor at the handle.
   *
   * **Not a fetch and a blob.** What needs proving is that the handle reaches
   * a browser and works, and assembling a copy of bytes the page was handed a
   * handle to would prove only that the page can concatenate. The `download`
   * attribute is set and is expected to be inert — the handle is cross-origin
   * from this page, so the server's `content-disposition` is what actually
   * makes it save. Setting it anyway costs nothing and is right if the two
   * ever share an origin.
   */
  function downloadLink(order: OrderRef, handle: string): HTMLAnchorElement {
    const link = element('a', 'download report');
    link.href = handle;
    link.download = '';
    link.dataset.action = 'download';
    link.dataset.order = order;
    return link;
  }

  /**
   * Fetch the readable form and show it as the text it is.
   *
   * Unrendered, deliberately: this page has no markdown renderer and no
   * stylesheet, and acquiring either would be inventing interface. Plain text
   * also proves more — a truncation is visible in it and would hide inside a
   * rendered heading.
   *
   * The handle is used as the opaque thing it is. The page never builds it and
   * does not know the server's address; it was handed a handle by the runtime
   * and opens it.
   */
  async function showReport(order: OrderRef, handle: string): Promise<void> {
    reportBox.replaceChildren(element('p', `report for ${order} — loading`));
    try {
      const response = await fetch(handle);
      const text = await response.text();
      reportBox.replaceChildren(
        element('p', `report for ${order}`),
        reportText(response.ok ? text : `could not be read (${String(response.status)})`),
      );
    } catch {
      reportBox.replaceChildren(
        element('p', `report for ${order}`),
        reportText('could not be reached'),
      );
    }
  }

  function reportText(text: string): HTMLPreElement {
    const shown = element('pre', text);
    shown.dataset.report = 'markdown';
    return shown;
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
          // Turning real verification off takes real payment with it, and real
          // delivery with that: the server verifies again before paying, so
          // the two cannot disagree about who the agent is, and it can only
          // deliver an order it bought. `createRoundSession` refuses both
          // combinations, and this is what keeps them unreachable from here.
          const realPayment = on && cast.realPayment;
          cast = {
            ...cast,
            realVerification: on,
            realPayment,
            realDelivery: realPayment && cast.realDelivery,
          };
        },
      ),
      switchFor(
        'real-payment',
        'pay for real — SPENDS REAL TESTNET EUDEMO (needs the real server)',
        cast.realPayment,
        (on) => {
          // Ticking this on turns real verification on with it, for the same
          // reason. `restart` redraws the boxes, so all three show what is
          // true. Turning it off drops real delivery, which has nothing to
          // collect without a real purchase.
          cast = {
            ...cast,
            realPayment: on,
            realVerification: on || cast.realVerification,
            realDelivery: on && cast.realDelivery,
          };
        },
      ),
      switchFor(
        'real-delivery',
        'collect the real report from the server (spends nothing; needs real payment)',
        cast.realDelivery,
        (on) => {
          // Spends nothing itself — the report was bought when the order was
          // paid for. But there is only something to collect if that purchase
          // was real, so this turns real payment on with it, which turns real
          // verification on in turn.
          cast = {
            ...cast,
            realDelivery: on,
            realPayment: on || cast.realPayment,
            realVerification: on || cast.realVerification,
          };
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
    session = createRoundSession(cast, parts);
    unsubscribe = session.runtime.subscribe((notice) => {
      note(notice);
      render();
    });
    clearActivity();
    renderCast();
    renderActions();
    render();
    // Deliberately **not** read here. `restart` runs on every cast switch, so
    // reading on arrival would send a request each time somebody toggles one —
    // and the record is the server's, unaffected by any of them. Asked for by
    // hand instead, which is also what the tamper demo needs: see
    // `web/src/dev/README.md`.
    reading = null;
    renderLog();
  }

  restart();
}
