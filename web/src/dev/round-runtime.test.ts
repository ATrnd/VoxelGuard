/**
 * Whole rounds driven through the runtime with the stand-in services.
 *
 * These live in the dev layer rather than beside the runtime because the lint
 * boundaries govern test files too and nothing but the entry file may import
 * `dev` — which is exactly what keeps a stand-in out of production. `dev` may
 * import `services`, so the runtime is reachable from here.
 */

import { describe, expect, it } from 'vitest';

import {
  toAgentId,
  toAgentTokenId,
  toAmount,
  toOrderRef,
  toServiceId,
  UNESTABLISHED_ROLE,
  type Agent,
  type AgentId,
  type OrderRef,
  type RoundRuntime,
  type RuntimeNotice,
} from '../game/index';
import { createCountingOrderRefs } from '../services/order-ref';
import { createRoundRuntime } from '../services/round-runtime';
import {
  createFakeServices,
  createGate,
  type FakeServicesConfig,
  type Gate,
} from './fake-services';

const LEGIT = toAgentId('agent-legit');
const VILLAIN = toAgentId('agent-villain');
const SERVICE = toServiceId('market-data');
const AMOUNT = toAmount('12.500000');

/** Let every pending microtask settle. No timers, so this is instant. */
async function settle(): Promise<void> {
  for (let i = 0; i < 25; i += 1) {
    await Promise.resolve();
  }
}

function anAgent(id: AgentId, hasToken = true): Agent {
  return {
    id,
    displayName: id,
    claimedService: 'market data report',
    claimedTokenId: hasToken ? toAgentTokenId('JyP9USAPxy4jtXQMrtKT9') : null,
    roleKnowledge: UNESTABLISHED_ROLE,
  };
}

/**
 * The stand-ins plus a counting reference generator.
 *
 * The stand-ins stopped minting references when those became unique across
 * sessions — a unique one needs a clock and randomness, which would cost them
 * their determinism. These tests want `order-1`, so they say so here.
 */
function partsOf<T extends object>(fakes: T) {
  return { ...fakes, newOrderRef: createCountingOrderRefs() };
}

function build(config: FakeServicesConfig = {}, gate?: Gate) {
  const fakes = createFakeServices(
    { roles: { [LEGIT]: 'legit', [VILLAIN]: 'villain' }, ...config },
    gate,
  );
  const runtime = createRoundRuntime(partsOf(fakes));
  const notices: RuntimeNotice[] = [];
  runtime.subscribe((notice) => notices.push(notice));
  return { fakes, runtime, notices };
}

/** Request, choose a service, and let the named agents arrive. */
function openRound(runtime: RoundRuntime, agents: readonly AgentId[] = [LEGIT]): void {
  runtime.requestRound();
  runtime.chooseService(SERVICE);
  agents.forEach((id) => runtime.agentArrives(anAgent(id)));
}

function onlyOrder(runtime: RoundRuntime): OrderRef {
  const refs = Object.keys(runtime.orders());
  expect(refs).toHaveLength(1);
  return refs[0] as OrderRef;
}

describe('buying from the legit agent', () => {
  it('runs the whole round and collects the delivery', async () => {
    const { runtime } = build();
    openRound(runtime);

    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();

    expect(runtime.round().phase).toBe('pay');

    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    // The delivery started by itself and has already arrived.
    const order = onlyOrder(runtime);
    expect(runtime.orders()[order]?.status.kind).toBe('delivered');

    runtime.collectDelivery(order);
    expect(runtime.orders()[order]?.status.kind).toBe('collected');
    expect(runtime.round().orderRef).toBe(order);
  });
});

describe('catching a villain', () => {
  it('returns to picking and lets the legit agent be bought from instead', async () => {
    const { runtime } = build();
    openRound(runtime, [VILLAIN, LEGIT]);

    runtime.pickAgent(VILLAIN);
    runtime.verifyAgent(VILLAIN);
    await settle();

    expect(runtime.round().phase).toBe('pick-agent');

    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    expect(runtime.orders()[onlyOrder(runtime)]?.agentId).toBe(LEGIT);
  });
});

