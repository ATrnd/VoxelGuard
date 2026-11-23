/**
 * The vocabulary of things that happen during a round.
 *
 * Every event is plain, recordable data, because each one is destined for the
 * hash-chained log. Events carry no timestamp: reading a clock is a side
 * effect, and the log's envelope records when it recorded.
 *
 * Nothing here says which event may follow which — that is the state machine,
 * a later change. See openspec/specs/game-events.
 */

import type { JsonValue } from '../shared/index';

import type { AgentId } from './agent';
import type { Amount, OrderRef, ServiceId } from './ids';

/*
 * Every event below is declared as a `type` alias, never an `interface`.
 * TypeScript grants an implicit index signature to a type alias of an object
 * type but withholds it from an interface, so an interface fails the
 * `JsonValue` constraint at the bottom of this file even when every one of its
 * fields is perfectly serializable.
 */

export type RoundRequested = {
  readonly type: 'round-requested';
  readonly round: number;
};

export type ServiceChosen = {
  readonly type: 'service-chosen';
  readonly round: number;
  readonly service: string;
};

export type AgentArrived = {
  readonly type: 'agent-arrived';
  readonly round: number;
  readonly agentId: AgentId;
};

export type AgentPicked = {
  readonly type: 'agent-picked';
  readonly round: number;
  readonly agentId: AgentId;
};

export type VerificationStarted = {
  readonly type: 'verification-started';
  readonly round: number;
  readonly agentId: AgentId;
};

/**
 * Says only whether verification passed. It deliberately does not carry the
 * agent's role: revealing a role needs the verification result type, which
 * arrives with the service interfaces change.
 */
export type VerificationFinished = {
  readonly type: 'verification-finished';
  readonly round: number;
  readonly agentId: AgentId;
  readonly outcome: 'passed' | 'failed';
};

/**
 * A verification that could not be run at all — the network or the server was
 * down. Its own kind rather than an outcome of verification-finished: a finish
 * means a verdict was reached, and an outage is not a finish. Carries no role
 * and no pass-or-fail, because no check completed.
 */
export type VerificationUnavailable = {
  readonly type: 'verification-unavailable';
  readonly round: number;
  readonly agentId: AgentId;
  /** Why the check could not run, in plain words. */
  readonly reason: string;
};

/**
 * A payment that went through. Carries everything the order it creates has to
 * remember about where it came from.
 */
export type PaymentMade = {
  readonly type: 'payment-made';
  readonly round: number;
  readonly agentId: AgentId;
  /** Identifies the order this payment creates. */
  readonly orderRef: OrderRef;
  /** The service paid for. */
  readonly service: ServiceId;
  /** Plain text, in no blockchain-specific format. */
  readonly amount: Amount;
  /** Identifies the payment itself. Opaque text to the game core. */
  readonly receiptRef: string;
};

/**
 * A payment that did not go through. Carries no order reference and no receipt,
 * because neither exists: no order was created and no money moved.
 */
export type PaymentFailed = {
  readonly type: 'payment-failed';
  readonly round: number;
  readonly agentId: AgentId;
  /** Why the payment did not go through, in plain words. */
  readonly reason: string;
};

/**
 * A delivery that arrived. Names the order it belongs to, never an agent: a
 * delivery does not depend on its agent still being present.
 */
export type DeliveryReceived = {
  readonly type: 'delivery-received';
  readonly round: number;
  readonly orderRef: OrderRef;
  /** An opaque handle on the delivery. What it contains is not stated here. */
  readonly deliveryRef: string;
};

/** A delivery that did not arrive. Its own kind, never read as an arrival. */
export type DeliveryFailed = {
  readonly type: 'delivery-failed';
  readonly round: number;
  readonly orderRef: OrderRef;
  /** Why the delivery did not arrive, in plain words. */
  readonly reason: string;
};

/**
 * The player asking for an order's delivery to be tried again. Carries no
 * amount and no receipt, because a retry costs nothing.
 */
export type DeliveryRetryRequested = {
  readonly type: 'delivery-retry-requested';
  readonly round: number;
  readonly orderRef: OrderRef;
};

export type DeliveryCollected = {
  readonly type: 'delivery-collected';
  readonly round: number;
  readonly orderRef: OrderRef;
};

/**
 * The player sent an agent away. Always a player action, available for any
 * agent at any point. There is deliberately no counterpart event for an agent
 * leaving of its own accord.
 */
