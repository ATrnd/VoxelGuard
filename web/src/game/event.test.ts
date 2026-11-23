import { describe, expect, it } from 'vitest';

import { toAgentId } from './agent';
import { toAmount, toOrderRef, toServiceId } from './ids';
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
  'payment-made': {
    type: 'payment-made',
    round,
    agentId,
    orderRef: toOrderRef('order-7'),
    service: toServiceId('market-data'),
    amount: toAmount('12.500000'),
    receiptRef: 'tx-abc123',
  },
  'payment-failed': { type: 'payment-failed', round, agentId, reason: 'insufficient funds' },
  'delivery-received': {
    type: 'delivery-received',
    round,
    orderRef: toOrderRef('order-7'),
    deliveryRef: 'delivery-7',
  },
  'delivery-failed': {
    type: 'delivery-failed',
    round,
    orderRef: toOrderRef('order-7'),
    reason: 'report not ready',
  },
  'delivery-retry-requested': {
    type: 'delivery-retry-requested',
    round,
    orderRef: toOrderRef('order-7'),
  },
  'delivery-collected': { type: 'delivery-collected', round, orderRef: toOrderRef('order-7') },
  'agent-sent-away': { type: 'agent-sent-away', round, agentId },
  'round-finished': { type: 'round-finished', round },
};

const ALL_EVENTS: readonly GameEvent[] = Object.values(SAMPLES);

/** Kinds that name no agent: the round-only ones plus the order-bearing ones. */
const AGENTLESS_KINDS: readonly GameEventType[] = [
  'round-requested',
  'service-chosen',
  'round-finished',
  'delivery-received',
  'delivery-failed',
  'delivery-retry-requested',
  'delivery-collected',
];

describe('the known event kinds', () => {
  it('are exactly the fifteen listed', () => {
    expect([...GAME_EVENT_TYPES]).toHaveLength(15);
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
    const agentKinds = GAME_EVENT_TYPES.filter((kind) => !AGENTLESS_KINDS.includes(kind));

    expect(agentKinds).toHaveLength(8);
    agentKinds.forEach((kind) => {
      expect(SAMPLES[kind]).toHaveProperty('agentId', agentId);
    });
  });

  it('names no agent on events that concern the round or an order only', () => {
    AGENTLESS_KINDS.forEach((kind) => {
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

describe('the three order-related events', () => {
  it('records a failed payment with no order reference and no receipt', () => {
    const event: Record<string, unknown> = { ...SAMPLES['payment-failed'] };

    expect(Object.keys(event).sort()).toEqual(['agentId', 'reason', 'round', 'type']);
    expect(event).not.toHaveProperty('orderRef');
    expect(event).not.toHaveProperty('receiptRef');
    expect(event).not.toHaveProperty('amount');
  });

  it('records a failed delivery naming its order and its reason', () => {
    const event = SAMPLES['delivery-failed'];

    expect(event.orderRef).toBe('order-7');
    expect(event.reason).toBe('report not ready');
  });

  it('keeps a failed delivery a different kind from one arriving', () => {
    expect(SAMPLES['delivery-failed'].type).not.toBe(SAMPLES['delivery-received'].type);
    expect(GAME_EVENT_TYPES).toContain('delivery-failed');
    expect(GAME_EVENT_TYPES).toContain('delivery-received');
  });

  it('records a retry request with no amount and no receipt, because it is free', () => {
    const event: Record<string, unknown> = { ...SAMPLES['delivery-retry-requested'] };

    expect(Object.keys(event).sort()).toEqual(['orderRef', 'round', 'type']);
    expect(event).not.toHaveProperty('amount');
    expect(event).not.toHaveProperty('receiptRef');
  });

  it('names an order rather than an agent on every delivery event', () => {
    (
      [
        'delivery-received',
        'delivery-failed',
        'delivery-retry-requested',
        'delivery-collected',
      ] as const
    ).forEach((kind) => {
      expect(SAMPLES[kind]).toHaveProperty('orderRef', 'order-7');
      expect('agentId' in SAMPLES[kind]).toBe(false);
    });
  });
});

describe('payment and delivery carry plain details only', () => {
  it('records a payment as an order reference and an amount in text', () => {
    const payment = SAMPLES['payment-made'];

    expect(typeof payment.orderRef).toBe('string');
    expect(typeof payment.amount).toBe('string');
  });

  it('refers to a delivery without describing its contents', () => {
    const received = SAMPLES['delivery-received'];

    expect(typeof received.deliveryRef).toBe('string');
    expect(Object.keys(received).sort()).toEqual(['deliveryRef', 'orderRef', 'round', 'type']);
  });
});
