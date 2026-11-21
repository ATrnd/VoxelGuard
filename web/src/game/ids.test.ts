import { describe, expect, it } from 'vitest';

import { toAgentId } from './agent';
import type { GameEvent } from './event';
import { toAmount, toOrderRef, toServiceId } from './ids';

describe('branded identifiers', () => {
  it('stay plain strings at runtime', () => {
    expect(toServiceId('market-data')).toBe('market-data');
    expect(toOrderRef('order-7')).toBe('order-7');
    expect(toAmount('12.500000')).toBe('12.500000');
    expect(typeof toOrderRef('order-7')).toBe('string');
  });

  it('flow into the plain-text fields of existing events without conversion', () => {
    // The point of this test is that it compiles: a branded value is
    // assignable to a plain `string` field, so the archived event types need
    // no edit to accept these identifiers.
    const chosen: GameEvent = {
      type: 'service-chosen',
      round: 1,
      service: toServiceId('market-data'),
    };
    const paid: GameEvent = {
      type: 'payment-made',
      round: 1,
      agentId: toAgentId('agent-1'),
      orderId: toOrderRef('order-7'),
      amount: toAmount('12.500000'),
    };

    expect(chosen).toHaveProperty('service', 'market-data');
    expect(paid).toHaveProperty('orderId', 'order-7');
    expect(paid).toHaveProperty('amount', '12.500000');
  });

  it('survive a JSON round trip as the plain text they are', () => {
    const paid: GameEvent = {
      type: 'payment-made',
      round: 1,
      agentId: toAgentId('agent-1'),
      orderId: toOrderRef('order-7'),
      amount: toAmount('12.500000'),
    };

    expect(JSON.parse(JSON.stringify(paid))).toEqual(paid);
  });
});
