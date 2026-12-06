/**
 * What it means to drive a round, as a type.
 *
 * The interface lives in the game layer so `scene` and `ui` can depend on it;
 * the implementation is impure and lives in `services`, which they may not
 * import. The entry file builds the implementation and hands it over as this
 * interface. See openspec/specs/round-runtime.
 */

import type { Agent, AgentId } from './agent';
import type { Delivery } from './delivery';
import type { GameEvent, GameEventType } from './event';
import type { Amount, OrderRef, ServiceId } from './ids';
import type { OrderBook, OrderRejectionReason } from './order-book';
import type { RejectionReason, RoundState } from './round-state';
import type { VerificationResult } from './verification';

/**
 * Why the runtime refused to act, before any event existed.
 *
 * Deliberately separate from the rules' {@link RejectionReason}: a guard runs
 * before a service is asked, so there is nothing for the rules to judge yet. A
 * guard never permits what the rules forbid — it only refuses sooner.
 */
export type RuntimeRefusal =
  | 'no-round-yet'
  | 'unknown-agent'
  | 'unknown-order'
  | 'no-service-chosen'
  | 'not-verified'
  | 'verification-already-running'
  | 'payment-already-running'
  | 'delivery-already-running'
  /** Asked to resolve an order with no payment awaiting an answer. */
  | 'nothing-to-resolve'
  /** Asked to resolve an order whose resolution is already under way. */
  | 'resolution-already-running';

/** What the runtime is waiting on. Not game state, and never recorded as an event. */
export type InFlight = {
  /** Agents whose verification has been asked for and not yet answered. */
  readonly verifying: readonly AgentId[];
  /**
   * The agent whose payment has been asked for and not yet answered, or `null`
   * when none has.
   *
   * It was a boolean until 2026-12-06, which is the whole of why the agent card
   * could not drive its own paying state from the runtime: the brief hides a
   * robot's quest marker **per agent** while paying, and one flag for the round
   * cannot say which. One payment per round is already capped, so a screen
   * could have inferred the payer while that cap held — but an inference is not
   * a reported fact, and the cap is a rule that could be relaxed by a change
   * that had no reason to think about who was being shown a spinner.
   *
   * Naming the agent licenses nothing: a second payment is still refused while
   * one is running, whoever it is for.
   */
  readonly paying: AgentId | null;
  /** Orders whose delivery has been asked for and not yet answered. */
  readonly delivering: readonly OrderRef[];
};

/**
 * A payment that was submitted and not confirmed, keyed by its order.
 *
 * Runtime state, like {@link InFlight} and the findings: a screen needs it to
 * offer the resolve action, and no decision about the round or the orders reads
 * it. It is never recorded as an event — the fifteen stay fifteen.
 *
 * It exists because the alternative was reporting a payment that may have moved
 * real value as a failure, which loses the order along with it.
 */
export type UnresolvedPayments = {
  readonly [orderRef: string]: UnresolvedPayment;
};

/** One unresolved payment, and everything needed to finish it. */
export type UnresolvedPayment = {
  /**
   * Which kind of not-yet-known this is.
   *
   * `pending` was submitted and carries a transaction the chain can be asked
   * about. `unsure` is the weaker one: the answer could neither confirm the
   * payment nor rule out that it moved value, and there may be no transaction
   * to point at. Both are kept and both can be asked again; they are told apart
   * because what a screen may safely offer differs — a `pending` may be waited
   * on, and an `unsure` must never be followed by an unprompted second payment.
   */
  readonly kind: 'pending' | 'unsure';
  /**
   * The reference the payment came back with, to ask about again, or nothing
   * when the answer carried none. Only an `unsure` can be missing one.
   */
  readonly transactionRef: string | null;
  /** Why it is not yet known, in the service's words. */
  readonly reason: string;
  /** The agent that was paid, so a resolution can announce the right payment. */
  readonly agentId: AgentId;
  /** What was being paid for, kept so the announcement matches the request. */
  readonly service: ServiceId;
  readonly amount: Amount;
  /** The round it was asked in, which an order outlives. */
  readonly round: number;
};

/**
 * What each agent's most recent verification found, keyed by agent id.
 *
 * A record rather than a list, for the same reason the order book is one:
 * lookup by id is the only access a screen needs, and a missing key is exactly
 * "nobody has verified that agent".
 *
 * Runtime state, like {@link InFlight}: derived from a service's answer, useful
 * to a screen, and **not** part of what happened in the game. No rule reads it,
 * and it is never recorded as an event — whether the hash-chained log keeps the
 * checks is the log change's decision, not this one's.
 *
 * Only a result the rules accepted appears here, so a finding can never
 * describe something the round does not agree happened.
 */
export type VerificationFindings = {
  readonly [agentId: string]: VerificationResult;
};

