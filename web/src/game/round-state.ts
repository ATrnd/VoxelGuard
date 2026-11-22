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
  | 'collected'
  /** Dismissed by the player. The only way an agent leaves a round. */
  | 'sent-away';

export type AgentInRound = {
  readonly agentId: AgentId;
  readonly status: AgentStatus;
};

/**
 * A round so far. Read-only and plain, because it is logged alongside the
 * events that produced it.
 *
 * Each agent's progress is recorded only in its status, with no parallel flag
 * that could disagree. The one exception is `deliveryCollected`, and only
 * because dismissal overwrites the status it would otherwise be read from — see
 * the field below.
 */
export type RoundState = {
  readonly round: number;
  readonly phase: RoundPhase;
  /** `null` until a service is chosen. */
  readonly chosenService: string | null;
  /**
   * Everyone who has been in the round, in arrival order, including those sent
   * away. No number of agents is assumed.
   */
  readonly agents: readonly AgentInRound[];
  /**
   * Whether a delivery was collected in this round.
   *
   * Recorded separately because sending an agent away overwrites its status,
   * destroying the fact that it had collected — so the agents are no longer a
   * source of truth for this. Set on collection and never unset. See
   * design.md: this is the only record of it, not a second one.
   */
  readonly deliveryCollected: boolean;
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
  | 'round-already-finished'
  | 'agent-sent-away'
  | 'agents-still-present'
  | 'not-reached-picking';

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
  return { round, phase: 'request', chosenService: null, agents: [], deliveryCollected: false };
}

/**
 * An event not tied to any step of the round, governed by its own preconditions
 * instead of by position.
 */
const NOT_STEP_BOUND = 'not-step-bound';

/**
 * Which step of the round an event belongs to. The mapped type covers every
 * event kind, so a new one cannot be added without deciding its step or
 * explicitly exempting it.
 *
 * Sending away is exempt because it is allowed at any step by rule. Finishing
 * is exempt because it is governed by its own preconditions — tying it to the
 * last step would refuse a finish at the picking step as out of order, which
 * contradicts the rule that a round may finish once everyone has gone.
 */