describe('an outage', () => {
  it('leaves the agent unverified and lets the verification be retried', async () => {
    const { runtime } = build({ roles: { [LEGIT]: 'unreachable' } });
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    runtime.verifyAgent(LEGIT);
    await settle();

    const status = runtime.round().agents.find((a) => a.agentId === LEGIT)?.status;
    expect(status).toBe('check-unavailable');
    expect(runtime.round().phase).toBe('verify');

    // Paying is still refused: an outage is not a verdict.
    expect(runtime.payAgent(LEGIT, AMOUNT)).toEqual({
      outcome: 'refused',
      refusal: 'not-verified',
    });

    // Retrying the verification is accepted.
    expect(runtime.verifyAgent(LEGIT).outcome).toBe('accepted');
  });
});

describe('a payment failure', () => {
  it('leaves the round unpaid and lets the player pay again', async () => {
    const { fakes, runtime } = build({ paymentFails: 'insufficient funds' });
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();

    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    expect(runtime.round().orderRef).toBeNull();
    expect(runtime.orders()).toEqual({});
    // The failure did not use up the round's one payment.
    expect(runtime.payAgent(LEGIT, AMOUNT).outcome).toBe('accepted');
    await settle();
    expect(fakes.calls().pay).toBe(2);
  });
});

describe('a delivery failure', () => {
  it('can be retried for free and then collected', async () => {
    const { fakes, runtime } = build({ deliveryFailsOnce: 'report not ready' });
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    const order = onlyOrder(runtime);
    expect(runtime.orders()[order]?.status.kind).toBe('delivery-failed');

    runtime.retryDelivery(order);
    await settle();

    expect(runtime.orders()[order]?.status.kind).toBe('delivered');
    // Nothing further was paid for the retry.
    expect(fakes.calls().pay).toBe(1);

    runtime.collectDelivery(order);
    expect(runtime.orders()[order]?.status.kind).toBe('collected');
  });
});

describe('ending a round with nothing bought', () => {
  it('sends everyone away, finishes, and records no order', () => {
    const { runtime } = build();
    openRound(runtime, [VILLAIN, LEGIT]);

    expect(runtime.endRound().outcome).toBe('accepted');

    expect(runtime.round().phase).toBe('round-finished');
    expect(runtime.round().orderRef).toBeNull();
    expect(runtime.round().agents.every((a) => a.status === 'sent-away')).toBe(true);
  });
});

describe('an order outliving its round', () => {
  it('delivers and is collected after the round is over', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();

    runtime.payAgent(LEGIT, AMOUNT);
    await settle();
    const order = onlyOrder(runtime);

    runtime.endRound();
    expect(runtime.round().phase).toBe('round-finished');

    // The delivery already arrived; collecting still works after the end.
    expect(runtime.collectDelivery(order).outcome).toBe('accepted');
    expect(runtime.orders()[order]?.status.kind).toBe('collected');
  });

  it('lets a new round start while an earlier order is still delivering', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);

    // First round: pay, with the delivery held back.
    runtime.requestRound();
    runtime.chooseService(SERVICE);
    runtime.agentArrives(anAgent(LEGIT));
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    const order = onlyOrder(runtime);
    runtime.endRound();

    // A new round starts immediately, with its own state.
    expect(runtime.requestRound().outcome).toBe('accepted');
    expect(runtime.round().round).toBe(2);
    expect(runtime.round().agents).toEqual([]);
    expect(runtime.round().orderRef).toBeNull();

    // The earlier order is still there and still collectable.
    expect(runtime.orders()[order]?.round).toBe(1);
    expect(runtime.collectDelivery(order).outcome).toBe('accepted');
  });

  it('keeps an order whose agent was sent away', async () => {
    const { runtime } = build();
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    const order = onlyOrder(runtime);
    runtime.sendAgentAway(LEGIT);

    expect(runtime.orders()[order]?.status.kind).toBe('delivered');
    expect(runtime.collectDelivery(order).outcome).toBe('accepted');
  });
});

