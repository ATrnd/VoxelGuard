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
  type DeliveryPort,
  type GameEvent,
  type InFlight,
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
  let paying = false;
  /**
   * What each agent's most recent verification found. Runtime state, like the
   * in-flight sets: for showing, never for deciding, and written only when the
   * rules accepted the result that produced it.
   */
  let findings: VerificationFindings = {};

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
    if (paying) {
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
      paying = true;
    });
    void (async () => {
      let paid = false;
      try {
        const result = await parts.payment.pay(order, agent, amount);
        if (result.outcome === 'paid') {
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
        } else {
          dispatch({ type: 'payment-failed', round: askedInRound, agentId, reason: result.reason });
        }
      } catch {
        dispatch({
          type: 'payment-failed',
          round: askedInRound,
          agentId,
          reason: 'the payment service failed',
        });
      }
      waiting(() => {
        paying = false;
      });

      // A successful payment starts its delivery by itself, in the background.
      if (paid) {
        askForDelivery(order, askedInRound);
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
          dispatch({
            type: 'delivery-received',
            round: inRound,
            orderRef: order,
            deliveryRef: result.delivery.deliveryRef,
          });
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
    subscribe,
  };
}