export type AgentSentAway = {
  readonly type: 'agent-sent-away';
  readonly round: number;
  readonly agentId: AgentId;
};

export type RoundFinished = {
  readonly type: 'round-finished';
  readonly round: number;
};

export type GameEvent =
  | RoundRequested
  | ServiceChosen
  | AgentArrived
  | AgentPicked
  | VerificationStarted
  | VerificationFinished
  | VerificationUnavailable
  | PaymentMade
  | PaymentFailed
  | DeliveryReceived
  | DeliveryFailed
  | DeliveryRetryRequested
  | DeliveryCollected
  | AgentSentAway
  | RoundFinished;

/** The kind of an event. */
export type GameEventType = GameEvent['type'];

/** Every known event kind, for callers that need the set at runtime. */
export const GAME_EVENT_TYPES = [
  'round-requested',
  'service-chosen',
  'agent-arrived',
  'agent-picked',
  'verification-started',
  'verification-finished',
  'verification-unavailable',
  'payment-made',
  'payment-failed',
  'delivery-received',
  'delivery-failed',
  'delivery-retry-requested',
  'delivery-collected',
  'agent-sent-away',
  'round-finished',
] as const;

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/**
 * Compile-time proof that every event survives the log's JSON round trip. If
 * this line errors, an event carries something unrecordable — or was declared
 * as an `interface` rather than a `type` alias (see the note above).
 */
export type GameEventIsRecordable = AssertRecordable<GameEvent>;

/**
 * Whether `A` and `B` are exactly the same type. Written as mutual
 * assignability of single-element tuples, because a pair of type parameters
 * constraining each other is a circular constraint TypeScript rejects.
 */
type IsSame<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** Fails to compile unless `T` is `true`. */
type AssertTrue<T extends true> = T;

/** Compile-time proof that `GAME_EVENT_TYPES` lists every event kind, and no others. */
export type GameEventTypesAreExhaustive = AssertTrue<
  IsSame<(typeof GAME_EVENT_TYPES)[number], GameEventType>
>;

/**
 * The events a round decides about.
 *
 * The two payment events appear here and in {@link OrderEvent}: a payment is
 * the round's one payment *and* the thing that creates an order.
 */
export type RoundEvent =
  | RoundRequested
  | ServiceChosen
  | AgentArrived
  | AgentPicked
  | VerificationStarted
  | VerificationFinished
  | VerificationUnavailable
  | PaymentMade
  | PaymentFailed
  | AgentSentAway
  | RoundFinished;

/** The events an order book decides about. Deliveries belong to orders, not rounds. */
export type OrderEvent =
  | PaymentMade
  | PaymentFailed
  | DeliveryReceived
  | DeliveryFailed
  | DeliveryRetryRequested
  | DeliveryCollected;

/**
 * Compile-time proof that the two machines' event sets cover every kind
 * exactly — none missing, none invented.
 *
 * This is what keeps the guarantee that every event kind has a decision now
 * that there are two decision functions rather than one. Each machine has its
 * own exhaustiveness guard; this closes the gap between them.
 */
export type EventSetsCoverEveryKind = AssertTrue<
  IsSame<RoundEvent['type'] | OrderEvent['type'], GameEventType>
>;

/**
 * The kinds a round decides about, for callers that need the set at runtime —
 * notably whoever routes an event to the machines that claim it.
 */
export const ROUND_EVENT_TYPES = [
  'round-requested',
  'service-chosen',
  'agent-arrived',
  'agent-picked',
  'verification-started',
  'verification-finished',
  'verification-unavailable',
  'payment-made',
  'payment-failed',
  'agent-sent-away',
  'round-finished',
] as const;

/** The kinds an order book decides about, at runtime. */
export const ORDER_EVENT_TYPES = [
  'payment-made',
  'payment-failed',
  'delivery-received',
  'delivery-failed',
  'delivery-retry-requested',
  'delivery-collected',
] as const;

/** Compile-time proof that `ROUND_EVENT_TYPES` lists exactly the round's kinds. */
export type RoundEventTypesAreExhaustive = AssertTrue<
  IsSame<(typeof ROUND_EVENT_TYPES)[number], RoundEvent['type']>
>;

/** Compile-time proof that `ORDER_EVENT_TYPES` lists exactly the order book's kinds. */
export type OrderEventTypesAreExhaustive = AssertTrue<
  IsSame<(typeof ORDER_EVENT_TYPES)[number], OrderEvent['type']>
>;