describe('double-clicking', () => {
  it('asks the payment service only once', async () => {
    const gate = createGate();
    const { fakes, runtime } = build({}, gate);
    openRound(runtime, [LEGIT, VILLAIN]);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();

    const first = runtime.payAgent(LEGIT, AMOUNT);
    const again = runtime.payAgent(LEGIT, AMOUNT);

    expect(first.outcome).toBe('accepted');
    expect(again).toEqual({ outcome: 'refused', refusal: 'payment-already-running' });
    expect(fakes.calls().pay).toBe(1);
  });

  it('refuses paying a different agent while a payment is running', async () => {
    const gate = createGate();
    const { fakes, runtime } = build({ roles: { [LEGIT]: 'legit', [VILLAIN]: 'legit' } }, gate);
    openRound(runtime, [LEGIT, VILLAIN]);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    runtime.verifyAgent(VILLAIN);
    gate.release();
    await settle();

    runtime.payAgent(LEGIT, AMOUNT);
    const other = runtime.payAgent(VILLAIN, AMOUNT);

    expect(other).toEqual({ outcome: 'refused', refusal: 'payment-already-running' });
    expect(fakes.calls().pay).toBe(1);
  });

  it('asks the delivery service only once for retry and for collect', async () => {
    const { fakes, runtime } = build({ deliveryFails: 'report not ready' });
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    const order = onlyOrder(runtime);
    const callsAfterAutoDelivery = fakes.calls().collect;

    runtime.retryDelivery(order);
    const againImmediately = runtime.retryDelivery(order);

    expect(againImmediately).toEqual({ outcome: 'refused', refusal: 'delivery-already-running' });
    expect(fakes.calls().collect).toBe(callsAfterAutoDelivery + 1);
  });

  it('refuses a second verification of the same agent while one is running', async () => {
    const gate = createGate();
    const { fakes, runtime } = build({}, gate);
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    runtime.verifyAgent(LEGIT);
    const again = runtime.verifyAgent(LEGIT);

    expect(again).toEqual({ outcome: 'refused', refusal: 'verification-already-running' });
    expect(fakes.calls().verify).toBe(1);

    gate.release();
    await settle();
  });
});

describe('the core rule, through the runtime', () => {
  it('refuses paying an unverified agent and asks no payment service', () => {
    const { fakes, runtime } = build();
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    expect(runtime.payAgent(LEGIT, AMOUNT)).toEqual({
      outcome: 'refused',
      refusal: 'not-verified',
    });
    expect(fakes.calls().pay).toBe(0);
  });

  it('refuses paying a villain whose verification failed', async () => {
    const { fakes, runtime } = build();
    openRound(runtime, [VILLAIN]);
    runtime.pickAgent(VILLAIN);
    runtime.verifyAgent(VILLAIN);
    await settle();

    expect(runtime.payAgent(VILLAIN, AMOUNT)).toEqual({
      outcome: 'refused',
      refusal: 'not-verified',
    });
    expect(fakes.calls().pay).toBe(0);
  });
});

describe('watchers', () => {
  it('are told about accepted events, refusals and state changes', () => {
    const { runtime, notices } = build();

    runtime.requestRound();

    expect(notices.some((n) => n.kind === 'event-accepted')).toBe(true);
    expect(notices.some((n) => n.kind === 'state-changed')).toBe(true);

    runtime.payAgent(LEGIT, AMOUNT);

    expect(notices.some((n) => n.kind === 'action-refused')).toBe(true);
  });

  it('are told the reason when the rules refuse an event', () => {
    const { runtime, notices } = build();
    openRound(runtime);

    // Picking an agent the round has never met is refused by the rules.
    runtime.pickAgent(toAgentId('nobody'));

    const rejection = notices.find((n) => n.kind === 'event-rejected');
    expect(rejection?.kind === 'event-rejected' ? rejection.reason : null).toBe(
      'agent-not-present',
    );
  });

  it('keep working when one of them fails', () => {
    const { fakes } = build();
    const runtime = createRoundRuntime(partsOf(fakes));
    const seen: string[] = [];

    runtime.subscribe(() => {
      throw new Error('this watcher is broken');
    });
    runtime.subscribe((notice) => seen.push(notice.kind));

    expect(() => runtime.requestRound()).not.toThrow();
    expect(seen).toContain('event-accepted');
    expect(runtime.round().phase).toBe('choose-service');
  });

  it('stop being told once they unsubscribe', () => {
    const { runtime } = build();
    const seen: string[] = [];
    const stop = runtime.subscribe((notice) => seen.push(notice.kind));

    runtime.requestRound();
    const countWhileSubscribed = seen.length;
    stop();
    runtime.chooseService(SERVICE);

    expect(seen).toHaveLength(countWhileSubscribed);
  });
});

