/**
 * What is asked for when paying, and what comes back.
 *
 * Shared because the browser asks and the server decides. The rules about what
 * an outcome *means* for a round stay in the game; the rules about what moves
 * money stay in the server.
 *
 * The shape makes two mistakes unrepresentable:
 *
 * - **A request cannot carry an answer.** There is no field for a verdict, a
 *   transaction, a recipient, an account or a key, so nothing that would decide
 *   the outcome can arrive from outside.
 * - **A pending payment is not a failure.** `pending` carries a transaction and
 *   no reason-for-failing; `failed` carries a reason and no transaction. A
 *   payment that went through can therefore never be described as failed.
 */

/**
 * What the browser sends in order to pay.
 *
 * The amount is included even though the server owns the price: sending it
 * makes a disagreement loud, where omitting it would let a browser show one
 * price while the server charged another.
 */
export type PaymentRequest = {
  /** The order being paid for. */
  readonly order: string;
  /** The agent's claimed on-chain token, as the browser knows it. */
  readonly claimedToken: string;
  /** What the browser believes it is paying, in EUDemo's smallest unit. */
  readonly amountAtomic: string;
};

/**
 * How a payment ended.
 *
 * - `paid` — the chain records the transaction as successful.
 * - `pending` — submitted, not yet confirmed. **Not a failure.** The
 *   transaction is carried so it can be resolved by reading the chain later.
 * - `failed` — either nothing was submitted, or the chain records a rejection.
 * - `refused` — the attempt was declined before anything was signed: a cap, a
 *   balance, a verdict, an order already paid.
 */
export type PaymentOutcome =
  | { readonly outcome: 'paid'; readonly transaction: string }
  | { readonly outcome: 'pending'; readonly transaction: string; readonly reason: string }
  | { readonly outcome: 'failed'; readonly reason: string }
  | { readonly outcome: 'refused'; readonly reason: string }
  /**
   * Nothing can be said about this order's payment, and that is the answer.
   *
   * Only ever produced by *asking about* a payment, never by making one. It is
   * what covers an order nobody paid for, a record that cannot be read, and —
   * the case that forced this to exist — a payment written down but never
   * confirmed submitted, which **may or may not have moved value**.
   *
   * It is deliberately not `refused`: a refusal asserts that nothing was
   * signed, and asserting that about a payment nobody can account for is the
   * same mistake as calling an unconfirmed payment failed.
   */
  | { readonly outcome: 'unknown'; readonly reason: string };
