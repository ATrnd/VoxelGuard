/**
 * The harness's session: that it builds a working runtime, that each cast role
 * turns out to be what it was chosen to be, and that a chosen failure reaches
 * the order.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { toAmount, toServiceId, type AgentStatus, type OrderRef } from '../game/index';

import {
  castAgentId,
  createRoundSession,
  defaultCast,
  ImpossibleCast,
  payAmountFor,
  type Cast,
  type CastRole,
  type RoundSession,
} from './round-session';

const SERVICE = toServiceId('market-data');
const AMOUNT = toAmount('12.500000');

/** Let every pending microtask settle. No timers, so this is instant. */
async function settle(): Promise<void> {
  for (let i = 0; i < 25; i += 1) {
    await Promise.resolve();
  }
}

function sessionWith(overrides: Partial<Cast> = {}): RoundSession {
  return createRoundSession({ ...defaultCast(), ...overrides });
}

/**
 * A session whose only cast member is this role, arrived and picked.
 *
 * Picking is part of opening because the rules place verification at a later
 * step than picking: verifying an agent that has only arrived is refused as out
 * of order, which is a rule, not a quirk of the stand-ins.
 */
function openRoundWith(role: CastRole, overrides: Partial<Cast> = {}): RoundSession {
  const session = sessionWith({
    members: [{ agentId: castAgentId(role), role }],
    ...overrides,
  });
  session.runtime.requestRound();
  session.runtime.chooseService(SERVICE);
  session.arrivals.forEach((agent) => session.runtime.agentArrives(agent));
  session.runtime.pickAgent(castAgentId(role));
  return session;
}

function statusOf(session: RoundSession, role: CastRole): AgentStatus | undefined {
  return session.runtime.round().agents.find((agent) => agent.agentId === castAgentId(role))
    ?.status;
}