describe('a service that throws rather than answering', () => {
  it('records a verification it could not run', async () => {
    const fakes = createFakeServices({ roles: { [LEGIT]: 'legit' } });
    const throwing = {
      ...fakes,
      verification: {
        verify: () => {
          throw new Error('the network exploded');
        },
      },
    };
    const runtime = createRoundRuntime(partsOf(throwing));
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    runtime.verifyAgent(LEGIT);
    await settle();

    const status = runtime.round().agents.find((a) => a.agentId === LEGIT)?.status;
    expect(status).toBe('check-unavailable');
  });

  it('records a payment it could not make', async () => {
    const fakes = createFakeServices({ roles: { [LEGIT]: 'legit' } });
    const throwing = {
      ...fakes,
      payment: {
        pay: () => {
          throw new Error('the network exploded');
        },
        status: () => {
          throw new Error('asking about a payment must not happen in this case');
        },
      },
    };
    const runtime = createRoundRuntime(partsOf(throwing));
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();

    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    expect(runtime.round().orderRef).toBeNull();
    expect(runtime.orders()).toEqual({});
  });
});

describe('what a verification found', () => {
  it('keeps a passed verdict, with its checks', async () => {
    const { runtime } = build();
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();

    const finding = runtime.findings()[LEGIT];
    expect(finding).toMatchObject({ outcome: 'passed', role: 'legit' });
    expect(finding?.outcome === 'passed' && finding.checks.length).toBeGreaterThan(0);
  });

  it('keeps a failed verdict and which check did not hold', async () => {
    const { runtime } = build();
    openRound(runtime, [VILLAIN]);
    runtime.pickAgent(VILLAIN);
    runtime.verifyAgent(VILLAIN);
    await settle();

    const finding = runtime.findings()[VILLAIN];
    expect(finding).toMatchObject({ outcome: 'failed', role: 'villain' });
    expect(finding?.outcome === 'failed' && finding.checks).toContainEqual({
      name: 'hash_matches_on_chain',
      passed: false,
    });
  });

  it('keeps an outage, with its reason and no checks', async () => {
    const { runtime } = build({ roles: { [LEGIT]: 'unreachable' } });
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();

    const finding = runtime.findings()[LEGIT];
    expect(finding?.outcome).toBe('unavailable');
    expect(finding).not.toHaveProperty('checks');
    expect(finding?.outcome === 'unavailable' && finding.reason).not.toBe('');
  });

  it('has nothing for an agent nobody verified', () => {
    const { runtime } = build();
    openRound(runtime);

    expect(runtime.findings()[LEGIT]).toBeUndefined();
  });

  it('keeps only the most recent, when an agent is verified twice', async () => {
    const { runtime } = build({ roles: { [LEGIT]: 'unreachable' } });
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    runtime.verifyAgent(LEGIT);
    await settle();
    expect(runtime.findings()[LEGIT]?.outcome).toBe('unavailable');

    // The same stand-in cannot change its mind, so this proves replacement by
    // the count: one entry for one agent, whatever happened before.
    runtime.verifyAgent(LEGIT);
    await settle();
    expect(Object.keys(runtime.findings())).toEqual([LEGIT]);
  });

  it('keeps each agent its own', async () => {
    const { runtime } = build();
    openRound(runtime, [VILLAIN, LEGIT]);

    runtime.pickAgent(VILLAIN);
    runtime.verifyAgent(VILLAIN);
    await settle();
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();

    expect(runtime.findings()[VILLAIN]).toMatchObject({ role: 'villain' });
    expect(runtime.findings()[LEGIT]).toMatchObject({ role: 'legit' });
  });

  it('starts a new round with nothing found', async () => {
    const { runtime } = build();
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();
    expect(runtime.findings()[LEGIT]).toBeDefined();

    runtime.sendAgentAway(LEGIT);
    runtime.endRound();
    runtime.requestRound();

    expect(runtime.findings()).toEqual({});
  });

  it('lets a watcher read the finding it was just told about', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    const seen: (string | undefined)[] = [];
    runtime.subscribe((notice) => {
      if (notice.kind === 'state-changed') {
        seen.push(runtime.findings()[LEGIT]?.outcome);
      }
    });

    runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();

    // Announced after the write, so a watcher reads the new finding rather
    // than the previous answer.
    expect(seen).toContain('passed');
  });

  it('is not part of the round, the orders or the events', async () => {
    const { runtime, notices } = build();
    openRound(runtime, [VILLAIN]);
    runtime.pickAgent(VILLAIN);
    runtime.verifyAgent(VILLAIN);
    await settle();

    const recorded = JSON.stringify({ round: runtime.round(), orders: runtime.orders(), notices });
    expect(recorded).not.toContain('hash_matches_on_chain');
  });
});

