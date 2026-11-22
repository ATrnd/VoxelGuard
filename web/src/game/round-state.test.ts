import { describe, expect, it } from 'vitest';

import { toAgentId } from './agent';
import type { GameEvent } from './event';
import { ROUND_STEPS } from './round';
import {
  applyEvent,
  createRoundState,
  type ApplyEventResult,
  type RejectionReason,
  type RoundState,
} from './round-state';

const ROUND = 1;
const A = toAgentId('agent-a');
const B = toAgentId('agent-b');

/** Apply a sequence that is expected to be accepted throughout. */
function applyAll(state: RoundState, events: readonly GameEvent[]): RoundState {
  return events.reduce<RoundState>((current, event) => {
    const result = applyEvent(current, event);
    if (result.outcome !== 'accepted') {
      throw new Error(`expected ${event.type} to be accepted, but it was ${result.reason}`);
    }
    return result.state;
  }, state);
}

function expectRefused(result: ApplyEventResult, reason: RejectionReason): void {
  expect(result.outcome).toBe('rejected');
  expect(result.outcome === 'rejected' ? result.reason : null).toBe(reason);
}

function statusOf(state: RoundState, agentId: typeof A): string {
  return state.agents.find((agent) => agent.agentId === agentId)?.status ?? 'absent';
}

const requested: GameEvent = { type: 'round-requested', round: ROUND };
const serviceChosen: GameEvent = {
  type: 'service-chosen',
  round: ROUND,
  service: 'market data report',
};
const arrivedA: GameEvent = { type: 'agent-arrived', round: ROUND, agentId: A };
const arrivedB: GameEvent = { type: 'agent-arrived', round: ROUND, agentId: B };
const pickedA: GameEvent = { type: 'agent-picked', round: ROUND, agentId: A };
const pickedB: GameEvent = { type: 'agent-picked', round: ROUND, agentId: B };
const startedA: GameEvent = { type: 'verification-started', round: ROUND, agentId: A };
const startedB: GameEvent = { type: 'verification-started', round: ROUND, agentId: B };
const passedA: GameEvent = {
  type: 'verification-finished',
  round: ROUND,
  agentId: A,
  outcome: 'passed',
};
const failedA: GameEvent = {
  type: 'verification-finished',
  round: ROUND,
  agentId: A,
  outcome: 'failed',
};
const unavailableB: GameEvent = {
  type: 'verification-unavailable',
  round: ROUND,
  agentId: B,
  reason: 'server down',
};
const paymentA: GameEvent = {
  type: 'payment-made',
  round: ROUND,
  agentId: A,
  orderId: 'order-7',
  amount: '12.500000',
};
const paymentB: GameEvent = { ...paymentA, agentId: B };
const deliveredA: GameEvent = {
  type: 'delivery-received',
  round: ROUND,
  agentId: A,
  deliveryRef: 'delivery-7',
};
const deliveredB: GameEvent = { ...deliveredA, agentId: B };
const collectedA: GameEvent = {
  type: 'delivery-collected',
  round: ROUND,
  agentId: A,
  deliveryRef: 'delivery-7',
};

/** A round at the pay step: A passed verification, B has merely arrived. */
function atPayStep(): RoundState {
  return applyAll(createRoundState(ROUND), [
    requested,
    serviceChosen,
    arrivedA,
    arrivedB,
    pickedA,
    startedA,
    passedA,
  ]);
}

