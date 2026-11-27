/**
 * What it means to drive a round, as a type.
 *
 * The interface lives in the game layer so `scene` and `ui` can depend on it;
 * the implementation is impure and lives in `services`, which they may not
 * import. The entry file builds the implementation and hands it over as this
 * interface. See openspec/specs/round-runtime.
 */

import type { Agent, AgentId } from './agent';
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
  | 'delivery-already-running';

/** What the runtime is waiting on. Not game state, and never recorded as an event. */
export type InFlight = {
  /** Agents whose verification has been asked for and not yet answered. */
  readonly verifying: readonly AgentId[];
  /** Whether a payment has been asked for and not yet answered. */
  readonly paying: boolean;
  /** Orders whose delivery has been asked for and not yet answered. */
  readonly delivering: readonly OrderRef[];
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