describe('a result the rules refused', () => {
  it('keeps no finding for an agent sent away while its check was running', async () => {
    const gate = createGate();
    const { runtime, notices } = build({}, gate);
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    runtime.verifyAgent(LEGIT);
    // The player dismisses the agent before the answer arrives.
    runtime.sendAgentAway(LEGIT);
    gate.release();
    await settle();

    // The rules refused the late result — the agent is gone.
    expect(
      notices.some(
        (notice) =>
          notice.kind === 'event-rejected' && notice.event.type === 'verification-finished',
      ),
    ).toBe(true);
    // So nothing was kept: the findings never claim what the round denies.
    expect(runtime.findings()[LEGIT]).toBeUndefined();
    expect(runtime.findings()).toEqual({});
  });

  it('keeps no finding for an outage the rules refused either', async () => {
    const gate = createGate();
    const { runtime } = build({ roles: { [LEGIT]: 'unreachable' } }, gate);
    openRound(runtime);
    runtime.pickAgent(LEGIT);

    runtime.verifyAgent(LEGIT);
    runtime.sendAgentAway(LEGIT);
    gate.release();
    await settle();

    expect(runtime.findings()).toEqual({});
  });

  it('every finding belongs to a verification the round accepted', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);
    openRound(runtime, [VILLAIN, LEGIT]);

    // One verification that lands, one that the rules will refuse.
    runtime.pickAgent(VILLAIN);
    runtime.verifyAgent(VILLAIN);
    runtime.sendAgentAway(VILLAIN);
    gate.release();
    await settle();

    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();

    // Only the accepted one is there.
    expect(Object.keys(runtime.findings())).toEqual([LEGIT]);
  });
});

describe('what is in flight', () => {
  it('says a payment is running, without putting it in the game', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);

    expect(runtime.inFlight().verifying).toContain(LEGIT);
    // Not part of the round, and not an event.
    expect(JSON.stringify(runtime.round())).not.toMatch(/verifying.*agent-legit/);

    gate.release();
    await settle();
    expect(runtime.inFlight().verifying).toEqual([]);
  });

  it('names the agent being paid, and nobody once the answer arrives', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);
    openRound(runtime, [VILLAIN, LEGIT]);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();

    expect(runtime.inFlight().paying).toBeNull();

    runtime.payAgent(LEGIT, AMOUNT);

    // The whole point of naming it: one card of three shows PAYING, and the
    // other two are told nothing about it.
    expect(runtime.inFlight().paying).toBe(LEGIT);
    expect(runtime.inFlight().paying).not.toBe(VILLAIN);

    gate.release();
    await settle();
    expect(runtime.inFlight().paying).toBeNull();
  });

  it('still refuses a second payment, whichever agent it names', async () => {
    const gate = createGate();
    const { fakes, runtime } = build({}, gate);
    openRound(runtime, [VILLAIN, LEGIT]);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);

    // Naming the agent licenses nothing. A second payment is refused for the
    // same agent and for a different one, with the same reason as before.
    expect(runtime.payAgent(LEGIT, AMOUNT)).toEqual({
      outcome: 'refused',
      refusal: 'payment-already-running',
    });
    expect(runtime.payAgent(VILLAIN, AMOUNT)).toEqual({
      outcome: 'refused',
      refusal: 'payment-already-running',
    });
    // And what is in flight still names only the first.
    expect(runtime.inFlight().paying).toBe(LEGIT);
    expect(fakes.calls().pay).toBe(1);
  });

  it('tells watchers when it starts waiting, not only when it stops', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();
    gate.release();
    await settle();

    // What the watcher could see each time it was told something changed.
    const seen: (AgentId | null)[] = [];
    runtime.subscribe((notice) => {
      if (notice.kind === 'state-changed') {
        seen.push(runtime.inFlight().paying);
      }
    });

    runtime.payAgent(LEGIT, AMOUNT);

    // A payment starting is announced, and the announcement is not a notice
    // behind: a watcher told about it reads a payment in progress, which is
    // what a spinner needs — and reads *which agent* it is for, which is what
    // lets one card of three show it.
    expect(seen).toContain(LEGIT);
  });

  it('tells watchers when a delivery starts', async () => {
    const gate = createGate();
    const { runtime } = build({}, gate);
    const delivering: (readonly OrderRef[])[] = [];
    runtime.subscribe((notice) => {
      if (notice.kind === 'state-changed') {
        delivering.push(runtime.inFlight().delivering);
      }
    });

    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    // The delivery a payment starts by itself is announced the same way.
    expect(delivering.some((orders) => orders.length > 0)).toBe(true);
  });
});

