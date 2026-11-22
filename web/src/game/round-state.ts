/**
 * What may happen when in a round.
 *
 * One pure decision function: given the round so far and an event, either the
 * round that results, or a refusal naming why. This is where the game's core
 * rules are enforced. No port is called, no clock is read, and the state handed
 * in is never modified. See openspec/specs/round-progression.
 */

import type { JsonValue } from '../shared/index';

import type { AgentId } from './agent';
import type { GameEvent } from './event';
import { ROUND_STEPS, roundStepPosition, type RoundPhase, type RoundStep } from './round';

/** How far an agent has got in this round. */
export type AgentStatus =
  | 'arrived'
  | 'picked'
  | 'verifying'
  | 'verified-passed'
  | 'verified-failed'
  | 'check-unavailable'
  | 'paid'
  | 'delivered'
  | 'collected';

export type AgentInRound = {
  readonly agentId: AgentId;
  readonly status: AgentStatus;
};

/**
 * A round so far. Read-only and plain, because it is logged alongside the
 * events that produced it.
 *
 * Progress is recorded only in each agent's status — there is deliberately no
 * separate "paid" or "delivered" flag that could disagree with it.
 */
export type RoundState = {
  readonly round: number;
  readonly phase: RoundPhase;
  /** `null` until a service is chosen. */
  readonly chosenService: string | null;
  /** The agents present, in arrival order. No number of agents is assumed. */
  readonly agents: readonly AgentInRound[];
};

/** Why an event was refused. A fixed set, so tests, the log and the UI agree. */
export type RejectionReason =
  | 'wrong-round'
  | 'out-of-order'
  | 'agent-not-present'
  | 'agent-already-present'
  | 'agent-not-arrived'
  | 'verification-not-started'
  | 'not-verified'
  | 'already-paid'
  | 'not-paid'
  | 'not-delivered'
  | 'rule-not-defined';

export type ApplyEventResult =
  | { readonly outcome: 'accepted'; readonly state: RoundState }
  | { readonly outcome: 'rejected'; readonly reason: RejectionReason };

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/** Compile-time proof that a round state survives the log's JSON round trip. */
export type RoundStateIsRecordable = AssertRecordable<RoundState>;

/** Compile-time proof that a decision survives the log's JSON round trip. */
export type ApplyEventResultIsRecordable = AssertRecordable<ApplyEventResult>;

/** The starting state for a round, so every round begins identically. */
export function createRoundState(round: number): RoundState {
  return { round, phase: 'request', chosenService: null, agents: [] };
}

/** Event kinds whose rules this capability does not define yet. */
const RULES_NOT_DEFINED_FOR = ['agent-sent-away', 'round-finished'] as const;

type UnruledEventType = (typeof RULES_NOT_DEFINED_FOR)[number];

/** Every other event kind; `GameEvent` narrowed to those this function judges. */
type JudgedEvent = Exclude<GameEvent, { type: UnruledEventType }>;

/**
 * Which step of the round an event belongs to. The mapped type means a new
 * event kind cannot be added without deciding its step here.
 */
const EVENT_STEP: { readonly [K in JudgedEvent['type']]: RoundStep } = {
  'round-requested': 'request',
  'service-chosen': 'choose-service',
  'agent-arrived': 'pick-agent',
  'agent-picked': 'pick-agent',
  'verification-started': 'verify',
  'verification-finished': 'verify',
  'verification-unavailable': 'verify',
  'payment-made': 'pay',
  'delivery-received': 'receive',
  'delivery-collected': 'receive',
};

/** The statuses at or past a payment. */
const PAID_OR_BEYOND: readonly AgentStatus[] = ['paid', 'delivered', 'collected'];

/** The statuses at or past a delivery. */
const DELIVERED_OR_BEYOND: readonly AgentStatus[] = ['delivered', 'collected'];

/** Statuses from which a verification may be started. An agent already judged may not. */
const VERIFIABLE_FROM: readonly AgentStatus[] = ['arrived', 'picked', 'check-unavailable'];

function accepted(state: RoundState): ApplyEventResult {
  return { outcome: 'accepted', state };
}

function rejected(reason: RejectionReason): ApplyEventResult {
  return { outcome: 'rejected', reason };
}

function isUnruled(event: GameEvent): event is Extract<GameEvent, { type: UnruledEventType }> {
  return (RULES_NOT_DEFINED_FOR as readonly string[]).includes(event.type);
}

function find(state: RoundState, agentId: AgentId): AgentInRound | undefined {
  return state.agents.find((agent) => agent.agentId === agentId);
}

/** A new agent list with one agent's status replaced. Never mutates. */
function withStatus(
  state: RoundState,
  agentId: AgentId,
  status: AgentStatus,
): readonly AgentInRound[] {
  return state.agents.map((agent) => (agent.agentId === agentId ? { agentId, status } : agent));
}

/**
 * Whether the event's step lies after the round's current phase.
 *
 * Only a later step is refused. An earlier one is allowed through on purpose:
 * agents keep arriving after the round has moved on, and a verification is
 * retried after an outage.
 */
function isLaterStep(phase: RoundPhase, step: RoundStep): boolean {
  if (phase === 'round-finished') {
    return true;
  }
  return roundStepPosition(step) > roundStepPosition(phase);
}