describe('what the real server is told about each agent', () => {
  /**
   * The bug this exists to prevent: the cast once gave every non-stranger the
   * legit agent's token address, so against the real server the villain
   * verified as legit. No stand-in can show that — the stand-in answers from
   * its role, while the real server answers from the claimed token.
   */
  const TOKENS: readonly { readonly role: CastRole; readonly claimed: string | null }[] = [
    { role: 'legit', claimed: 'JyP9USAPxy4jtXQMrtKT9' },
    { role: 'villain', claimed: 'JyP9XjhfyVMA6MyyU4S8Y' },
    { role: 'stranger', claimed: null },
    // An outage cannot be staged by a token, and claiming nothing would make
    // the stand-in call it a stranger — so it claims an address the registry
    // cannot make sense of, which reads as the check not having been run.
    { role: 'outage', claimed: 'JyP9ZZZZZZZZZZZZZZZZZ' },
  ];

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Capture the bodies the real verification port posts. */
  function captureSent(): string[] {
    const sent: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      sent.push(typeof init.body === 'string' ? init.body : '');
      return Promise.resolve(
        new Response(JSON.stringify({ outcome: 'unavailable', reason: 'stubbed' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    });
    return sent;
  }

  TOKENS.forEach(({ role, claimed }) => {
    it(`sends ${role}'s own token (${claimed ?? 'none'})`, async () => {
      const sent = captureSent();
      const session = sessionWith({
        members: [{ agentId: castAgentId(role), role }],
        realVerification: true,
      });
      session.runtime.requestRound();
      session.runtime.chooseService(SERVICE);
      session.arrivals.forEach((agent) => session.runtime.agentArrives(agent));
      session.runtime.pickAgent(castAgentId(role));

      session.runtime.verifyAgent(castAgentId(role));
      await settle();

      expect(sent).toHaveLength(1);
      expect(JSON.parse(sent[0] ?? '{}') as unknown).toEqual({ claimedToken: claimed });
    });
  });

  it('never sends one agent another agent’s token', async () => {
    const sent = captureSent();
    const session = sessionWith({
      members: [
        { agentId: castAgentId('legit'), role: 'legit' },
        { agentId: castAgentId('villain'), role: 'villain' },
      ],
      realVerification: true,
    });
    session.runtime.requestRound();
    session.runtime.chooseService(SERVICE);
    session.arrivals.forEach((agent) => session.runtime.agentArrives(agent));

    session.runtime.pickAgent(castAgentId('villain'));
    session.runtime.verifyAgent(castAgentId('villain'));
    await settle();

    // The villain's own token, not the legit agent's — the exact bug.
    expect(JSON.parse(sent[0] ?? '{}') as unknown).toEqual({
      claimedToken: 'JyP9XjhfyVMA6MyyU4S8Y',
    });
  });

  it('asks nothing of the server when the stand-in is chosen', async () => {
    const sent = captureSent();
    const session = openRoundWith('villain');

    session.runtime.verifyAgent(castAgentId('villain'));
    await settle();

    expect(sent).toEqual([]);
  });
});

describe('a session builds a working runtime', () => {
  it('accepts a requested round', () => {
    const session = sessionWith();

    expect(session.runtime.requestRound()).toEqual({ outcome: 'accepted' });
    expect(session.runtime.round().round).toBe(1);
    expect(session.runtime.round().phase).toBe('choose-service');
  });

  it('hands over the agents its cast names, and nobody arrives alone', () => {
    const session = sessionWith({
      members: [
        { agentId: castAgentId('legit'), role: 'legit' },
        { agentId: castAgentId('stranger'), role: 'stranger' },
      ],
    });

    expect(session.arrivals.map((agent) => agent.id)).toEqual(['agent-legit', 'agent-stranger']);
    // Each claims its own token; a stranger claims no on-chain record at all.
    expect(session.arrivals[0]?.claimedTokenId).toBe('JyP9USAPxy4jtXQMrtKT9');
    expect(session.arrivals[1]?.claimedTokenId).toBeNull();

    session.runtime.requestRound();
    expect(session.runtime.round().agents).toEqual([]);
  });
});

describe('each role turns out to be what it was chosen to be', () => {
  const expected: readonly { readonly role: CastRole; readonly status: AgentStatus }[] = [
    { role: 'legit', status: 'verified-passed' },
    { role: 'villain', status: 'verified-failed' },
    { role: 'stranger', status: 'verified-failed' },
    { role: 'outage', status: 'check-unavailable' },
  ];

  expected.forEach(({ role, status }) => {
    it(`verifies ${role} as ${status}`, async () => {
      const session = openRoundWith(role);

      session.runtime.verifyAgent(castAgentId(role));
      await settle();

      expect(statusOf(session, role)).toBe(status);
    });
  });
});

describe('a chosen failure reaches the order', () => {
  it('fails the payment, leaving nothing paid', async () => {
    const session = openRoundWith('legit', { paymentFails: true });
    const legit = castAgentId('legit');

    session.runtime.verifyAgent(legit);
    await settle();
    session.runtime.payAgent(legit, AMOUNT);
    await settle();

    expect(session.runtime.orders()).toEqual({});
    expect(statusOf(session, 'legit')).toBe('verified-passed');
  });

  it('fails the delivery, leaving the order paid and saying why', async () => {
    const session = openRoundWith('legit', { deliveryFails: true });
    const legit = castAgentId('legit');

    session.runtime.verifyAgent(legit);
    await settle();
    session.runtime.payAgent(legit, AMOUNT);
    await settle();

    const refs = Object.keys(session.runtime.orders());
    expect(refs).toHaveLength(1);
    const order = session.runtime.orders()[refs[0] as OrderRef];
    expect(order?.status).toEqual({
      kind: 'delivery-failed',
      reason: 'the stand-in was set to fail deliveries',
    });
  });
});

describe('answers are instant unless they are held', () => {
  it('answers without anything being released', async () => {
    const session = openRoundWith('legit');

    session.runtime.verifyAgent(castAgentId('legit'));
    await settle();

    expect(statusOf(session, 'legit')).toBe('verified-passed');
    expect(session.runtime.inFlight().verifying).toEqual([]);
  });

  it('holds an answer until released, then holds the next one too', async () => {
    const session = openRoundWith('legit', { holdAnswers: true });
    const legit = castAgentId('legit');

    session.runtime.verifyAgent(legit);
    await settle();
    expect(session.runtime.inFlight().verifying).toEqual([legit]);
    expect(statusOf(session, 'legit')).toBe('verifying');

    session.release();
    await settle();
    expect(statusOf(session, 'legit')).toBe('verified-passed');

    // The payment is asked for after that release, so it waits in its turn.
    session.runtime.payAgent(legit, AMOUNT);
    await settle();
    expect(session.runtime.inFlight().paying).toBe(legit);
    expect(session.runtime.orders()).toEqual({});

    session.release();
    await settle();
    expect(Object.keys(session.runtime.orders())).toHaveLength(1);
  });
});

describe('paying for real', () => {
  it('uses the stand-in by default, so nothing spends by accident', () => {
    // The default cast is what the standard tests and an offline machine get.
    expect(defaultCast().realPayment).toBe(false);
    expect(defaultCast().realVerification).toBe(false);
  });

  it('refuses real payment with stand-in verification', () => {
    // The server establishes the verdict again before it pays, so paying for
    // real while verifying against a stand-in would mean the round and the
    // money disagreed about who the agent is.
    expect(() => sessionWith({ realPayment: true, realVerification: false })).toThrow(
      ImpossibleCast,
    );
  });

  it('says why it refused, in words a person can act on', () => {
    expect(() => sessionWith({ realPayment: true, realVerification: false })).toThrow(
      /requires verifying for real/,
    );
  });

  it('allows real payment alongside real verification', () => {
    expect(() => sessionWith({ realPayment: true, realVerification: true })).not.toThrow();
  });

  it('allows real verification on its own, as before', () => {
    // The combination the harness has had all along must keep working.
    expect(() => sessionWith({ realVerification: true, realPayment: false })).not.toThrow();
  });

  it('asks the server to pay, sending no payee, account or key', async () => {
    const sent: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        const asked = typeof init?.body === 'string' ? init.body : '';
        sent.push(asked);
        // Shaped like the server's answers: a verdict, then an outcome.
        const body = asked.includes('amountAtomic')
          ? { outcome: 'paid', transaction: 'a'.repeat(64) }
          : { outcome: 'passed', role: 'legit', checks: [], issues: [] };
        return Promise.resolve(
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        );
      }),
    );

    const session = sessionWith({
      members: [{ agentId: castAgentId('legit'), role: 'legit' }],
      realVerification: true,
      realPayment: true,
    });
    session.runtime.requestRound();
    session.runtime.chooseService(SERVICE);
    session.arrivals.forEach((agent) => session.runtime.agentArrives(agent));
    session.runtime.pickAgent(castAgentId('legit'));
    session.runtime.verifyAgent(castAgentId('legit'));
    await settle();
    session.runtime.payAgent(castAgentId('legit'), toAmount('250000'));
    await settle();

    const paying = sent.find((body) => body.includes('amountAtomic'));
    expect(paying).toBeDefined();

    const body = JSON.parse(paying ?? '{}') as Record<string, unknown>;
    // The server decides the payee, the accounts and the keys; the request
    // carries none of them, and /pay rejects one that tries.
    expect(Object.keys(body).sort()).toEqual(['amountAtomic', 'claimedToken', 'order']);
  });

  it('stands payment in when the switch is off, even against the real server', async () => {
    const sent: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        sent.push(typeof init?.body === 'string' ? init.body : '');
        return Promise.resolve(
          new Response(
            JSON.stringify({ outcome: 'passed', role: 'legit', checks: [], issues: [] }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          ),
        );
      }),
    );

    const session = openRoundWith('legit', { realVerification: true, realPayment: false });
    session.runtime.verifyAgent(castAgentId('legit'));
    await settle();
    session.runtime.payAgent(castAgentId('legit'), AMOUNT);
    await settle();

    // Verification went out; the payment did not. Nothing was spent.
    expect(sent.some((body) => body.includes('claimedToken'))).toBe(true);
    expect(sent.some((body) => body.includes('amountAtomic'))).toBe(false);
  });
});