/**
 * The delivery each delivered order arrived with, keyed by its order.
 *
 * Runtime state, like {@link VerificationFindings} and
 * {@link UnresolvedPayments}: a screen needs it to offer viewing and
 * downloading, and no decision about the round or the orders reads it.
 *
 * **It is deliberately not part of the delivery event, and this is the whole
 * reason the map exists.** The order book keeps a delivery's reference, which
 * is opaque and means something to the game. The two handles are not like
 * that: by the time they reach here the service layer has resolved them into
 * addresses a browser can open, so recording them would write *where this
 * machine's server happens to be* into the game's history — and those events
 * are what the hash-chained log will keep. A log of the round would then carry
 * a loopback URL per delivery, which is neither part of what happened nor
 * anything a later reader could use.
 *
 * **Not cleared when a round ends**, for the same reason the unresolved
 * payments are not: an order outlives the round it was paid in, and it can
 * still be viewed and downloaded afterwards.
 *
 * Only a delivery the rules accepted appears here, so this can never offer a
 * report for an order the book does not agree was delivered.
 */
export type Deliveries = {
  readonly [orderRef: string]: Delivery;
};

/** The answer to a player's action: it went ahead, or it did not. */
export type ActionResult =
  | { readonly outcome: 'accepted' }
  | { readonly outcome: 'refused'; readonly refusal: RuntimeRefusal }
  | { readonly outcome: 'rejected'; readonly reason: RejectionReason };

/** What a watcher is told. */
export type RuntimeNotice =
  | { readonly kind: 'event-accepted'; readonly event: GameEvent }
  | {
      readonly kind: 'event-rejected';
      readonly event: GameEvent;
      readonly reason: RejectionReason | OrderRejectionReason;
    }
  | { readonly kind: 'action-refused'; readonly refusal: RuntimeRefusal }
  | { readonly kind: 'state-changed' };

export type RuntimeListener = (notice: RuntimeNotice) => void;

/** Stops a listener being told anything further. */
export type Unsubscribe = () => void;

/**
 * Driving one round at a time, with orders that outlive it.
 *
 * Every action answers synchronously with whether it went ahead. The three
 * asynchronous services are asked in the background; their answers arrive as
 * events and reach watchers through {@link subscribe}.
 */
export interface RoundRuntime {
  /** The round so far. */
  readonly round: () => RoundState;
  /** Every order, from this round and earlier ones. */
  readonly orders: () => OrderBook;
  /** What the runtime is waiting on. */
  readonly inFlight: () => InFlight;
  /**
   * What each agent's most recent verification found — the checks behind a
   * verdict, or the reason a check could not be run. For showing, never for
   * deciding.
   */
  readonly findings: () => VerificationFindings;
  /**
   * The delivery each delivered order arrived with.
   *
   * For showing and for reaching the report, never for deciding: the order
   * book remains the only word on whether an order was delivered.
   */
  readonly deliveries: () => Deliveries;
  /**
   * Payments submitted and not confirmed, keyed by order.
   *
   * For showing, and for knowing what {@link RoundRuntime.resolvePayment} can
   * be called with. Never read by a decider.
   */
  readonly unresolved: () => UnresolvedPayments;

  /** Start a round. Its number follows the previous one. */
  readonly requestRound: () => ActionResult;
  readonly chooseService: (service: ServiceId) => ActionResult;
  /** Feed in an agent that has arrived. Who arrives is decided outside. */
  readonly agentArrives: (agent: Agent) => ActionResult;
  readonly pickAgent: (agentId: AgentId) => ActionResult;
  readonly verifyAgent: (agentId: AgentId) => ActionResult;
  readonly payAgent: (agentId: AgentId, amount: Amount) => ActionResult;
  readonly sendAgentAway: (agentId: AgentId) => ActionResult;
  /** Dismiss everyone still present, then finish. All of it or none. */
  readonly endRound: () => ActionResult;
  readonly collectDelivery: (order: OrderRef) => ActionResult;
  readonly retryDelivery: (order: OrderRef) => ActionResult;
  /**
   * Ask again about a payment that was submitted and not confirmed.
   *
   * A settled payment announces the payment it always was, with the order it
   * was made for, and the delivery that follows begins. A rejected one
   * announces a failure. One still unknown stays unresolved, and may be asked
   * again.
   */
  readonly resolvePayment: (order: OrderRef) => ActionResult;

  readonly subscribe: (listener: RuntimeListener) => Unsubscribe;
}

/** Which decisions an event is put to. */
export type EventRoute = {
  readonly round: boolean;
  readonly book: boolean;
};

/**
 * Where each event kind goes.
 *
 * A mapped type over every kind, so a new event cannot be added without
 * deciding its route. The payment kinds go to both: a payment is the round's one
 * payment *and* the thing that creates an order. The delivery kinds go only to
 * the book, which is what keeps a delivery off the round's critical path.
 */
export const ROUTE: { readonly [K in GameEventType]: EventRoute } = {
  'round-requested': { round: true, book: false },
  'service-chosen': { round: true, book: false },
  'agent-arrived': { round: true, book: false },
  'agent-picked': { round: true, book: false },
  'verification-started': { round: true, book: false },
  'verification-finished': { round: true, book: false },
  'verification-unavailable': { round: true, book: false },
  'payment-made': { round: true, book: true },
  'payment-failed': { round: true, book: true },
  'delivery-received': { round: false, book: true },
  'delivery-failed': { round: false, book: true },
  'delivery-retry-requested': { round: false, book: true },
  'delivery-collected': { round: false, book: true },
  'agent-sent-away': { round: true, book: false },
  'round-finished': { round: true, book: false },
};