/**
 * The phase once an accepted event has completed `step`. Advancing only from
 * the current step keeps an accepted earlier-step event from dragging the round
 * backwards.
 */
function advancedFrom(phase: RoundPhase, step: RoundStep): RoundPhase {
  if (phase !== step) {
    return phase;
  }
  // `roundStepPosition` is 1-based, so it already indexes the *next* step.
  // There is nothing after the last step: moving past it is the round-end
  // question, which this capability does not answer yet.
  return ROUND_STEPS.at(roundStepPosition(step)) ?? phase;
}

/**
 * Decide whether `event` is allowed in `state`.
 *
 * Checks run in a fixed order — round number, then step order, then the
 * event's own preconditions — so an event breaking two rules at once always
 * names the same reason.
 */
export function applyEvent(state: RoundState, event: GameEvent): ApplyEventResult {
  if (event.round !== state.round) {
    return rejected('wrong-round');
  }

  // Refused rather than accepted-unchanged: silently allowing these would let a
  // round be recorded as finished with no payment. The follow-up change that
  // adds sending away and round end replaces this.
  if (isUnruled(event)) {
    return rejected('rule-not-defined');
  }

  const step = EVENT_STEP[event.type];
  if (isLaterStep(state.phase, step)) {
    return rejected('out-of-order');
  }

  switch (event.type) {
    case 'round-requested':
      return accepted({ ...state, phase: advancedFrom(state.phase, step) });

    case 'service-chosen':
      return accepted({
        ...state,
        chosenService: event.service,
        phase: advancedFrom(state.phase, step),
      });

    case 'agent-arrived': {
      if (find(state, event.agentId) !== undefined) {
        return rejected('agent-already-present');
      }
      return accepted({
        ...state,
        agents: [...state.agents, { agentId: event.agentId, status: 'arrived' }],
      });
    }

    case 'agent-picked': {
      const agent = find(state, event.agentId);
      if (agent === undefined) {
        return rejected('agent-not-present');
      }
      if (agent.status !== 'arrived') {
        return rejected('agent-not-arrived');
      }
      return accepted({
        ...state,
        agents: withStatus(state, event.agentId, 'picked'),
        phase: advancedFrom(state.phase, step),
      });
    }

    case 'verification-started': {
      const agent = find(state, event.agentId);
      if (agent === undefined) {
        return rejected('agent-not-present');
      }
      if (!VERIFIABLE_FROM.includes(agent.status)) {
        return rejected('agent-not-arrived');
      }
      return accepted({ ...state, agents: withStatus(state, event.agentId, 'verifying') });
    }

    case 'verification-finished': {
      const agent = find(state, event.agentId);
      if (agent === undefined) {
        return rejected('agent-not-present');
      }
      if (agent.status !== 'verifying') {
        return rejected('verification-not-started');
      }
      if (event.outcome === 'passed') {
        return accepted({
          ...state,
          agents: withStatus(state, event.agentId, 'verified-passed'),
          phase: advancedFrom(state.phase, step),
        });
      }
      // A failed verification sends the round back to picking, so catching a
      // villain never leaves the round stuck.
      return accepted({
        ...state,
        agents: withStatus(state, event.agentId, 'verified-failed'),
        phase: 'pick-agent',
      });
    }

    case 'verification-unavailable': {
      const agent = find(state, event.agentId);
      if (agent === undefined) {
        return rejected('agent-not-present');
      }
      if (agent.status !== 'verifying') {
        return rejected('verification-not-started');
      }
      // Not a verdict: no role, no pass or fail, and the phase does not move,
      // so verification can simply be started again.
      return accepted({
        ...state,
        agents: withStatus(state, event.agentId, 'check-unavailable'),
      });
    }

    case 'payment-made': {
      if (state.agents.some((agent) => PAID_OR_BEYOND.includes(agent.status))) {
        return rejected('already-paid');
      }
      const agent = find(state, event.agentId);
      if (agent === undefined) {
        return rejected('agent-not-present');
      }
      if (agent.status !== 'verified-passed') {
        return rejected('not-verified');
      }
      return accepted({
        ...state,
        agents: withStatus(state, event.agentId, 'paid'),
        phase: advancedFrom(state.phase, step),
      });
    }

    case 'delivery-received': {
      const agent = find(state, event.agentId);
      if (agent === undefined) {
        return rejected('agent-not-present');
      }
      if (agent.status !== 'paid') {
        return rejected('not-paid');
      }
      return accepted({ ...state, agents: withStatus(state, event.agentId, 'delivered') });
    }

    case 'delivery-collected': {
      const agent = find(state, event.agentId);
      if (agent === undefined) {
        return rejected('agent-not-present');
      }
      if (!DELIVERED_OR_BEYOND.includes(agent.status)) {
        return rejected('not-delivered');
      }
      return accepted({ ...state, agents: withStatus(state, event.agentId, 'collected') });
    }

    default: {
      // Exhaustiveness guard: if a new event kind is added without a branch
      // above, `event` is no longer `never` here and this fails to compile.
      const unhandled: never = event;
      return unhandled;
    }
  }
}