describe('createRoundState', () => {
  it('starts on the first step with nothing chosen and nobody present', () => {
    const state = createRoundState(ROUND);

    expect(state.round).toBe(ROUND);
    expect(state.phase).toBe('request');
    expect(state.phase).toBe(ROUND_STEPS[0]);
    expect(state.chosenService).toBeNull();
    expect(state.agents).toEqual([]);
  });

  it('round-trips through JSON unchanged', () => {
    const state = atPayStep();

    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('deciding never changes the round it was given', () => {
  it('leaves the state untouched when the event is accepted', () => {
    const before = createRoundState(ROUND);
    const snapshot = JSON.parse(JSON.stringify(before)) as RoundState;

    const result = applyEvent(before, requested);

    expect(result.outcome).toBe('accepted');
    expect(result.outcome === 'accepted' ? result.state : null).not.toBe(before);
    expect(before).toEqual(snapshot);
  });

  it('leaves the state untouched when the event is refused, and throws nothing', () => {
    const before = atPayStep();
    const snapshot = JSON.parse(JSON.stringify(before)) as RoundState;

    const result = applyEvent(before, { type: 'round-requested', round: 99 });

    expectRefused(result, 'wrong-round');
    expect(before).toEqual(snapshot);
  });
});

describe('an event for a different round', () => {
  it('is refused as the wrong round whatever else it says', () => {
    const state = atPayStep();

    expectRefused(applyEvent(state, { ...paymentA, round: 99 }), 'wrong-round');
    expectRefused(applyEvent(state, { ...arrivedA, round: 2 }), 'wrong-round');
  });
});

describe('step order', () => {
  it('refuses an event belonging to a later step', () => {
    const choosing = applyAll(createRoundState(ROUND), [requested]);

    expect(choosing.phase).toBe('choose-service');
    expectRefused(applyEvent(choosing, paymentA), 'out-of-order');
  });

  it('does not refuse an event belonging to an earlier step', () => {
    const verifying = applyAll(createRoundState(ROUND), [
      requested,
      serviceChosen,
      arrivedA,
      pickedA,
    ]);

    expect(verifying.phase).toBe('verify');
    expect(applyEvent(verifying, arrivedB).outcome).toBe('accepted');
  });

  it('never moves the phase backwards when an earlier-step event is accepted', () => {
    const paying = atPayStep();
    expect(paying.phase).toBe('pay');

    const after = applyAll(paying, [requested]);

    expect(after.phase).toBe('pay');
  });
});

describe('picking and verifying an agent', () => {
  it('refuses an agent the round has never seen', () => {
    const picking = applyAll(createRoundState(ROUND), [requested, serviceChosen]);

    expectRefused(applyEvent(picking, pickedA), 'agent-not-present');
  });

  it('refuses verifying an agent the round has never seen, once at the verify step', () => {
    // Checks run in a fixed order, so at the pick-agent step a verification is
    // `out-of-order` before the agent is even looked up. The agent-not-present
    // answer is only observable once the round has reached verifying.
    const picking = applyAll(createRoundState(ROUND), [requested, serviceChosen]);
    expectRefused(applyEvent(picking, startedA), 'out-of-order');

    const verifying = applyAll(picking, [arrivedA, pickedA]);
    expect(verifying.phase).toBe('verify');
    expectRefused(applyEvent(verifying, startedB), 'agent-not-present');
  });

  it('accepts picking an agent that has arrived and moves on to verifying', () => {
    const picking = applyAll(createRoundState(ROUND), [requested, serviceChosen, arrivedA]);
    const after = applyAll(picking, [pickedA]);

    expect(after.phase).toBe('verify');
    expect(statusOf(after, A)).toBe('picked');
  });

  it('refuses an agent whose verification already failed', () => {
    const afterFailure = applyAll(createRoundState(ROUND), [
      requested,
      serviceChosen,
      arrivedA,
      pickedA,
      startedA,
      failedA,
    ]);

    expectRefused(applyEvent(afterFailure, pickedA), 'agent-not-arrived');
  });

  it('refuses re-verifying an agent whose verification already failed', () => {
    const afterFailure = applyAll(createRoundState(ROUND), [
      requested,
      serviceChosen,
      arrivedA,
      arrivedB,
      pickedA,
      startedA,
      failedA,
    ]);

    // A failure returns the phase to pick-agent, so a verification there is
    // `out-of-order` first. Picking someone else reaches the verify step, where
    // the already-judged agent is refused on its own merits.
    expectRefused(applyEvent(afterFailure, startedA), 'out-of-order');

    const verifying = applyAll(afterFailure, [pickedB]);
    expectRefused(applyEvent(verifying, startedA), 'agent-not-arrived');
  });

  it('refuses a duplicate arrival', () => {
    const picking = applyAll(createRoundState(ROUND), [requested, serviceChosen, arrivedA]);

    expectRefused(applyEvent(picking, arrivedA), 'agent-already-present');
  });
});

describe('a verification outcome only follows that agent"s start', () => {
  it('refuses an outcome for an agent whose verification never started', () => {
    const verifying = applyAll(createRoundState(ROUND), [
      requested,
      serviceChosen,
      arrivedA,
      arrivedB,
      pickedA,
    ]);

    expectRefused(applyEvent(verifying, passedA), 'verification-not-started');
    expectRefused(applyEvent(verifying, unavailableB), 'verification-not-started');
  });

  it('accepts the outcome for the agent being verified', () => {
    const started = applyAll(createRoundState(ROUND), [
      requested,
      serviceChosen,
      arrivedA,
      pickedA,
      startedA,
    ]);

    expect(applyEvent(started, passedA).outcome).toBe('accepted');
  });
});

describe('payment is only for the agent whose verification passed', () => {
  it('accepts payment for the agent that passed', () => {
    const paid = applyAll(atPayStep(), [paymentA]);

    expect(statusOf(paid, A)).toBe('paid');
    expect(paid.phase).toBe('receive');
  });

  it('refuses payment for a different agent in the same round', () => {
    // The pay step is only reachable after a pass, so the round has A passed
    // and B merely arrived — which is the shape of the bug this rule prevents.
    expectRefused(applyEvent(atPayStep(), paymentB), 'not-verified');
  });

  it('refuses a second payment, even for a different agent', () => {
    const paid = applyAll(atPayStep(), [paymentA]);

    expectRefused(applyEvent(paid, paymentA), 'already-paid');
    expectRefused(applyEvent(paid, paymentB), 'already-paid');
  });
});

describe('a check that could not be run', () => {
  it('leaves the agent neither passed nor failed', () => {
    const afterOutage = applyAll(atPayStep(), [startedB, unavailableB]);

    expect(statusOf(afterOutage, B)).toBe('check-unavailable');
    expect(statusOf(afterOutage, B)).not.toBe('verified-failed');
    expect(statusOf(afterOutage, B)).not.toBe('verified-passed');
  });

  it('allows verification to be started again for that agent', () => {
    const afterOutage = applyAll(atPayStep(), [startedB, unavailableB]);

    const retried = applyEvent(afterOutage, startedB);

    expect(retried.outcome).toBe('accepted');
    expect(retried.outcome === 'accepted' ? statusOf(retried.state, B) : null).toBe('verifying');
  });

  it('still does not permit payment for that agent', () => {
    const afterOutage = applyAll(atPayStep(), [startedB, unavailableB]);

    expectRefused(applyEvent(afterOutage, paymentB), 'not-verified');
  });
});

describe('a failed verification returns the round to picking', () => {
  it('sends the phase back to pick-agent', () => {
    const afterFailure = applyAll(createRoundState(ROUND), [
      requested,
      serviceChosen,
      arrivedA,
      arrivedB,
      pickedA,
      startedA,
      failedA,
    ]);

    expect(afterFailure.phase).toBe('pick-agent');
    expect(statusOf(afterFailure, A)).toBe('verified-failed');
  });

  it('lets the player pick another agent that has arrived, so the round continues', () => {
    const afterFailure = applyAll(createRoundState(ROUND), [
      requested,
      serviceChosen,
      arrivedA,
      arrivedB,
      pickedA,
      startedA,
      failedA,
    ]);

    const continued = applyAll(afterFailure, [pickedB, startedB]);

    expect(continued.phase).toBe('verify');
    expect(statusOf(continued, B)).toBe('verifying');
  });
});

describe('delivery follows payment, and collecting follows delivery', () => {
  it('refuses a delivery for an agent that was not paid', () => {
    const paid = applyAll(atPayStep(), [paymentA]);

    expectRefused(applyEvent(paid, deliveredB), 'not-paid');
  });

  it('accepts the delivery for the agent that was paid', () => {
    const delivered = applyAll(atPayStep(), [paymentA, deliveredA]);

    expect(statusOf(delivered, A)).toBe('delivered');
  });

  it('refuses collecting before anything was delivered', () => {
    const paid = applyAll(atPayStep(), [paymentA]);

    expectRefused(applyEvent(paid, collectedA), 'not-delivered');
  });

  it('accepts collecting after the delivery arrived', () => {
    const collected = applyAll(atPayStep(), [paymentA, deliveredA, collectedA]);

    expect(statusOf(collected, A)).toBe('collected');
    expect(collected.phase).toBe('receive');
  });
});

describe('events whose rules are not defined yet', () => {
  it('refuses sending an agent away rather than quietly doing nothing', () => {
    const state = atPayStep();

    expectRefused(
      applyEvent(state, { type: 'agent-sent-away', round: ROUND, agentId: A }),
      'rule-not-defined',
    );
  });

  it('refuses finishing a round, so none can be recorded as finished without a rule', () => {
    const state = atPayStep();

    expectRefused(applyEvent(state, { type: 'round-finished', round: ROUND }), 'rule-not-defined');
  });
});

describe('a whole successful round', () => {
  it('accepts every step and follows the order in ROUND_STEPS', () => {
    const phases: string[] = [];
    let state = createRoundState(ROUND);
    phases.push(state.phase);

    for (const event of [
      requested,
      serviceChosen,
      arrivedA,
      pickedA,
      startedA,
      passedA,
      paymentA,
      deliveredA,
      collectedA,
    ]) {
      const result = applyEvent(state, event);
      expect(result.outcome).toBe('accepted');
      state = result.outcome === 'accepted' ? result.state : state;
      phases.push(state.phase);
    }

    // Every one of the six steps was visited, in order.
    expect([...new Set(phases)]).toEqual([...ROUND_STEPS]);
    expect(statusOf(state, A)).toBe('collected');
    expect(state.chosenService).toBe('market data report');
  });
});