describe('a payment that comes back pending', () => {
  const PENDS = 'the stand-in was set to leave payments pending';

  /** Pay the legit agent and let the pending answer arrive. */
  async function payAndPend(config: FakeServicesConfig = {}) {
    const built = build({ paymentPends: PENDS, ...config });
    openRound(built.runtime);
    built.runtime.pickAgent(LEGIT);
    built.runtime.verifyAgent(LEGIT);
    await settle();
    built.runtime.payAgent(LEGIT, AMOUNT);
    await settle();
    return built;
  }

  it('announces no failed payment', async () => {
    const { notices } = await payAndPend();

    // The bug this change exists for: a pending payment announced as a failure
    // leaves the player with nothing to show for real money.
    const failures = notices.filter(
      (notice) => notice.kind === 'event-accepted' && notice.event.type === 'payment-failed',
    );
    expect(failures).toEqual([]);
  });

  it('creates no order yet, because nothing is confirmed', async () => {
    const { runtime } = await payAndPend();

    expect(Object.keys(runtime.orders())).toEqual([]);
  });

  it('keeps it as unresolved, with its reference and reason', async () => {
    const { runtime, fakes } = await payAndPend();

    const orders = Object.keys(runtime.unresolved());
    expect(orders).toHaveLength(1);
    const kept = runtime.unresolved()[orders[0] as string];
    expect(kept?.transactionRef).toBe(`tx-for-${orders[0] ?? ''}`);
    expect(kept?.reason).toBe(PENDS);
    expect(fakes.payments()).toHaveLength(1);
  });

  it('records nothing about it as an event', async () => {
    const { notices } = await payAndPend();

    const accepted = notices
      .filter((notice) => notice.kind === 'event-accepted')
      .map((notice) => (notice.kind === 'event-accepted' ? notice.event.type : ''));
    expect(accepted).not.toContain('payment-made');
    expect(accepted).not.toContain('payment-failed');
  });

  it('is not a payment in flight, so the round can pay again', async () => {
    const { runtime } = await payAndPend();

    // If pending held the in-flight slot, a round with one unresolved payment
    // could never pay again.
    expect(runtime.inFlight().paying).toBeNull();
    expect(runtime.payAgent(LEGIT, AMOUNT).outcome).toBe('accepted');
  });
});