const EVENT_STEP: {
  readonly [K in GameEvent['type']]: RoundStep | typeof NOT_STEP_BOUND;
} = {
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
  'agent-sent-away': NOT_STEP_BOUND,
  'round-finished': NOT_STEP_BOUND,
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

function find(state: RoundState, agentId: AgentId): AgentInRound | undefined {
  return state.agents.find((agent) => agent.agentId === agentId);
}

/** Whether this agent is still in the round. A dismissed agent is not. */
function isPresent(agent: AgentInRound): boolean {
  return agent.status !== 'sent-away';
}

/** Whether the round has got as far as picking an agent. */
function hasReachedPicking(phase: RoundPhase): boolean {
  if (phase === 'round-finished') {
    return true;
  }
  return roundStepPosition(phase) >= roundStepPosition('pick-agent');
}

/** The agents still in the round, in arrival order. */
function presentAgents(state: RoundState): readonly AgentInRound[] {
  return state.agents.filter(isPresent);
}

/**
 * Which agents the player can send away right now.
 *
 * Nothing blocks a dismissal, so this is exactly the agents still present
 * whatever their status. Exposed so no UI re-derives the rule.
 */
export function agentsThatCanBeSentAway(state: RoundState): readonly AgentId[] {
  if (state.phase === 'round-finished') {
    return [];
  }
  return presentAgents(state).map((agent) => agent.agentId);
}

/**
 * Whether the round can finish right now: everyone has been sent away, the
 * picking step has been reached, and it has not finished already. Reads the
 * same predicates as the rule itself.
 */
export function canRoundFinishNow(state: RoundState): boolean {
  return (
    state.phase !== 'round-finished' &&
    hasReachedPicking(state.phase) &&
    presentAgents(state).length === 0
  );
}

/**
 * Look up an agent that an event names, applying the two preconditions every
 * agent-bearing event shares, in the same order: an agent the round never met
 * is not present, and a dismissed one was sent away. Written once so no branch
 * can report them the other way round.
 */
function requirePresent(
  state: RoundState,
  agentId: AgentId,
):
  | { readonly found: true; readonly agent: AgentInRound }
  | { readonly found: false; readonly reason: RejectionReason } {
  const agent = find(state, agentId);
  if (agent === undefined) {
    return { found: false, reason: 'agent-not-present' };
  }
  if (!isPresent(agent)) {
    return { found: false, reason: 'agent-sent-away' };
  }
  return { found: true, agent };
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
function isLaterStep(phase: RoundPhase, step: RoundStep | typeof NOT_STEP_BOUND): boolean {
  // A finished round needs no branch here: it is refused earlier, before the
  // step check runs at all.
  if (step === NOT_STEP_BOUND || phase === 'round-finished') {
    return false;
  }
  return roundStepPosition(step) > roundStepPosition(phase);
}

/**
 * The phase once an accepted event has completed `step`. Advancing only from
 * the current step keeps an accepted earlier-step event from dragging the round
 * backwards.
 */
function advancedFrom(phase: RoundPhase, step: RoundStep | typeof NOT_STEP_BOUND): RoundPhase {
  if (step === NOT_STEP_BOUND || phase !== step) {
    return phase;
  }
  // `roundStepPosition` is 1-based, so it already indexes the *next* step.
  // There is nothing after the last step: the round ends by the player sending
  // everyone away and finishing, not by advancing past receive.
  return ROUND_STEPS.at(roundStepPosition(step)) ?? phase;
}

/**
 * Decide whether `event` is allowed in `state`.
 *
 * Checks run in a fixed order — round number, then whether the round has
 * finished, then step order, then the event's own preconditions — so an event
 * breaking two rules at once always names the same reason.
 */
export function applyEvent(state: RoundState, event: GameEvent): ApplyEventResult {
  if (event.round !== state.round) {
    return rejected('wrong-round');
  }

  // Second, before everything else: a finished round accepts nothing at all, so
  // this reason wins even over an event that would have been refused anyway.
  if (state.phase === 'round-finished') {
    return rejected('round-already-finished');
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
      const existing = find(state, event.agentId);
      if (existing !== undefined) {
        // A dismissed agent does not get to arrive again, and says so.
        return rejected(isPresent(existing) ? 'agent-already-present' : 'agent-sent-away');
      }
      return accepted({
        ...state,
        agents: [...state.agents, { agentId: event.agentId, status: 'arrived' }],
      });
    }

    case 'agent-picked': {
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const agent = lookup.agent;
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
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const agent = lookup.agent;
      if (!VERIFIABLE_FROM.includes(agent.status)) {
        return rejected('agent-not-arrived');
      }
      return accepted({ ...state, agents: withStatus(state, event.agentId, 'verifying') });
    }

    case 'verification-finished': {
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const agent = lookup.agent;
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
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const agent = lookup.agent;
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
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const agent = lookup.agent;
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
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const agent = lookup.agent;
      if (agent.status !== 'paid') {
        return rejected('not-paid');
      }
      return accepted({ ...state, agents: withStatus(state, event.agentId, 'delivered') });
    }

    case 'delivery-collected': {
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const agent = lookup.agent;
      if (!DELIVERED_OR_BEYOND.includes(agent.status)) {
        return rejected('not-delivered');
      }
      return accepted({
        ...state,
        agents: withStatus(state, event.agentId, 'collected'),
        // Recorded here because dismissing this agent later overwrites the
        // status this would otherwise be read from.
        deliveryCollected: true,
      });
    }

    case 'agent-sent-away': {
      const lookup = requirePresent(state, event.agentId);
      if (!lookup.found) {
        return rejected(lookup.reason);
      }
      const wasInPlay = lookup.agent.status === 'picked' || lookup.agent.status === 'verifying';
      const agents = withStatus(state, event.agentId, 'sent-away');
      const othersRemain = agents.some(isPresent);
      return accepted({
        ...state,
        agents,
        // Returning to picking only helps if there is somebody to pick. With
        // nobody left the round stays put and becomes finishable instead.
        phase: wasInPlay && othersRemain ? 'pick-agent' : state.phase,
      });
    }

    case 'round-finished': {
      if (!hasReachedPicking(state.phase)) {
        return rejected('not-reached-picking');
      }
      if (presentAgents(state).length > 0) {
        return rejected('agents-still-present');
      }
      return accepted({ ...state, phase: 'round-finished' });
    }

    default: {
      // Exhaustiveness guard: if a new event kind is added without a branch
      // above, `event` is no longer `never` here and this fails to compile.
      const unhandled: never = event;
      return unhandled;
    }
  }
}
