/**
 * What the chain says about the record: the one judgement in this change, kept
 * pure so it can be probed without a key, a node or a file.
 *
 * **The chain is the authority, not the index.** Whoever can edit `.log.jsonl`
 * can edit `.anchors.jsonl` beside it, so the position and hash compared
 * against the record are the ones read back off chain. The index contributes
 * only the transaction to go and ask about; if it disagrees with the chain
 * about anything else, the chain wins and the index is simply wrong.
 *
 * **An anchor is evidence about a prefix.** It says the entries up to its
 * position are the ones that were written. It says nothing whatever about
 * entries added afterwards, which is why `beyond` is counted and reported
 * rather than left for a reader to notice.
 *
 * **Not knowing is its own answer.** A node that cannot be reached, a
 * transaction that has not finalised, and a transaction that turns out not to
 * be an anchor at all are all `unconfirmed`: no confirmed anchor, and no
 * accusation against the record either. Only the chain and the record
 * disagreeing earns `contradicted`.
 *
 * See `openspec/changes/log-anchor/specs/trust-anchor/spec.md`.
 */

import type { Anchor, AnchorFacts, AnchorStanding, LogEntry } from '@voxel-guard/shared-types';

/** What the chain was able to say when asked about an anchor's transaction. */
export type ChainAnswer =
  /** Finalised, and the registered bytes read back as an anchor. */
  | { readonly outcome: 'registered'; readonly facts: AnchorFacts }
  /**
   * The node could not be asked, or the transaction has not finalised.
   *
   * Never evidence about the record: the reason belongs to the asking, not to
   * the answering.
   */
  | { readonly outcome: 'unavailable'; readonly reason: string }
  /**
   * Finalised, and not an anchor we can read.
   *
   * The index is pointing at something that is not ours — which says the index
   * is wrong and says nothing at all about the record.
   */
  | { readonly outcome: 'not-an-anchor'; readonly reason: string };

/**
 * The latest indexed anchor, together with what the chain said about it.
 *
 * The two travel together so that a chain answer cannot be supplied without an
 * anchor to attach it to, and so that "nothing has been anchored" is one value
 * rather than a combination a caller has to get right.
 */
export type LatestAnchor = {
  readonly anchor: Anchor;
  readonly onChain: ChainAnswer;
};

/** Short, written by us. Never a node's message. */
const NOT_OURS = 'the anchored transaction does not hold an anchor';

/**
 * Only the latest anchor is checked, and that is sufficient.
 *
 * Given a chain that verifies, the hash at position *N* covers every entry up
 * to *N* transitively — each entry carries the hash of the one before it — so
 * the newest anchor already yields the longest provable prefix. Checking older
 * anchors would cost node calls and add no claim.
 */
export function anchorStanding(
  entries: readonly LogEntry[],
  latest: LatestAnchor | null,
): AnchorStanding {
  if (latest === null) {
    return { outcome: 'none' };
  }

  const { anchor, onChain } = latest;
  if (onChain.outcome === 'unavailable') {
    return { outcome: 'unconfirmed', reason: onChain.reason };
  }
  if (onChain.outcome === 'not-an-anchor') {
    return { outcome: 'unconfirmed', reason: NOT_OURS };
  }

  const { seq, hash } = onChain.facts;

  // Found by its own `seq` rather than by counting into the array: a record
  // that is missing an entry or holds two out of order would otherwise be read
  // at the wrong place, and the answer here must not depend on the record being
  // sound — deciding that is `verifyChain`'s job and it runs beside this one.
  const at = entries.find((entry) => entry.seq === seq);
  if (at === undefined || at.hash !== hash) {
    // Either the record has no entry where the chain says there was one, or the
    // entry there is not the one that was anchored. Both mean the record in
    // hand is not the record that was written.
    return { outcome: 'contradicted', seq, transaction: anchor.transaction };
  }

  return {
    outcome: 'anchored',
    seq,
    hash,
    transaction: anchor.transaction,
    // Never negative: a record shorter than its anchor has already been
    // reported as contradicted above.
    beyond: Math.max(0, entries.length - seq),
  };
}
