/**
 * The mapping from the runtime's readable state onto a card's payment row.
 *
 * Tested directly rather than only through the flow, because this is the piece
 * that would otherwise have lived in `game-page.ts` — where both of
 * `agent-card`'s by-hand bugs hid, for want of anywhere to assert it.
 */

import { describe, expect, it } from 'vitest';

import {
  toAgentId,
  toAmount,
  toOrderRef,
  toServiceId,
  type Order,
  type OrderBook,
  type OrderStatus,
  type UnresolvedPayments,
} from '../game/index';

import { cardPaymentOf, type PaymentSnapshot } from './agent-card-payment';

const LEGIT = toAgentId('agent-legit');
const OTHER = toAgentId('agent-villain');
const SERVICE = toServiceId('market-data');
const AMOUNT = toAmount('0.250000');
const ORDER = toOrderRef('ord-20261206-120000-abcdefghij');
const TX = '53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7';

function order(overrides: Partial<Order> = {}): Order {
  return {
    orderRef: ORDER,
    agentId: LEGIT,
    service: SERVICE,
    round: 1,
    amount: AMOUNT,
    receiptRef: TX,
    status: { kind: 'paid' },
    ...overrides,
  };
}

function book(...orders: readonly Order[]): OrderBook {
  return Object.fromEntries(orders.map((each) => [each.orderRef, each]));
}

function snapshot(overrides: Partial<PaymentSnapshot> = {}): PaymentSnapshot {
  return { paying: null, orders: {}, unresolved: {}, ...overrides };
}

describe('no payment at all', () => {
  it('puts the card on no payment row', () => {
    expect(cardPaymentOf(snapshot(), LEGIT)).toBeNull();
  });
});

describe('a payment running', () => {
  it('names only the agent the runtime named', () => {
    const given = snapshot({ paying: LEGIT });

    expect(cardPaymentOf(given, LEGIT)?.phase).toBe('paying');
    // The whole reason `InFlight.paying` stopped being a boolean: two other
    // cards must learn nothing from this one being paid.
    expect(cardPaymentOf(given, OTHER)).toBeNull();
  });

  it('carries no transaction yet, because there is no answer yet', () => {
    expect(cardPaymentOf(snapshot({ paying: LEGIT }), LEGIT)?.transaction).toBeNull();
  });

  it('outranks everything else, so a retry never shows a stale row', () => {
    // Paying again after a pending answer: the running payment is the newest
    // thing that is true about this agent.
    const given = snapshot({
      paying: LEGIT,
      unresolved: {
        [ORDER]: {
          kind: 'pending',
          transactionRef: TX,
          reason: 'not confirmed in time',
          agentId: LEGIT,
          service: SERVICE,
          amount: AMOUNT,
          round: 1,
        },
      },
    });

    expect(cardPaymentOf(given, LEGIT)?.phase).toBe('paying');
  });
});

describe('a confirmed payment', () => {
  const cases: readonly (readonly [OrderStatus, string])[] = [
    [{ kind: 'paid' }, 'paid-delivering'],
    [{ kind: 'delivery-failed', reason: 'report not ready' }, 'paid-delivery-failed'],
    [{ kind: 'delivered', deliveryRef: ORDER }, 'paid-delivered'],
    [{ kind: 'collected', deliveryRef: ORDER }, 'paid-delivered'],
  ];

  it.each(cases)('maps %j onto %s', (status, phase) => {
    const given = snapshot({ orders: book(order({ status })) });

    expect(cardPaymentOf(given, LEGIT)?.phase).toBe(phase);
  });

  it('carries the payment’s transaction, for the explorer link', () => {
    const given = snapshot({ orders: book(order()) });

    expect(cardPaymentOf(given, LEGIT)?.transaction).toBe(TX);
    expect(cardPaymentOf(given, LEGIT)?.order).toBe(ORDER);
  });

  it('says nothing about an agent that was not paid', () => {
    const given = snapshot({ orders: book(order()) });

    expect(cardPaymentOf(given, OTHER)).toBeNull();
  });

  it('takes the newest round’s order when an agent has more than one', () => {
    // One payment per round caps this at one per round, not one per agent — so
    // a second round's order must not be decided by key order.
    const older = order({ orderRef: toOrderRef('ord-20261205-120000-aaaaaaaaaa'), round: 1 });
    const newer = order({
      orderRef: toOrderRef('ord-20261206-120000-bbbbbbbbbb'),
      round: 2,
      status: { kind: 'delivered', deliveryRef: 'd' },
    });

    expect(cardPaymentOf(snapshot({ orders: book(older, newer) }), LEGIT)?.order).toBe(
      newer.orderRef,
    );
    // And the same answer whichever way round the book happens to list them.
    expect(cardPaymentOf(snapshot({ orders: book(newer, older) }), LEGIT)?.order).toBe(
      newer.orderRef,
    );
  });

  it('beats an unresolved payment, because the chain confirmed this one', () => {
    const given = snapshot({
      orders: book(order()),
      unresolved: {
        'ord-older': {
          kind: 'pending',
          transactionRef: TX,
          reason: 'not confirmed in time',
          agentId: LEGIT,
          service: SERVICE,
          amount: AMOUNT,
          round: 1,
        },
      },
    });

    expect(cardPaymentOf(given, LEGIT)?.phase).toBe('paid-delivering');
  });
});

describe('an unresolved payment', () => {
  function unresolved(
    kind: 'pending' | 'unsure',
    transactionRef: string | null,
  ): UnresolvedPayments {
    return {
      [ORDER]: {
        kind,
        transactionRef,
        reason: 'not confirmed in time',
        agentId: LEGIT,
        service: SERVICE,
        amount: AMOUNT,
        round: 1,
      },
    };
  }

  it('is pending when that is what it says', () => {
    const got = cardPaymentOf(snapshot({ unresolved: unresolved('pending', TX) }), LEGIT);

    expect(got?.phase).toBe('payment-pending');
    expect(got?.transaction).toBe(TX);
    expect(got?.reason).toBe('not confirmed in time');
    expect(got?.order).toBe(ORDER);
  });

  it('is unsure when that is what it says', () => {
    const got = cardPaymentOf(snapshot({ unresolved: unresolved('unsure', null) }), LEGIT);

    expect(got?.phase).toBe('payment-unsure');
    expect(got?.transaction).toBeNull();
  });

  it('reads the kind, not whether a transaction happens to be there', () => {
    // An unsure payment can carry a transaction — a pending one asked about
    // again, which the server has since lost track of. Guessing from the
    // transaction would call that pending and promise a confirmation that is
    // not coming.
    const got = cardPaymentOf(snapshot({ unresolved: unresolved('unsure', TX) }), LEGIT);

    expect(got?.phase).toBe('payment-unsure');
    expect(got?.transaction).toBe(TX);
  });

  it('belongs to its own agent only', () => {
    expect(cardPaymentOf(snapshot({ unresolved: unresolved('pending', TX) }), OTHER)).toBeNull();
  });
});
