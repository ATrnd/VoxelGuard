import { describe, expect, it } from 'vitest';

import { GAME_EVENT_TYPES, ORDER_EVENT_TYPES, ROUND_EVENT_TYPES } from './event';
import { ROUTE } from './round-runtime';

describe('the two event sets partition the vocabulary', () => {
  it('leaves no kind unclaimed', () => {
    GAME_EVENT_TYPES.forEach((kind) => {
      const claimed =
        (ROUND_EVENT_TYPES as readonly string[]).includes(kind) ||
        (ORDER_EVENT_TYPES as readonly string[]).includes(kind);
      expect(claimed, `${kind} is claimed by neither machine`).toBe(true);
    });
  });

  it('gives the payment kinds to both machines', () => {
    (['payment-made', 'payment-failed'] as const).forEach((kind) => {
      expect(ROUND_EVENT_TYPES).toContain(kind);
      expect(ORDER_EVENT_TYPES).toContain(kind);
    });
  });

  it('gives the delivery kinds to the order book alone', () => {
    (
      [
        'delivery-received',
        'delivery-failed',
        'delivery-retry-requested',
        'delivery-collected',
      ] as const
    ).forEach((kind) => {
      expect(ORDER_EVENT_TYPES).toContain(kind);
      expect(ROUND_EVENT_TYPES).not.toContain(kind);
    });
  });
});

describe('every event kind reaches each machine that claims it', () => {
  // The obligation recorded by the orders change: the type split guards the
  // shape of the partition, this proves the routing table agrees with it.
  it('routes exactly according to the two sets, for all fifteen kinds', () => {
    expect(GAME_EVENT_TYPES).toHaveLength(15);

    GAME_EVENT_TYPES.forEach((kind) => {
      expect(ROUTE[kind].round, `${kind} round routing`).toBe(
        (ROUND_EVENT_TYPES as readonly string[]).includes(kind),
      );
      expect(ROUTE[kind].book, `${kind} book routing`).toBe(
        (ORDER_EVENT_TYPES as readonly string[]).includes(kind),
      );
    });
  });

  it('routes every kind somewhere', () => {
    GAME_EVENT_TYPES.forEach((kind) => {
      expect(ROUTE[kind].round || ROUTE[kind].book, `${kind} goes nowhere`).toBe(true);
    });
  });
});
