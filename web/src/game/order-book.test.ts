import { describe, expect, it } from 'vitest';

import { toAgentId } from './agent';
import type { OrderEvent } from './event';
import { toAmount, toOrderRef, toServiceId } from './ids';
import {
  allOrders,
  applyOrderEvent,
  createOrderBook,
  type ApplyOrderEventResult,
  type Order,
  type OrderBook,
  type OrderRejectionReason,
} from './order-book';

const A = toAgentId('agent-a');
const ORDER = toOrderRef('order-7');
const OTHER = toOrderRef('order-8');
const UNKNOWN = toOrderRef('order-missing');

function applyAll(book: OrderBook, events: readonly OrderEvent[]): OrderBook {
  return events.reduce<OrderBook>((current, event) => {
    const result = applyOrderEvent(current, event);
    if (result.outcome !== 'accepted') {
      throw new Error(`expected ${event.type} to be accepted, but it was ${result.reason}`);
    }
    return result.book;
  }, book);
}

function expectRefused(result: ApplyOrderEventResult, reason: OrderRejectionReason): void {
  expect(result.outcome).toBe('rejected');
  expect(result.outcome === 'rejected' ? result.reason : null).toBe(reason);
}

function orderIn(book: OrderBook, ref = ORDER): Order {
  const order = book[ref];
  if (order === undefined) {
    throw new Error(`expected the book to hold ${ref}`);
  }
  return order;
}

function paymentFor(orderRef = ORDER, round = 1): OrderEvent {
  return {
    type: 'payment-made',
    round,
    agentId: A,
    orderRef,
    service: toServiceId('market-data'),
    amount: toAmount('12.500000'),
    receiptRef: 'tx-abc123',
  };
}

const paymentFailed: OrderEvent = {
  type: 'payment-failed',
  round: 1,
  agentId: A,
  reason: 'insufficient funds',
};

function delivered(orderRef = ORDER): OrderEvent {
  return { type: 'delivery-received', round: 1, orderRef, deliveryRef: 'delivery-7' };
}

function deliveryFailed(orderRef = ORDER): OrderEvent {
  return { type: 'delivery-failed', round: 1, orderRef, reason: 'report not ready' };
}

function retry(orderRef = ORDER): OrderEvent {
  return { type: 'delivery-retry-requested', round: 1, orderRef };
}

function collected(orderRef = ORDER): OrderEvent {
  return { type: 'delivery-collected', round: 1, orderRef };
}

/** A book holding one order, paid and awaiting its delivery. */
function withOneOrder(): OrderBook {
  return applyAll(createOrderBook(), [paymentFor()]);
}

describe('creating an order', () => {
  it('creates one from a payment that went through', () => {
    const book = withOneOrder();

    expect(orderIn(book).orderRef).toBe(ORDER);
    expect(orderIn(book).status.kind).toBe('paid');
  });

  it('creates none from a payment that did not go through', () => {
    const result = applyOrderEvent(createOrderBook(), paymentFailed);

    expect(result.outcome).toBe('accepted');
    expect(result.outcome === 'accepted' ? allOrders(result.book) : null).toEqual([]);
  });

  it('refuses a payment reusing an existing order reference', () => {
    expectRefused(applyOrderEvent(withOneOrder(), paymentFor()), 'order-already-exists');
  });
});

describe('an order remembers where it came from', () => {
  it('names its agent, service, round, amount and receipt', () => {
    const order = orderIn(applyAll(createOrderBook(), [paymentFor(ORDER, 3)]));

    expect(order.agentId).toBe(A);
    expect(order.service).toBe('market-data');
    expect(order.round).toBe(3);
    expect(order.amount).toBe('12.500000');
    expect(order.receiptRef).toBe('tx-abc123');
  });
});

describe('an order is independent of its round and its agent', () => {
  it('accepts a delivery however long ago it was paid for', () => {
    // Paid in round 2; the delivery event arrives during round 9.
    const book = applyAll(createOrderBook(), [paymentFor(ORDER, 2)]);

    const after = applyAll(book, [
      { type: 'delivery-received', round: 9, orderRef: ORDER, deliveryRef: 'delivery-7' },
    ]);

    expect(orderIn(after).status.kind).toBe('delivered');
    // The order still belongs to the round it was paid in.
    expect(orderIn(after).round).toBe(2);
  });

  it('knows nothing about agents being present or rounds finishing', () => {
    // There is no way to tell the book either of those things: its events carry
    // no agent presence and no round state. This test records that fact.
    const book = withOneOrder();

    expect(applyOrderEvent(book, delivered()).outcome).toBe('accepted');
  });
});

describe('many orders at once', () => {
  it('changes only the order a delivery names', () => {
    const book = applyAll(createOrderBook(), [paymentFor(ORDER, 1), paymentFor(OTHER, 2)]);

    const after = applyAll(book, [delivered(ORDER)]);

    expect(orderIn(after, ORDER).status.kind).toBe('delivered');
    expect(orderIn(after, OTHER)).toEqual(orderIn(book, OTHER));
    expect(allOrders(after)).toHaveLength(2);
  });
});

describe('the lifecycle', () => {
  it('goes paid, delivered, collected', () => {
    const book = applyAll(withOneOrder(), [delivered(), collected()]);
    const order = orderIn(book);

    expect(order.status.kind).toBe('collected');
    expect(order.status.kind === 'collected' ? order.status.deliveryRef : null).toBe('delivery-7');
  });

  it('refuses collecting before anything arrived', () => {
    expectRefused(applyOrderEvent(withOneOrder(), collected()), 'not-delivered');
  });

  it('refuses a second delivery for an order that already has one', () => {
    const book = applyAll(withOneOrder(), [delivered()]);

    expectRefused(applyOrderEvent(book, delivered()), 'not-awaiting-delivery');
  });
});

