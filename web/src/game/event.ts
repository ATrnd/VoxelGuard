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

export type PaymentMade = {
  readonly type: 'payment-made';
  readonly round: number;
  readonly agentId: AgentId;
  /** Plain text, in no blockchain-specific format. */
  readonly orderId: string;
  /** Plain text, in no blockchain-specific format. */
  readonly amount: string;
};

export type DeliveryReceived = {
  readonly type: 'delivery-received';
  readonly round: number;
  readonly agentId: AgentId;
  /** An opaque handle on the delivery. What it contains is not stated here. */
  readonly deliveryRef: string;
};

export type DeliveryCollected = {
  readonly type: 'delivery-collected';
  readonly round: number;
  readonly agentId: AgentId;
  readonly deliveryRef: string;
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
  | DeliveryReceived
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
  'delivery-received',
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