describe('an answer that cannot say whether value moved', () => {
  const UNSURE = 'no usable record of that payment';

  /** Pay the legit agent and let an unsure answer arrive. */
  async function payAndNotKnow(config: FakeServicesConfig = {}) {
    const built = build({ paymentUnsure: UNSURE, ...config });
    openRound(built.runtime);
    built.runtime.pickAgent(LEGIT);
    built.runtime.verifyAgent(LEGIT);
    await settle();
    built.runtime.payAgent(LEGIT, AMOUNT);
    await settle();
    return built;
  }

  it('announces no failed payment, because a failure would claim too much', async () => {
    const { notices } = await payAndNotKnow();

    const failures = notices.filter(
      (notice) => notice.kind === 'event-accepted' && notice.event.type === 'payment-failed',
    );
    expect(failures).toEqual([]);
  });

  it('leaves the round unpaid, with no order', async () => {
    const { runtime } = await payAndNotKnow();

    expect(Object.keys(runtime.orders())).toEqual([]);
    expect(runtime.round().orderRef).toBeNull();
  });

  it('keeps it unresolved, as the weaker kind and with no reference', async () => {
    const { runtime } = await payAndNotKnow();

    const orders = Object.keys(runtime.unresolved());
    expect(orders).toHaveLength(1);
    const kept = runtime.unresolved()[orders[0] as string];
    // The distinction the card needs: a pending has a transaction to point at
    // and this does not, which is why they are told apart by `kind` rather than
    // by whether a hash happens to be present.
    expect(kept?.kind).toBe('unsure');
    expect(kept?.transactionRef).toBeNull();
    expect(kept?.reason).toBe(UNSURE);
  });

  it('records nothing about it as an event', async () => {
    const { notices } = await payAndNotKnow();

    const accepted = notices
      .filter((notice) => notice.kind === 'event-accepted')
      .map((notice) => (notice.kind === 'event-accepted' ? notice.event.type : ''));
    expect(accepted).not.toContain('payment-made');
    expect(accepted).not.toContain('payment-failed');
  });

  it('can still be asked about, which is the only move it leaves', async () => {
    const { runtime, fakes } = await payAndNotKnow();
    const order = Object.keys(runtime.unresolved())[0] as string;

    expect(runtime.resolvePayment(toOrderRef(order)).outcome).toBe('accepted');
    await settle();
    // Asking is not paying: exactly one payment was ever made.
    expect(fakes.payments()).toHaveLength(1);
  });

  it('is told apart from a pending payment, which keeps its reference', async () => {
    const { runtime: unsure } = await payAndNotKnow();
    const pendingBuilt = build({ paymentPends: 'not confirmed in time' });
    openRound(pendingBuilt.runtime);
    pendingBuilt.runtime.pickAgent(LEGIT);
    pendingBuilt.runtime.verifyAgent(LEGIT);
    await settle();
    pendingBuilt.runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    const unsureKept = unsure.unresolved()[Object.keys(unsure.unresolved())[0] as string];
    const pendingKept =
      pendingBuilt.runtime.unresolved()[
        Object.keys(pendingBuilt.runtime.unresolved())[0] as string
      ];

    expect(unsureKept?.kind).toBe('unsure');
    expect(pendingKept?.kind).toBe('pending');
    expect(pendingKept?.transactionRef).not.toBeNull();
  });

  it('keeps the known transaction when a pending payment turns unsure', async () => {
    // Asked about a pending payment, the server may lose track of it. The hash
    // we already hold is still the way back to it, so it is not thrown away.
    const built = build({ paymentPends: 'not confirmed in time', pendingResolvesTo: 'unsure' });
    openRound(built.runtime);
    built.runtime.pickAgent(LEGIT);
    built.runtime.verifyAgent(LEGIT);
    await settle();
    built.runtime.payAgent(LEGIT, AMOUNT);
    await settle();
    const order = Object.keys(built.runtime.unresolved())[0] as string;

    built.runtime.resolvePayment(toOrderRef(order));
    await settle();

    const kept = built.runtime.unresolved()[order];
    expect(kept?.kind).toBe('unsure');
    expect(kept?.transactionRef).toBe(`tx-for-${order}`);
  });
});

