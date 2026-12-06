/**
 * What the runtime's readable state means for one agent's card, as a function.
 *
 * The card has seven payment rows, and three places in the runtime's readable
 * state bear on them: which agent is being paid, the order book, and the
 * unresolved payments. Deciding the row is therefore a small piece of
 * reasoning, and the one place it must not live is `game-page.ts`: that module
 * builds a real renderer, cannot be instantiated in a test, and is asserted by
 * reading it as text. Both of `agent-card`'s by-hand bugs lived in exactly that
 * gap.
 *
 * So it lives here, pure and with no DOM, and the page is left handing it the
 * three values it already has.
 *
 * See `docs/visual-spec/07b-payment.md`, decisions 3, 4 and 6.
 */

import type { AgentId, Order, OrderBook, OrderRef, UnresolvedPayments } from '../game/index';

import type { CardPhase } from './agent-card-view';

/** Where an agent's payment has got to, as far as its card is concerned. */
export type CardPayment = {
  readonly phase: CardPhase;
  /** The payment's transaction, when the answer carried one. */
  readonly transaction: string | null;
  /** The text behind a failed or unsure line. */
  readonly reason: string | null;
  /** The order this payment created, when it got that far. */
  readonly order: OrderRef | null;
};

/** The three things that bear on the row, as the runtime reports them. */
export type PaymentSnapshot = {
  /** `InFlight.paying` — the agent whose payment is running, or none. */
  readonly paying: AgentId | null;
  readonly orders: OrderBook;
  readonly unresolved: UnresolvedPayments;
};

/** The order this agent was paid for, newest round first. */
function orderFor(orders: OrderBook, agentId: AgentId): Order | null {
  const mine = Object.values(orders).filter((order) => order.agentId === agentId);

  if (mine.length === 0) {
    return null;
  }

  // One payment per round caps this at one in practice. Sorted anyway rather
  // than trusting the cap: key order carries no meaning, and a second round's
  // order arriving behind a first round's would otherwise be decided by
  // whichever the object happened to list first.
  return [...mine].sort((a, b) => b.round - a.round)[0] ?? null;
}

/** Which of the three paid rows an order's delivery puts it on. */
function paidPhase(order: Order): CardPhase {
  switch (order.status.kind) {
    case 'paid':
      // Paid, and the delivery the runtime starts by itself has not answered.
      return 'paid-delivering';
    case 'delivery-failed':
      return 'paid-delivery-failed';
    case 'delivered':
    case 'collected':
      return 'paid-delivered';
  }
}

/**
 * Which payment row this agent's card is on, or `null` for none of them.
 *
 * Ordered by what is most certainly true, which is also the order that cannot
 * mislead:
 *
 * 1. **A payment running right now** outranks everything, and only for the
 *    agent the runtime names. This is what the boolean `InFlight.paying` could
 *    not express, and why it became an id.
 * 2. **An order** means the money moved and the chain confirmed it. That is the
 *    strongest fact available, so it beats any leftover failure reason from an
 *    earlier attempt in the same round.
 * 3. **An unresolved payment** is pending or unsure, and says which itself
 *    rather than being guessed at from whether a transaction is present.
 *
 * A failure is deliberately **not** here. The runtime announces one and keeps
 * it nowhere — the round does not record a payment that did not go through,
 * which is right — so the only copy of the words belongs to whoever heard the
 * announcement, and the card flow is who that is. It reads a failure only when
 * this answers `null`, which is what makes an order outrank a stale reason from
 * an earlier attempt in the same round.
 */
export function cardPaymentOf(snapshot: PaymentSnapshot, agentId: AgentId): CardPayment | null {
  if (snapshot.paying === agentId) {
    return Object.freeze({ phase: 'paying', transaction: null, reason: null, order: null });
  }

  const order = orderFor(snapshot.orders, agentId);

  if (order !== null) {
    return Object.freeze({
      phase: paidPhase(order),
      transaction: order.receiptRef,
      reason: null,
      order: order.orderRef,
    });
  }

  const waiting = Object.entries(snapshot.unresolved).find(
    ([, payment]) => payment.agentId === agentId,
  );

  if (waiting !== undefined) {
    const [ref, payment] = waiting;
    return Object.freeze({
      phase: payment.kind === 'unsure' ? 'payment-unsure' : 'payment-pending',
      transaction: payment.transactionRef,
      reason: payment.reason,
      order: ref as OrderRef,
    });
  }

  return null;
}
