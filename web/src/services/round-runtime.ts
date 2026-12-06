/**
 * The runtime that drives a round.
 *
 * It turns the player's actions into game events, asks the verify, pay and
 * deliver services for answers, feeds those answers back as events, and puts
 * every event to the decisions that claim it. It decides no rule of its own:
 * everything it does to state goes through a pure decider.
 *
 * This is the project's first impure module — stateful and asynchronous. It
 * lives in `services` because `scene` and `ui` may not import that layer; they
 * depend on the `RoundRuntime` interface in `game` instead, and the entry file
 * wires the two together.
 *
 * Its end-to-end tests live in `web/src/dev/`, beside the fake services they
 * need: nothing but the entry file may import `dev`, which is what keeps a fake
 * out of production.
 *
 * See openspec/specs/round-runtime.
 */

import {
  agentsThatCanBeSentAway,
  applyEvent,
  applyOrderEvent,
  createOrderBook,
  createRoundState,
  isLegit,
  revealRole,
  ROUTE,
  type ActionResult,
  type Agent,
  type AgentId,
  type Amount,
  type Deliveries,
  type Delivery,
  type DeliveryPort,
  type GameEvent,
  type InFlight,
  type UnresolvedPayment,
  type UnresolvedPayments,
  type OrderBook,
  type OrderEvent,
  type OrderRef,
  type PaymentPort,
  type RejectionReason,
  type RoundEvent,
  type RoundRuntime,
  type RuntimeListener,
  type RuntimeNotice,
  type RuntimeRefusal,
  type ServiceId,
  type Unsubscribe,
  type VerificationFindings,
  type VerificationPort,
  type VerificationResult,
} from '../game/index';

/** Everything impure the runtime needs, supplied from outside. */
export type RoundRuntimeParts = {
  readonly verification: VerificationPort;
  readonly payment: PaymentPort;
  readonly delivery: DeliveryPort;
  /** A fresh order reference per payment. The runtime invents none itself. */
  readonly newOrderRef: () => OrderRef;
};

const accepted: ActionResult = { outcome: 'accepted' };

function refused(refusal: RuntimeRefusal): ActionResult {
  return { outcome: 'refused', refusal };
}

function rejected(reason: RejectionReason): ActionResult {
  return { outcome: 'rejected', reason };
}