describe('resolving a pending payment', () => {
  const PENDS = 'not confirmed in time';

  async function pending(config: FakeServicesConfig = {}) {
    const built = build({ paymentPends: PENDS, ...config });
    openRound(built.runtime);
    built.runtime.pickAgent(LEGIT);
    built.runtime.verifyAgent(LEGIT);
    await settle();
    built.runtime.payAgent(LEGIT, AMOUNT);
    await settle();
    const order = Object.keys(built.runtime.unresolved())[0] as OrderRef;
    return { ...built, order };
  }

  it('turns a settled payment into a payment made, with its order', async () => {
    const { runtime, order } = await pending({ pendingResolvesTo: 'paid' });

    expect(runtime.resolvePayment(order).outcome).toBe('accepted');
    await settle();

    // The order it always had, and the amount and service it was asked for.
    expect(Object.keys(runtime.orders())).toEqual([order]);
    expect(runtime.unresolved()[order]).toBeUndefined();
  });

  it('starts the delivery that follows a payment', async () => {
    const { runtime, fakes, order } = await pending({ pendingResolvesTo: 'paid' });

    runtime.resolvePayment(order);
    await settle();

    expect(fakes.calls().collect).toBeGreaterThan(0);
  });

  it('reaches a collected delivery through the resolved path', async () => {
    const { runtime, order } = await pending({ pendingResolvesTo: 'paid' });

    runtime.resolvePayment(order);
    await settle();
    runtime.collectDelivery(order);

    expect(runtime.orders()[order]?.status.kind).toBe('collected');
  });

  it('turns a rejected payment into a failed one, with no order', async () => {
    const { runtime, notices, order } = await pending({ pendingResolvesTo: 'failed' });

    runtime.resolvePayment(order);
    await settle();

    const failed = notices.some(
      (notice) => notice.kind === 'event-accepted' && notice.event.type === 'payment-failed',
    );
    expect(failed).toBe(true);
    expect(Object.keys(runtime.orders())).toEqual([]);
    expect(runtime.unresolved()[order]).toBeUndefined();
  });

  it('leaves one still unknown unresolved, and lets it be asked again', async () => {
    const { runtime, fakes, order } = await pending({ pendingResolvesTo: 'pending' });

    runtime.resolvePayment(order);
    await settle();

    expect(runtime.unresolved()[order]).toBeDefined();
    expect(runtime.resolvePayment(order).outcome).toBe('accepted');
    await settle();
    expect(fakes.calls().status).toBe(2);
  });

  it('asks about the order it was told to', async () => {
    const { runtime, fakes, order } = await pending({ pendingResolvesTo: 'paid' });

    runtime.resolvePayment(order);
    await settle();

    expect(fakes.statuses()).toEqual([order]);
  });

  it('refuses an order with no unresolved payment', () => {
    const { runtime } = build();
    openRound(runtime);

    const result = runtime.resolvePayment(toOrderRef('order-nobody-has'));

    expect(result).toEqual({ outcome: 'refused', refusal: 'nothing-to-resolve' });
  });

  it('refuses an order that was paid normally', async () => {
    const { runtime } = build();
    openRound(runtime);
    runtime.pickAgent(LEGIT);
    runtime.verifyAgent(LEGIT);
    await settle();
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    // Settled, so there is nothing to resolve.
    expect(runtime.resolvePayment(onlyOrder(runtime)).outcome).toBe('refused');
  });

  it('refuses a second resolution while the first is under way', async () => {
    // Held answers: the stand-in waits for a release, so the first resolution
    // is still in flight when the second arrives.
    const gate = createGate();
    const built = build({ paymentPends: PENDS, pendingResolvesTo: 'paid' }, gate);
    openRound(built.runtime);
    built.runtime.pickAgent(LEGIT);
    built.runtime.verifyAgent(LEGIT);
    gate.release();
    await settle();
    built.runtime.payAgent(LEGIT, AMOUNT);
    gate.release();
    await settle();
    const order = Object.keys(built.runtime.unresolved())[0] as OrderRef;

    built.runtime.resolvePayment(order);
    const second = built.runtime.resolvePayment(order);

    expect(second).toEqual({ outcome: 'refused', refusal: 'resolution-already-running' });

    gate.release();
    await settle();
  });

  it('keeps two unresolved orders apart', async () => {
    const { runtime, order } = await pending({ pendingResolvesTo: 'paid' });
    runtime.payAgent(LEGIT, AMOUNT);
    await settle();

    const orders = Object.keys(runtime.unresolved());
    expect(orders).toHaveLength(2);

    runtime.resolvePayment(order);
    await settle();

    // One resolved, the other untouched.
    expect(runtime.unresolved()[order]).toBeUndefined();
    expect(Object.keys(runtime.unresolved())).toHaveLength(1);
  });

  it('still creates the order when the round has ended', async () => {
    const { runtime, order } = await pending({ pendingResolvesTo: 'paid' });

    runtime.endRound();
    runtime.resolvePayment(order);
    await settle();

    // The round and the order book decide independently, which is what lets a
    // payment landing after the round ended still create its order.
    expect(Object.keys(runtime.orders())).toEqual([order]);
  });
});
