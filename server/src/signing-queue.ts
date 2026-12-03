/**
 * One queue in front of everything the server's fee-paying account signs.
 *
 * **Why it has to exist.** Two transactions signed at once from one account are
 * built against the same next nonce, and the chain accepts one of them. The
 * facilitator settles payments from that account, and anchoring the record
 * registers data from it too — so without this, a payment and a notarisation
 * could race, and a payment losing that race is unacceptable.
 *
 * **What it guarantees.** No two signings from that account overlap. Work is
 * run one piece at a time, in the order it was asked for, and a failure does
 * not stall the work behind it.
 *
 * **What it deliberately does not guarantee: symmetry.** The two callers hold
 * the queue for different lengths, because only one of them is ours to divide:
 *
 * - An **anchor** holds it for building, signing and submitting, and releases
 *   it before waiting for finalisation. The nonce is spent at submission, so
 *   nothing after that needs the queue — and holding it through a 60 s wait
 *   would let a notarisation delay a payment, which is a worse fault than the
 *   one this fixes.
 * - A **settlement** holds it for its whole duration, finalisation included,
 *   because `@x402/concordium` signs, submits and waits inside one call that
 *   cannot be split from outside. The cost falls on anchors, which wait
 *   without anybody noticing, and never on a payment.
 *
 * Both hold it across their own submission, which is all the nonce needs.
 *
 * It is one instance, handed to its callers rather than created by them, for
 * the same reason the report store is: two queues would serialise nothing.
 */

/** Run work one piece at a time. The return value is the work's own. */
export type SigningQueue = <T>(work: () => Promise<T>) => Promise<T>;

/**
 * One at a time, in the order they were asked for.
 *
 * The tail is followed on both settlements, so a piece of work that throws
 * does not strand everything queued behind it.
 */
export function createSigningQueue(): SigningQueue {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };
}