describe('an unknown order', () => {
  it('is refused, whichever event names it', () => {
    const book = withOneOrder();

    expectRefused(applyOrderEvent(book, delivered(UNKNOWN)), 'unknown-order');
    expectRefused(applyOrderEvent(book, deliveryFailed(UNKNOWN)), 'unknown-order');
    expectRefused(applyOrderEvent(book, retry(UNKNOWN)), 'unknown-order');
    expectRefused(applyOrderEvent(book, collected(UNKNOWN)), 'unknown-order');
  });
});

describe('a delivery that failed', () => {
  it('leaves the order failed with its reason', () => {
    const book = applyAll(withOneOrder(), [deliveryFailed()]);
    const order = orderIn(book);

    expect(order.status.kind).toBe('delivery-failed');
    expect(order.status.kind === 'delivery-failed' ? order.status.reason : null).toBe(
      'report not ready',
    );
  });

  it('loses neither the order nor what was paid', () => {
    const book = applyAll(withOneOrder(), [deliveryFailed()]);
    const order = orderIn(book);

    expect(allOrders(book)).toHaveLength(1);
    expect(order.amount).toBe('12.500000');
    expect(order.service).toBe('market-data');
    expect(order.receiptRef).toBe('tx-abc123');
  });

  it('refuses collecting a failed order', () => {
    const book = applyAll(withOneOrder(), [deliveryFailed()]);

    expectRefused(applyOrderEvent(book, collected()), 'not-delivered');
  });
});

describe('trying a delivery again', () => {
  it('is accepted while the order shows as failed, and costs nothing', () => {
    const failed = applyAll(withOneOrder(), [deliveryFailed()]);

    const retried = applyAll(failed, [retry()]);

    expect(orderIn(retried).status.kind).toBe('paid');
    // Nothing further was paid: the receipt and amount are the originals.
    expect(orderIn(retried).receiptRef).toBe(orderIn(failed).receiptRef);
    expect(orderIn(retried).amount).toBe(orderIn(failed).amount);
  });

  it('is refused while a delivery is already on its way', () => {
    expectRefused(applyOrderEvent(withOneOrder(), retry()), 'not-failed');
  });

  it('is refused once the delivery has arrived', () => {
    const book = applyAll(withOneOrder(), [delivered()]);

    expectRefused(applyOrderEvent(book, retry()), 'not-failed');
  });

  it('lets the next delivery arrive exactly as the first would have', () => {
    const retried = applyAll(withOneOrder(), [deliveryFailed(), retry()]);

    const after = applyAll(retried, [delivered(), collected()]);

    expect(orderIn(after).status.kind).toBe('collected');
  });
});

describe('collecting is final', () => {
  it('refuses collecting twice', () => {
    const book = applyAll(withOneOrder(), [delivered(), collected()]);

    expectRefused(applyOrderEvent(book, collected()), 'already-collected');
  });

  it('refuses a delivery or a retry afterwards', () => {
    const book = applyAll(withOneOrder(), [delivered(), collected()]);

    expectRefused(applyOrderEvent(book, delivered()), 'already-collected');
    expectRefused(applyOrderEvent(book, deliveryFailed()), 'already-collected');
    expectRefused(applyOrderEvent(book, retry()), 'already-collected');
  });
});

describe('deciding never changes the book it was given', () => {
  it('leaves the book untouched when the event is accepted', () => {
    const before = withOneOrder();
    const snapshot = JSON.parse(JSON.stringify(before)) as OrderBook;

    const result = applyOrderEvent(before, delivered());

    expect(result.outcome).toBe('accepted');
    expect(result.outcome === 'accepted' ? result.book : null).not.toBe(before);
    expect(before).toEqual(snapshot);
  });

  it('leaves the book untouched when the event is refused, and throws nothing', () => {
    const before = withOneOrder();
    const snapshot = JSON.parse(JSON.stringify(before)) as OrderBook;

    const result = applyOrderEvent(before, retry());

    expectRefused(result, 'not-failed');
    expect(before).toEqual(snapshot);
  });
});

describe('the order book is plain, recordable data', () => {
  it('round-trips through JSON unchanged, with orders in every status', () => {
    const paid = toOrderRef('order-paid');
    const deliveredRef = toOrderRef('order-delivered');
    const collectedRef = toOrderRef('order-collected');
    const failedRef = toOrderRef('order-failed');

    const book = applyAll(createOrderBook(), [
      paymentFor(paid),
      paymentFor(deliveredRef),
      paymentFor(collectedRef),
      paymentFor(failedRef),
      delivered(deliveredRef),
      delivered(collectedRef),
      collected(collectedRef),
      deliveryFailed(failedRef),
    ]);

    expect(allOrders(book)).toHaveLength(4);
    expect(orderIn(book, paid).status.kind).toBe('paid');
    expect(orderIn(book, deliveredRef).status.kind).toBe('delivered');
    expect(orderIn(book, collectedRef).status.kind).toBe('collected');
    expect(orderIn(book, failedRef).status.kind).toBe('delivery-failed');
    expect(JSON.parse(JSON.stringify(book))).toEqual(book);
  });
});
