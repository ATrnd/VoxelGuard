import { describe, expect, it } from 'vitest';

import { toAgentId } from './agent';
import { GAME_EVENT_TYPES, type GameEvent, type GameEventType } from './event';

const agentId = toAgentId('agent-1');
const round = 1;

/**
 * One event of every kind. The mapped type makes a missing kind a compile
 * error, so this cannot silently fall behind the union.
 */
const SAMPLES: { readonly [K in GameEventType]: Extract<GameEvent, { type: K }> } = {
  'round-requested': { type: 'round-requested', round },
  'service-chosen': { type: 'service-chosen', round, service: 'market data report' },
  'agent-arrived': { type: 'agent-arrived', round, agentId },
  'agent-picked': { type: 'agent-picked', round, agentId },
  'verification-started': { type: 'verification-started', round, agentId },
  'verification-finished': { type: 'verification-finished', round, agentId, outcome: 'passed' },
  'verification-unavailable': {
    type: 'verification-unavailable',
    round,
    agentId,
    reason: 'server down',
  },
  'payment-made': { type: 'payment-made', round, agentId, orderId: 'order-7', amount: '12.500000' },
  'delivery-received': { type: 'delivery-received', round, agentId, deliveryRef: 'delivery-7' },
  'delivery-collected': { type: 'delivery-collected', round, agentId, deliveryRef: 'delivery-7' },
  'agent-sent-away': { type: 'agent-sent-away', round, agentId },
  'round-finished': { type: 'round-finished', round },
};

const ALL_EVENTS: readonly GameEvent[] = Object.values(SAMPLES);

const ROUND_ONLY_KINDS: readonly GameEventType[] = [
  'round-requested',
  'service-chosen',
  'round-finished',
];

describe('the known event kinds', () => {
  it('are exactly the twelve listed', () => {
    expect([...GAME_EVENT_TYPES]).toHaveLength(12);
    expect(Object.keys(SAMPLES).sort()).toEqual([...GAME_EVENT_TYPES].sort());
  });

  it('each say which kind they are', () => {
    GAME_EVENT_TYPES.forEach((kind) => {
      expect(SAMPLES[kind].type).toBe(kind);
    });
  });

  it('include no event meaning an agent left of its own accord', () => {
    const selfDeparture = GAME_EVENT_TYPES.filter((kind) =>
      /wander|left|leave|depart|abandon|auto/i.test(kind),
    );

    expect(selfDeparture).toEqual([]);
    expect(GAME_EVENT_TYPES).toContain('agent-sent-away');
  });

  it('include no age-verification event', () => {
    // Deliberately not /age/i — that matches "agent-arrived".
    expect(GAME_EVENT_TYPES.filter((kind) => /(^|-)age(-|$)/i.test(kind))).toEqual([]);
  });
});

describe('every event is plain, recordable data', () => {
  it('survives a JSON round trip unchanged', () => {
    ALL_EVENTS.forEach((event) => {
      expect(JSON.parse(JSON.stringify(event))).toEqual(event);
    });
  });

  it('carries only primitive values', () => {
    ALL_EVENTS.forEach((event) => {
      Object.values(event).forEach((value) => {
        expect(['string', 'number', 'boolean']).toContain(typeof value);
      });
    });
  });
});

describe('every event says which round it belongs to', () => {
  it('carries the round number', () => {
    ALL_EVENTS.forEach((event) => {
      expect(event.round).toBe(round);
    });
  });
});

describe('events about a particular agent name that agent', () => {
  it('names the agent on agent-related events', () => {
    const agentKinds = GAME_EVENT_TYPES.filter((kind) => !ROUND_ONLY_KINDS.includes(kind));

    expect(agentKinds).toHaveLength(9);
    agentKinds.forEach((kind) => {
      expect(SAMPLES[kind]).toHaveProperty('agentId', agentId);
    });
  });

  it('names no agent on events that concern the round only', () => {
    ROUND_ONLY_KINDS.forEach((kind) => {
      expect('agentId' in SAMPLES[kind]).toBe(false);
    });
  });
});

describe('verification finished', () => {
  it('reports only whether it passed', () => {
    expect(SAMPLES['verification-finished'].outcome).toBe('passed');

    const failed: GameEvent = { type: 'verification-finished', round, agentId, outcome: 'failed' };
    expect(failed).toHaveProperty('outcome', 'failed');
  });

  it('says nothing about the agent"s role', () => {
    const event: Record<string, unknown> = { ...SAMPLES['verification-finished'] };

    expect(Object.keys(event).sort()).toEqual(['agentId', 'outcome', 'round', 'type']);
    expect(event).not.toHaveProperty('role');
    expect(JSON.stringify(event)).not.toMatch(/legit|villain|stranger/);
  });
});

describe('verification unavailable', () => {
  it('names the agent and says why the check could not run', () => {
    const event = SAMPLES['verification-unavailable'];

    expect(event.agentId).toBe(agentId);
    expect(event.reason).toBe('server down');
  });

  it('states no role and no pass-or-fail outcome', () => {
    const event: Record<string, unknown> = { ...SAMPLES['verification-unavailable'] };

    expect(Object.keys(event).sort()).toEqual(['agentId', 'reason', 'round', 'type']);
    expect(event).not.toHaveProperty('role');
    expect(event).not.toHaveProperty('outcome');
    expect(JSON.stringify(event)).not.toMatch(/legit|villain|stranger|passed|failed/);
  });

  it('is a different kind of event from a verification finishing', () => {
    expect(SAMPLES['verification-unavailable'].type).not.toBe(
      SAMPLES['verification-finished'].type,
    );
    expect(GAME_EVENT_TYPES).toContain('verification-unavailable');
    expect(GAME_EVENT_TYPES).toContain('verification-finished');
  });
});

describe('payment and delivery carry plain details only', () => {
  it('records a payment as an order reference and an amount in text', () => {
    const payment = SAMPLES['payment-made'];

    expect(typeof payment.orderId).toBe('string');
    expect(typeof payment.amount).toBe('string');
  });

  it('refers to a delivery without describing its contents', () => {
    const received = SAMPLES['delivery-received'];

    expect(typeof received.deliveryRef).toBe('string');
    expect(Object.keys(received).sort()).toEqual(['agentId', 'deliveryRef', 'round', 'type']);
  });
});