describe('what the pay control offers', () => {
  it('offers atomic units for a real payment, never a decimal', () => {
    const offered = payAmountFor({ ...defaultCast(), realVerification: true, realPayment: true });

    // Digits only. This is the bug the first browser payment hit: the page
    // sent 12.500000 and /pay refused it before anything was signed.
    expect(offered.amount).toMatch(/^\d+$/);
    expect(offered.amount).not.toContain('.');
  });

  it('offers the server’s price, 0.25 EUDemo in the smallest unit', () => {
    const offered = payAmountFor({ ...defaultCast(), realVerification: true, realPayment: true });

    // Must match server/src/price.ts. Nothing can share the constant, so the
    // server refuses a mismatch loudly rather than preferring a side.
    expect(offered.amount).toBe('250000');
  });

  it('labels it the way a person reads it', () => {
    const offered = payAmountFor({ ...defaultCast(), realVerification: true, realPayment: true });

    expect(offered.label).toBe('0.25 EUDemo');
  });

  it('keeps the harness’s arbitrary amount for the stand-in', () => {
    const offered = payAmountFor(defaultCast());

    // An amount, not a price: pricing is not a decided thing in the game.
    expect(offered.amount).toBe('12.500000');
    expect(offered.label).toBe('12.500000');
  });

  it('never sends a decimal amount down the real payment path', async () => {
    const sent: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        const asked = typeof init?.body === 'string' ? init.body : '';
        sent.push(asked);
        const body = asked.includes('amountAtomic')
          ? { outcome: 'paid', transaction: 'a'.repeat(64) }
          : { outcome: 'passed', role: 'legit', checks: [], issues: [] };
        return Promise.resolve(
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        );
      }),
    );

    const cast: Cast = { ...defaultCast(), realVerification: true, realPayment: true };
    const session = createRoundSession(cast);
    session.runtime.requestRound();
    session.runtime.chooseService(SERVICE);
    session.arrivals.forEach((agent) => session.runtime.agentArrives(agent));
    session.runtime.pickAgent(castAgentId('legit'));
    session.runtime.verifyAgent(castAgentId('legit'));
    await settle();
    // Exactly what the page does, through the same helper.
    session.runtime.payAgent(castAgentId('legit'), payAmountFor(cast).amount);
    await settle();

    const paying = sent.find((body) => body.includes('amountAtomic'));
    expect(paying).toBeDefined();

    const body = JSON.parse(paying ?? '{}') as { readonly amountAtomic: string };
    // The shape /pay accepts: a whole number of the smallest unit.
    expect(body.amountAtomic).toMatch(/^\d{1,20}$/);
    expect(body.amountAtomic).toBe('250000');
  });
});