export function createRoundRuntime(parts: RoundRuntimeParts): RoundRuntime {
  let round = createRoundState(1);
  let book = createOrderBook();
  /** The agents themselves. The round records only ids and statuses, but the
   *  services need an `Agent`, and paying needs a `LegitAgent`. */
  let roster: { readonly [agentId: string]: Agent } = {};
  /** The service as the player chose it. The round records it as plain text;
   *  the payment event needs the branded id, so the runtime keeps that. */
  let chosenService: ServiceId | null = null;
  let started = false;

  const verifying = new Set<AgentId>();
  const delivering = new Set<OrderRef>();
  /** The agent whose payment is running, or nothing. One at a time. */
  let paying: AgentId | null = null;
  /**
   * What each agent's most recent verification found. Runtime state, like the
   * in-flight sets: for showing, never for deciding, and written only when the
   * rules accepted the result that produced it.
   */
  let findings: VerificationFindings = {};
  /** The delivery each delivered order came with. Never cleared; see `keepDelivery`. */
  let deliveries: Deliveries = {};
  /**
   * Payments submitted and not confirmed, keyed by order. Runtime state, like
   * the findings: for showing and for resolving, never for deciding.
   *
   * **Not cleared when a round ends**, unlike the findings. The findings
   * describe agents who are leaving; an unresolved payment is money that may
   * have moved, and an order outlives its round — so it stays until it is
   * resolved, whichever round that happens in.
   */
  let unresolved: UnresolvedPayments = {};
  /** Orders whose resolution is under way. One at a time per order. */
  const resolving = new Set<OrderRef>();

  const listeners = new Set<RuntimeListener>();

  function tell(notice: RuntimeNotice): void {
    for (const listener of [...listeners]) {
      try {
        listener(notice);
      } catch {
        // A watcher that fails never breaks the round, and never stops the
        // others being told.
      }
    }
  }

  /**
   * Put an event to every decision that claims it.
   *
   * Each decides independently and each new state is committed on its own, so
   * one refusing does not stop the other accepting — which is what lets a
   * payment landing after the round ended still create its order.
   */
  function dispatch(event: GameEvent): ActionResult {
    const route = ROUTE[event.type];
    let changed = false;
    let roundReason: RejectionReason | undefined;

    if (route.round) {
      const result = applyEvent(round, event as RoundEvent);
      if (result.outcome === 'accepted') {
        round = result.state;
        changed = true;
      } else {
        roundReason = result.reason;
        tell({ kind: 'event-rejected', event, reason: result.reason });
      }
    }

    if (route.book) {
      const result = applyOrderEvent(book, event as OrderEvent);
      if (result.outcome === 'accepted') {
        book = result.book;
        changed = true;
      } else {
        tell({ kind: 'event-rejected', event, reason: result.reason });
      }
    }

    if (changed) {
      tell({ kind: 'event-accepted', event });
      tell({ kind: 'state-changed' });
    }

    if (roundReason !== undefined && !changed) {
      return rejected(roundReason);
    }
    return accepted;
  }

  /** Report a refusal and change nothing. */
  function refuse(refusal: RuntimeRefusal): ActionResult {
    tell({ kind: 'action-refused', refusal });
    return refused(refusal);
  }

  /**
   * Change what the runtime is waiting on, and say so.
   *
   * Every start and finish of a wait goes through here. Without it the
   * in-flight view is announced a notice late — the `verification-started`
   * event is sent before the agent joins `verifying`, and a payment starts with
   * no event at all — so a watcher told "something changed" would read the
   * previous answer and a spinner would appear only once it was no longer
   * needed. This is not game state and is still never recorded as an event.
   */
  function waiting(change: () => void): void {
    change();
    tell({ kind: 'state-changed' });
  }

  function agentOf(agentId: AgentId): Agent | undefined {
    return roster[agentId];
  }

  /**
   * Keep what a verification found — but only if the rules took its event.
   *
   * A result the rules refuse has not happened as far as the round is
   * concerned: a late answer for an agent sent away mid-check, or one arriving
   * after its round finished. Keeping it anyway would let the findings say an
   * agent failed a check while the round says it was never verified, and two
   * readouts disagreeing is worse than one missing.
   *
   * Written through `waiting` so the state change is announced *after* the
   * write: a watcher told something changed can then read the finding that
   * caused the telling.
   */
  function keepFinding(agentId: AgentId, result: VerificationResult, landed: ActionResult): void {
    if (landed.outcome !== 'accepted') {
      return;
    }
    waiting(() => {
      findings = { ...findings, [agentId]: result };
    });
  }

  /**
   * Keep the delivery an accepted arrival came with.
   *
   * Only when the rules accepted it, for the same reason the findings are:
   * otherwise a screen could offer a report for an order the book does not
   * agree was delivered. Written through `waiting` so a watcher told something
   * changed can then read what changed.
   *
   * Never cleared. An order outlives its round, and a delivered report can
   * still be read after the round that bought it has ended.
   */
  function keepDelivery(order: OrderRef, delivery: Delivery, landed: ActionResult): void {
    if (landed.outcome !== 'accepted') {
      return;
    }
    waiting(() => {
      deliveries = { ...deliveries, [order]: delivery };
    });
  }

  // --- the player's actions ------------------------------------------------

  function requestRound(): ActionResult {
    if (started) {
      // A new round follows the previous one, with its own starting state. The
      // order book is deliberately kept: orders outlive their round.
      round = createRoundState(round.round + 1);
      roster = {};
      chosenService = null;
      // The findings describe this round's agents, and the agents are going.
      findings = {};
      tell({ kind: 'state-changed' });
    }
    started = true;
    return dispatch({ type: 'round-requested', round: round.round });
  }

  function chooseService(service: ServiceId): ActionResult {
    const result = dispatch({ type: 'service-chosen', round: round.round, service });
    if (result.outcome === 'accepted') {
      chosenService = service;
    }
    return result;
  }

  function agentArrives(agent: Agent): ActionResult {
    const result = dispatch({ type: 'agent-arrived', round: round.round, agentId: agent.id });
    if (result.outcome === 'accepted') {
      roster = { ...roster, [agent.id]: agent };
    }
    return result;
  }

  function pickAgent(agentId: AgentId): ActionResult {
    return dispatch({ type: 'agent-picked', round: round.round, agentId });
  }

  function sendAgentAway(agentId: AgentId): ActionResult {
    return dispatch({ type: 'agent-sent-away', round: round.round, agentId });
  }

  /**
   * Dismiss everyone still present, then finish — all of it or none.
   *
   * Computed on a working copy so a refusal partway leaves the round exactly as
   * it was, rather than half-ended.
   */
  function endRound(): ActionResult {
    const events: RoundEvent[] = [
      // The game layer exposes who may be sent away, so nothing here
      // re-derives that rule from agent statuses.
      ...agentsThatCanBeSentAway(round).map((agentId): RoundEvent => ({
        type: 'agent-sent-away',
        round: round.round,
        agentId,
      })),
      { type: 'round-finished', round: round.round },
    ];

    let working = round;
    for (const event of events) {
      const result = applyEvent(working, event);
      if (result.outcome !== 'accepted') {
        tell({ kind: 'event-rejected', event, reason: result.reason });
        return rejected(result.reason);
      }
      working = result.state;
    }

    round = working;
    for (const event of events) {
      tell({ kind: 'event-accepted', event });
    }
    tell({ kind: 'state-changed' });
    return accepted;
  }

  // --- the asynchronous services ------------------------------------------

  function verifyAgent(agentId: AgentId): ActionResult {
    const agent = agentOf(agentId);
    if (agent === undefined) {
      return refuse('unknown-agent');
    }
    if (verifying.has(agentId)) {
      return refuse('verification-already-running');
    }

    const startResult = dispatch({ type: 'verification-started', round: round.round, agentId });
    if (startResult.outcome !== 'accepted') {
      return startResult;
    }

    const askedInRound = round.round;
    waiting(() => verifying.add(agentId));
    void (async () => {
      let result: VerificationResult;
      try {
        result = await parts.verification.verify(agent);
      } catch {
        // A service that throws is still an answer: the check could not be run.
        result = { outcome: 'unavailable', reason: 'the verification service failed' };
      }
      waiting(() => verifying.delete(agentId));

      if (result.outcome === 'unavailable') {
        const landed = dispatch({
          type: 'verification-unavailable',
          round: askedInRound,
          agentId,
          reason: result.reason,
        });
        keepFinding(agentId, result, landed);
        return;
      }

      // The single producer of an established role, used here for the first
      // time: the updated agent is what a later payment narrows to a legit one.
      const current = agentOf(agentId);
      if (current !== undefined) {
        roster = { ...roster, [agentId]: revealRole(current, result) };
      }
      const landed = dispatch({
        type: 'verification-finished',
        round: askedInRound,
        agentId,
        outcome: result.outcome,
      });
      keepFinding(agentId, result, landed);
    })();

    return accepted;
  }

  function payAgent(agentId: AgentId, amount: Amount): ActionResult {
    const agent = agentOf(agentId);
    if (agent === undefined) {
      return refuse('unknown-agent');
    }
    if (paying !== null) {
      // One payment call at a time, whichever agent it names — so a round can
      // never end up with two payments through a race.
      return refuse('payment-already-running');
    }
    if (chosenService === null) {
      return refuse('no-service-chosen');
    }
    if (!isLegit(agent)) {
      // The port only accepts a legit agent; refusing here is what the rules
      // would say anyway, reported before anything is asked.
      return refuse('not-verified');
    }

    const order = parts.newOrderRef();
    const askedInRound = round.round;
    const service = chosenService;
    waiting(() => {
      paying = agentId;
    });
    void (async () => {
      let paid = false;
      try {
        const result = await parts.payment.pay(order, agent, amount);

        // An exhaustive switch, not an `if`/`else`. The `else` it replaces
        // absorbed a pending payment as a failure — and compiled, because
        // pending also carries a `reason`. The `never` below is what makes a
        // fourth outcome one day a compile error instead of another silent
        // branch.
        switch (result.outcome) {
          case 'paid':
            paid = true;
            dispatch({
              type: 'payment-made',
              round: askedInRound,
              agentId,
              orderRef: order,
              service,
              amount,
              receiptRef: result.transactionRef,
            });
            break;
          case 'pending':
            // Submitted, not confirmed. **No failure is announced**, and the
            // order is kept so it can be resolved: the money may have moved.
            keepUnresolved(order, {
              kind: 'pending',
              transactionRef: result.transactionRef,
              reason: result.reason,
              agentId,
              service,
              amount,
              round: askedInRound,
            });
            break;
          case 'unsure':
            // Weaker than pending and for the same reason not a failure: the
            // answer cannot say the money stayed put, so nothing here may say
            // it did. Kept with no transaction, because this answer carries
            // none — which is what stops a screen offering to pay again.
            //
            // Unreachable through this path in practice: `/pay` never answers
            // `unknown`, so an unsure arrives from asking rather than from
            // paying. Handled anyway, because the type permits it and the
            // alternative is the branch that gets written wrong later.
            keepUnresolved(order, {
              kind: 'unsure',
              transactionRef: null,
              reason: result.reason,
              agentId,
              service,
              amount,
              round: askedInRound,
            });
            break;
          case 'failed':
            dispatch({
              type: 'payment-failed',
              round: askedInRound,
              agentId,
              reason: result.reason,
            });
            break;
          default: {
            const unhandled: never = result;
            throw new Error(`unhandled payment outcome: ${JSON.stringify(unhandled)}`);
          }
        }
      } catch {
        dispatch({
          type: 'payment-failed',
          round: askedInRound,
          agentId,
          reason: 'the payment service failed',
        });
      }

      // Released whatever the answer was, pending included: a payment awaiting
      // an answer is not one in flight, and holding the flag would stop a round
      // with one unresolved payment ever paying again.
      waiting(() => {
        paying = null;
      });

      // A successful payment starts its delivery by itself, in the background.
      if (paid) {
        askForDelivery(order, askedInRound);
      }
    })();

    return accepted;
  }

  /** Remember a payment that was submitted and not confirmed. */
  function keepUnresolved(order: OrderRef, payment: UnresolvedPayment): void {
    waiting(() => {
      unresolved = { ...unresolved, [order]: payment };
    });
  }

  /** Forget one, because it resolved. */
  function dropUnresolved(order: OrderRef): void {
    waiting(() => {
      unresolved = Object.fromEntries(Object.entries(unresolved).filter(([ref]) => ref !== order));
    });
  }

  /**
   * Ask again about a payment that was submitted and not confirmed.
   *
   * Guarded like {@link retryDelivery}: nothing to resolve, or a resolution
   * already under way, are refusals rather than silence.
   */
  function resolvePayment(order: OrderRef): ActionResult {
    const pending = unresolved[order];
    if (pending === undefined) {
      // Covers both an order nobody is waiting on and one that never existed:
      // from here they are the same thing, and saying so is more useful than
      // pretending to tell them apart.
      return refuse('nothing-to-resolve');
    }
    if (resolving.has(order)) {
      return refuse('resolution-already-running');
    }

    resolving.add(order);
    void (async () => {
      let paid = false;
      try {
        const result = await parts.payment.status(order);

        switch (result.outcome) {
          case 'paid':
            paid = true;
            dropUnresolved(order);
            // The order it was always made for, with the amount and service it
            // was asked for. The round may well decline this — it has probably
            // moved on — and the order book will accept it anyway, which is
            // what makes a late resolution still produce an order.
            dispatch({
              type: 'payment-made',
              round: pending.round,
              agentId: pending.agentId,
              orderRef: order,
              service: pending.service,
              amount: pending.amount,
              receiptRef: result.transactionRef,
            });
            break;
          case 'failed':
            dropUnresolved(order);
            dispatch({
              type: 'payment-failed',
              round: pending.round,
              agentId: pending.agentId,
              reason: result.reason,
            });
            break;
          case 'pending':
            // Still unknown. Nothing is announced and nothing is dropped: the
            // only move is to ask again, and the reason may have changed.
            keepUnresolved(order, { ...pending, kind: 'pending', reason: result.reason });
            break;
          case 'unsure':
            // The server can no longer say. Nothing is announced and nothing is
            // dropped — asking again is still the only move — but it is kept as
            // the weaker kind, so a screen stops implying a confirmation is on
            // its way. The transaction already known is kept: a hash we hold is
            // still the way back to this payment, whatever the server has lost.
            keepUnresolved(order, { ...pending, kind: 'unsure', reason: result.reason });
            break;
          default: {
            const unhandled: never = result;
            throw new Error(`unhandled payment outcome: ${JSON.stringify(unhandled)}`);
          }
        }
      } catch {
        // A thrown status is not an answer about the payment, so nothing is
        // announced and it stays unresolved — asking again is still the move.
      }
      resolving.delete(order);
      tell({ kind: 'state-changed' });

      if (paid) {
        askForDelivery(order, pending.round);
      }
    })();

    return accepted;
  }

  /** Ask for a delivery. One call per order at a time. */
  function askForDelivery(order: OrderRef, inRound: number): void {
    if (delivering.has(order)) {
      return;
    }
    waiting(() => delivering.add(order));
    void (async () => {
      try {
        const result = await parts.delivery.collect(order);
        if (result.outcome === 'delivered') {
          const landed = dispatch({
            type: 'delivery-received',
            round: inRound,
            orderRef: order,
            deliveryRef: result.delivery.deliveryRef,
          });
          keepDelivery(order, result.delivery, landed);
        } else {
          dispatch({
            type: 'delivery-failed',
            round: inRound,
            orderRef: order,
            reason: result.reason,
          });
        }
      } catch {
        dispatch({
          type: 'delivery-failed',
          round: inRound,
          orderRef: order,
          reason: 'the delivery service failed',
        });
      }
      waiting(() => delivering.delete(order));
    })();
  }

  function retryDelivery(order: OrderRef): ActionResult {
    if (book[order] === undefined) {
      return refuse('unknown-order');
    }
    if (delivering.has(order)) {
      return refuse('delivery-already-running');
    }

    const result = dispatch({
      type: 'delivery-retry-requested',
      round: round.round,
      orderRef: order,
    });
    if (result.outcome !== 'accepted') {
      return result;
    }
    askForDelivery(order, round.round);
    return accepted;
  }

  function collectDelivery(order: OrderRef): ActionResult {
    if (book[order] === undefined) {
      return refuse('unknown-order');
    }
    if (delivering.has(order)) {
      return refuse('delivery-already-running');
    }
    return dispatch({ type: 'delivery-collected', round: round.round, orderRef: order });
  }

  function subscribe(listener: RuntimeListener): Unsubscribe {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function inFlight(): InFlight {
    return {
      verifying: [...verifying],
      paying,
      delivering: [...delivering],
    };
  }

  return {
    round: () => round,
    orders: (): OrderBook => book,
    inFlight,
    findings: () => findings,
    deliveries: () => deliveries,
    unresolved: () => unresolved,
    requestRound,
    chooseService,
    agentArrives,
    pickAgent,
    verifyAgent,
    payAgent,
    sendAgentAway,
    endRound,
    collectDelivery,
    retryDelivery,
    resolvePayment,
    subscribe,
  };
}
