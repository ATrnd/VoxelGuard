/**
 * What the agent hands over, and the two questions it answers first.
 *
 * This is the whole of "the agent is a party the game cannot talk into
 * anything", in one function: a settled x402 payment is not sufficient to get a
 * report out of it. It asks the **chain** whether that transaction really paid
 * this agent, at least the price, finally — and only then asks the **store**
 * for the one report that order may ever have.
 *
 * **The transaction is the agent's own fact, not the caller's.** The design note
 * says the request carries the order and the transaction; the settlement hands
 * the transaction back, so that is where it comes from here. Strictly stronger:
 * a caller cannot name a transaction that paid somebody else and have it
 * checked on their behalf. What the caller still names is the order, which is
 * their vocabulary and decides nothing.
 *
 * **Three statuses, chosen so none of them lies.**
 *
 * - `409` for a payment the chain accounted for and that did not pay us. **Not
 *   `402`:** a payment-required answer invites the payer to pay, and here the
 *   money may well have moved — just not to this agent, or not enough of it.
 *   `serve.ts` makes the same choice for the same reason when it is not ready.
 * - `503` for anything undecided — the node unreadable, the registry silent,
 *   the store unreadable. Nothing is claimed; come back.
 * - `400` for a request that could not be served whatever happened on the
 *   chain, which is only ever a missing or unusable order.
 *
 * The one thing that is deliberately *not* a failure path is the AI summary.
 * `reportOnce` treats every absence of one as no summary, so there is no branch
 * here for it at all.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import { checkPayment, type PaymentCheckDeps } from './payment-check.js';
import type { Report, ReportSubject } from './report.js';
import { reportOnce, type ReportOnceDeps } from './report-store.js';

/** What a caller may name. Note there is nothing here that decides anything. */
export type DeliveryRequest = {
  /** The order the report belongs to. The caller's vocabulary. */
  readonly order: string;
  /** The transaction to check — from the settlement, never from the request. */
  readonly transaction: string;
};

export type Delivery =
  | { readonly outcome: 'delivered'; readonly report: Report }
  | {
      readonly outcome: 'refused';
      /** What to answer with. See the note above on why these three. */
      readonly status: 400 | 409 | 503;
      /** Short, written by us. Never an address, an amount or a key. */
      readonly reason: string;
    };

/** Handing over a report, or saying why not. Never throws. */
export type Deliver = (request: DeliveryRequest) => Promise<Delivery>;

/** The only refusal this module writes itself. The rest come from the check. */
export const DELIVER_REASONS = {
  noOrder: 'this request names no order',
} as const;

export type DeliverDeps = {
  /** What the agent needs to establish its own payment. */
  readonly payment: PaymentCheckDeps;
  /** The store and the figure source behind one report per order. */
  readonly report: Omit<ReportOnceDeps, 'width'> & { readonly width?: number };
  /** The agent's own token id, so a report says who sold it. */
  readonly agentTokenId: string;
};

/**
 * Compose the payment check and the report store into one answer.
 *
 * The order of the two is the requirement, not an implementation detail: the
 * chain is asked **before** the store is touched, so a request that did not pay
 * cannot even cause a report to be produced — let alone receive one.
 */
export function createDeliver(deps: DeliverDeps): Deliver {
  return async (request) => {
    const order = request.order.trim();
    if (order === '') {
      return { outcome: 'refused', status: 400, reason: DELIVER_REASONS.noOrder };
    }

    const paid = await checkPayment(deps.payment, request.transaction);

    if (paid.outcome === 'unpaid') {
      // The chain accounted for this transaction and it did not pay us. The
      // check's own reason travels, because "not found", "to somebody else" and
      // "for too little" are different things to be told.
      return { outcome: 'refused', status: 409, reason: paid.reason };
    }
    if (paid.outcome === 'could-not-check') {
      // Nothing is claimed either way. A node outage must not read as a refusal
      // to deliver something that was in fact paid for.
      return { outcome: 'refused', status: 503, reason: paid.reason };
    }

    const subject: ReportSubject = {
      order,
      agentTokenId: deps.agentTokenId,
      // Everything about the purchase is what the check established, never what
      // the request said. There is no path by which the caller's words reach it.
      purchase: paid.purchase,
    };

    const produced = await reportOnce(deps.report, subject);
    if (produced.outcome === 'unavailable') {
      // Produced-but-not-kept, or a store that cannot be read. Refused rather
      // than handed over, because a report that a later ask cannot reproduce
      // breaks the one-report-per-order promise the player is owed.
      return { outcome: 'refused', status: 503, reason: produced.reason };
    }

    return { outcome: 'delivered', report: produced.report };
  };
}