describe('collecting for real', () => {
  it('is off by default, so a round still plays with no server running', () => {
    expect(defaultCast().realDelivery).toBe(false);
  });

  it('is refused without real payment: there would be nothing to collect', () => {
    // The server can only deliver an order it bought. Collecting for real
    // after a stood-in payment would ask about an order it has never heard of
    // and fail every time, which is a confusing way to show a mistake.
    expect(() =>
      sessionWith({ realDelivery: true, realPayment: false, realVerification: true }),
    ).toThrow(ImpossibleCast);
  });

  it('says why it is refused, naming what it needs', () => {
    expect(() =>
      sessionWith({ realDelivery: true, realPayment: false, realVerification: true }),
    ).toThrow(/paying for real/);
  });

  it('is allowed once payment and verification are both real', () => {
    expect(() =>
      sessionWith({ realDelivery: true, realPayment: true, realVerification: true }),
    ).not.toThrow();
  });

  it('leaves paying for real on its own, with delivery still stood in', () => {
    expect(() =>
      sessionWith({ realPayment: true, realVerification: true, realDelivery: false }),
    ).not.toThrow();
  });

  it('plays a whole round against the stand-in with nothing real switched on', async () => {
    // The offline guarantee. No server, no network, and the round still ends
    // in a delivery — which is what keeps the standard tests meaningful.
    const session = openRoundWith('legit');
    session.runtime.verifyAgent(castAgentId('legit'));
    await settle();
    session.runtime.payAgent(castAgentId('legit'), AMOUNT);
    await settle();

    const orders = Object.values(session.runtime.orders());
    expect(orders).toHaveLength(1);
    expect(orders[0]?.status.kind).toBe('delivered');
  });

  it('stands in a delivery the page can still reach', async () => {
    const session = openRoundWith('legit');
    session.runtime.verifyAgent(castAgentId('legit'));
    await settle();
    session.runtime.payAgent(castAgentId('legit'), AMOUNT);
    await settle();

    const [ref] = Object.keys(session.runtime.orders()) as OrderRef[];
    if (ref === undefined) {
      throw new Error('expected an order');
    }

    // Whoever answered, a delivered order has a delivery with both handles —
    // so the page's controls work against the stand-in too.
    const delivery = session.runtime.deliveries()[ref];
    expect(delivery?.viewHandle).toBeTruthy();
    expect(delivery?.downloadHandle).toBeTruthy();
  });
});
