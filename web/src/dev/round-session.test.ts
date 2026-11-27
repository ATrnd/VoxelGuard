/**
 * The harness's session: that it builds a working runtime, that each cast role
 * turns out to be what it was chosen to be, and that a chosen failure reaches
 * the order.
 */

import { describe, expect, it } from 'vitest';

import { toAmount, toServiceId, type AgentStatus, type OrderRef } from '../game/index';

import {
  castAgentId,
  createRoundSession,
  defaultCast,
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
    // A stranger claims no on-chain record; everyone else claims the token.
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
    expect(session.runtime.inFlight().paying).toBe(true);
    expect(session.runtime.orders()).toEqual({});

    session.release();
    await settle();
    expect(Object.keys(session.runtime.orders())).toHaveLength(1);
  });
});
