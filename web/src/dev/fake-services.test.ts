import { describe, expect, it } from 'vitest';

import { toAgentId, toAgentTokenId, toAmount, toOrderRef, UNESTABLISHED_ROLE } from '../game/index';
import type { Agent, LegitAgent } from '../game/index';
import { createFakeServices, createGate } from './fake-services';

const A = toAgentId('agent-a');

function anAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: A,
    displayName: 'Marketa',
    claimedService: 'market data report',
    claimedTokenId: toAgentTokenId('1309'),
    roleKnowledge: UNESTABLISHED_ROLE,
    ...overrides,
  };
}

/** A legit agent, for the payment port, which accepts no other kind. */
function aLegitAgent(): LegitAgent {
  return {
    ...anAgent(),
    roleKnowledge: { kind: 'established', role: 'legit' },
  };
}

describe('each agent behaves one way, every time', () => {
  it('passes a legit agent', async () => {
    const fakes = createFakeServices({ roles: { [A]: 'legit' } });

    await expect(fakes.verification.verify(anAgent())).resolves.toEqual({
      outcome: 'passed',
      role: 'legit',
    });
  });

  it('fails a villain as villain', async () => {
    const fakes = createFakeServices({ roles: { [A]: 'villain' } });

    await expect(fakes.verification.verify(anAgent())).resolves.toEqual({
      outcome: 'failed',
      role: 'villain',
    });
  });

  it('answers unavailable for an unreachable service, revealing no role', async () => {
    const fakes = createFakeServices({ roles: { [A]: 'unreachable' } });

    const result = await fakes.verification.verify(anAgent());

    expect(result.outcome).toBe('unavailable');
    expect(result).not.toHaveProperty('role');
  });

  it('answers identically from two identically configured stand-ins', async () => {
    const config = { roles: { [A]: 'villain' } } as const;

    const first = await createFakeServices(config).verification.verify(anAgent());
    const second = await createFakeServices(config).verification.verify(anAgent());

    expect(first).toEqual(second);
  });
});

describe('an agent with no on-chain record is a stranger', () => {
  it('fails revealing stranger when the claimed token is absent', async () => {
    const fakes = createFakeServices();

    await expect(fakes.verification.verify(anAgent({ claimedTokenId: null }))).resolves.toEqual({
      outcome: 'failed',
      role: 'stranger',
    });
  });

  it('lets the missing record outrank a legit configuration', async () => {
    // The obligation recorded by the service interfaces change: no type can
    // enforce this, so the implementation owns the test.
    const fakes = createFakeServices({ roles: { [A]: 'legit' } });

    const result = await fakes.verification.verify(anAgent({ claimedTokenId: null }));

    expect(result).toEqual({ outcome: 'failed', role: 'stranger' });
  });
});

describe('payments and deliveries can be made to fail', () => {
  it('reports a payment failure with a reason and no receipt', async () => {
    const fakes = createFakeServices({ paymentFails: 'insufficient funds' });

    const result = await fakes.payment.pay(toOrderRef('order-1'), aLegitAgent(), toAmount('12.5'));

    expect(result).toEqual({ outcome: 'failed', reason: 'insufficient funds' });
    expect(result).not.toHaveProperty('transactionRef');
  });

  it('reports a delivery failure with a reason and no delivery', async () => {
    const fakes = createFakeServices({ deliveryFails: 'report not ready' });

    const result = await fakes.delivery.collect(toOrderRef('order-1'));

    expect(result).toEqual({ outcome: 'failed', reason: 'report not ready' });
    expect(result).not.toHaveProperty('delivery');
  });

  it('succeeds on the second attempt when set to fail once', async () => {
    const fakes = createFakeServices({ deliveryFailsOnce: 'not ready yet' });
    const order = toOrderRef('order-1');

    const first = await fakes.delivery.collect(order);
    const second = await fakes.delivery.collect(order);

    expect(first.outcome).toBe('failed');
    expect(second.outcome).toBe('delivered');
  });

  it('records what each payment was asked to do', async () => {
    const fakes = createFakeServices();
    const amount = toAmount('12.500000');

    await fakes.payment.pay(toOrderRef('order-1'), aLegitAgent(), amount);

    expect(fakes.payments()).toEqual([{ order: 'order-1', agentId: A, amount }]);
  });
});

describe('waiting is simulated without really waiting', () => {
  it('holds an answer until it is released, then answers at once', async () => {
    const gate = createGate();
    const fakes = createFakeServices({ roles: { [A]: 'legit' } }, gate);

    let answered = false;
    const pending = fakes.verification.verify(anAgent()).then((result) => {
      answered = true;
      return result;
    });

    // Nothing has answered: the gate is holding it, and no time has passed.
    await Promise.resolve();
    expect(answered).toBe(false);
    expect(fakes.calls().verify).toBe(1);

    gate.release();

    await expect(pending).resolves.toEqual({ outcome: 'passed', role: 'legit' });
    expect(answered).toBe(true);
  });
});
