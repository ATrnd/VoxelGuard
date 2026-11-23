/**
 * Orders: promises created by payments.
 *
 * An order outlives the round it was paid in and does not depend on its agent
 * still being present. Many run at once. One pure decision function: given the
 * book so far and an order event, either the book that results, or a refusal
 * naming why. No port is called, no clock is read, and the book handed in is
 * never modified. See openspec/specs/orders.
 */

import type { JsonValue } from '../shared/index';

import type { AgentId } from './agent';
import type { OrderEvent } from './event';
import type { Amount, OrderRef, ServiceId } from './ids';

/**
 * How far an order has got.
 *
 * A discriminated union rather than a status beside nullable fields, so a
 * delivery reference exists exactly when there is a delivery and a failure
 * reason exactly when there is a failure.
 *
 * `paid` means paid and awaiting a delivery — which is why a retry is refused
 * there. A retry returns a failed order to `paid`.
 */
export type OrderStatus =
  | { readonly kind: 'paid' }
  | { readonly kind: 'delivered'; readonly deliveryRef: string }
  | { readonly kind: 'collected'; readonly deliveryRef: string }
  | { readonly kind: 'delivery-failed'; readonly reason: string };

/** An order, and what it remembers about where it came from. */
export type Order = {
  readonly orderRef: OrderRef;
  readonly agentId: AgentId;
  readonly service: ServiceId;
  /** The round the payment was made in. The order is not bound to it. */
  readonly round: number;
  readonly amount: Amount;
  /** Identifies the payment. Opaque text to the game core. */
  readonly receiptRef: string;
  readonly status: OrderStatus;
};

/**
 * Every order, keyed by its reference.
 *
 * A record rather than a list: creation order carries no meaning (each order
 * records its own round), lookup by reference is the only access the rules
 * need, and a missing key is exactly the unknown-order answer.
 */
export type OrderBook = {
  readonly [orderRef: string]: Order;
};

/** Why an order event was refused. A fixed set, so tests, the log and the UI agree. */
export type OrderRejectionReason =
  | 'unknown-order'
  | 'order-already-exists'
  | 'not-awaiting-delivery'
  | 'not-delivered'
  | 'not-failed'
  | 'already-collected';

export type ApplyOrderEventResult =
  | { readonly outcome: 'accepted'; readonly book: OrderBook }
  | { readonly outcome: 'rejected'; readonly reason: OrderRejectionReason };

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/** Compile-time proof that an order book survives the log's JSON round trip. */
export type OrderBookIsRecordable = AssertRecordable<OrderBook>;

/** Compile-time proof that a decision survives the log's JSON round trip. */
export type ApplyOrderEventResultIsRecordable = AssertRecordable<ApplyOrderEventResult>;

/** The starting book, so every game begins with no orders. */
export function createOrderBook(): OrderBook {
  return {};
}

/** Every order in the book. */
export function allOrders(book: OrderBook): readonly Order[] {
  return Object.values(book);
}

function accepted(book: OrderBook): ApplyOrderEventResult {
  return { outcome: 'accepted', book };
}

function rejected(reason: OrderRejectionReason): ApplyOrderEventResult {
  return { outcome: 'rejected', reason };
}

/** A new book with one order replaced. Never mutates. */
function withOrder(book: OrderBook, order: Order): OrderBook {
  return { ...book, [order.orderRef]: order };
}

/**
 * Decide whether `event` is allowed against `book`.
 *
 * Checks run in a fixed order: is the order known, then is its status one this
 * event is allowed from. Unknown-order comes first so a stale or wrong
 * reference reads as unknown rather than as a wrong status. Creation inverts
 * it — a payment names an order that is supposed *not* to exist yet.
 */
export function applyOrderEvent(book: OrderBook, event: OrderEvent): ApplyOrderEventResult {
  switch (event.type) {
    case 'payment-made': {
      if (book[event.orderRef] !== undefined) {
        return rejected('order-already-exists');
      }
      return accepted(
        withOrder(book, {
          orderRef: event.orderRef,
          agentId: event.agentId,
          service: event.service,
          round: event.round,
          amount: event.amount,
          receiptRef: event.receiptRef,
          status: { kind: 'paid' },
        }),
      );
    }

    // A payment that did not go through creates nothing. Accepted rather than
    // refused: it is a legitimate thing that happened and belongs in the log.
    case 'payment-failed':
      return accepted(book);

    case 'delivery-received': {
      const order = book[event.orderRef];
      if (order === undefined) {
        return rejected('unknown-order');
      }
      if (order.status.kind === 'collected') {
        return rejected('already-collected');
      }
      if (order.status.kind !== 'paid') {
        return rejected('not-awaiting-delivery');
      }
      return accepted(
        withOrder(book, {
          ...order,
          status: { kind: 'delivered', deliveryRef: event.deliveryRef },
        }),
      );
    }

    case 'delivery-failed': {
      const order = book[event.orderRef];
      if (order === undefined) {
        return rejected('unknown-order');
      }
      if (order.status.kind === 'collected') {
        return rejected('already-collected');
      }
      if (order.status.kind !== 'paid') {
        return rejected('not-awaiting-delivery');
      }
      // The order is not lost and the payment is not undone.
      return accepted(
        withOrder(book, { ...order, status: { kind: 'delivery-failed', reason: event.reason } }),
      );
    }

    case 'delivery-retry-requested': {
      const order = book[event.orderRef];
      if (order === undefined) {
        return rejected('unknown-order');
      }
      if (order.status.kind === 'collected') {
        return rejected('already-collected');
      }
      if (order.status.kind !== 'delivery-failed') {
        return rejected('not-failed');
      }
      // Back to awaiting a delivery, with nothing further paid.
      return accepted(withOrder(book, { ...order, status: { kind: 'paid' } }));
    }

    case 'delivery-collected': {
      const order = book[event.orderRef];
      if (order === undefined) {
        return rejected('unknown-order');
      }
      if (order.status.kind === 'collected') {
        return rejected('already-collected');
      }
      if (order.status.kind !== 'delivered') {
        return rejected('not-delivered');
      }
      return accepted(
        withOrder(book, {
          ...order,
          status: { kind: 'collected', deliveryRef: order.status.deliveryRef },
        }),
      );
    }

    default: {
      // Exhaustiveness guard: a new order event kind without a branch above
      // leaves `event` something other than `never` and fails to compile.
      const unhandled: never = event;
      return unhandled;
    }
  }
}
