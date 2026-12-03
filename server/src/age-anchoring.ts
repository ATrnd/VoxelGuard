/**
 * The audit anchor: a passed age check notarised on the chain, after the fact.
 *
 * **It happens after the pass and can never unmake it.** {@link AgeAnchoring.anchor}
 * returns at once, having started the write and not waited for it. By the time
 * it is called the server has already decided that a proof it verified holds,
 * so a slow node, an unreachable node, a submission that fails, one that throws
 * outright and one that never returns cannot change that. This is
 * `anchoring.ts`'s rule for the record's own anchors and `recording.ts`'s rule
 * for entries, for the same reason and with the same `void` return: a caller
 * that could await it is a caller that might.
 *
 * Refusing a pass because a notarisation did not go out would be the worse lie
 * of the two — the server would be telling a player their proof failed when it
 * verified. Every failure is reported through the sink, which is the server's
 * own output, rather than being swallowed.
 *
 * **It waits for no finalisation.** The record's anchors read their bytes back
 * from the chain before indexing them, because a standing is evidence and must
 * not be claimed on hope. Nothing here is evidence: the audit anchor is written
 * so that somebody outside this repo *could* confirm a check happened, and
 * nothing the server says depends on it. So it submits, reports, and is done.
 *
 * **Nothing here signs.** The bytes go out through the same
 * {@link AnchorSubmitter} the record's anchors and the request anchors use,
 * inside the same signing queue, because the account that signs them also
 * settles payments.
 */

import type { AnchorSubmitter } from './anchor.js';
import { MAX_REGISTER_DATA_BYTES } from './anchor-bytes.js';
import type { SigningQueue } from './signing-queue.js';

export type AgeAnchoring = {
  /**
   * Notarise a passed check. Returns at once, never throws.
   *
   * Deliberately `void` rather than a promise, as `Recorder.note` and
   * `Anchoring.after` are: the whole guarantee is that nobody waits.
   */
  readonly anchor: (bytes: Uint8Array) => void;
  /** Wait for everything started so far to settle. For shutdown, and tests. */
  readonly drained: () => Promise<void>;
};

/** Short, written by us. Never a node's message, which can carry an address. */
const NOT_SUBMITTED = 'the audit anchor could not be submitted';
const TOO_LONG = 'the audit anchor is too long to register';

export function createAgeAnchoring(parts: {
  readonly submitter: AnchorSubmitter;
  /** Shared with the facilitator and every other anchor. See `signing-queue.ts`. */
  readonly queue: SigningQueue;
  /** The server's own output, handed in so a test can read what was said. */
  readonly report: (message: string) => void;
}): AgeAnchoring {
  const { submitter, queue, report } = parts;

  // Everything started so far, so a shutdown can wait for it. Never rejects:
  // every failure is turned into a report below.
  let pending: Promise<unknown> = Promise.resolve();

  const anchor = (bytes: Uint8Array): void => {
    if (bytes.byteLength > MAX_REGISTER_DATA_BYTES) {
      // Refused before the fee is committed to, rather than submitted and
      // rejected by the node afterwards.
      report(TOO_LONG);
      return;
    }

    let started: Promise<unknown>;
    try {
      // The queue is held for building, signing and submitting and released
      // when the submission returns — there is no wait after it to release it
      // before. A payment must never wait on an age check being notarised.
      started = queue(() => submitter.submit(bytes)).then(
        (transaction) => {
          // The one place this transaction is named. It is not in the outcome
          // and not in the record, so an operator reading the output is the
          // only way to find it today — see `docs/handoff/obligations.md`.
          report(`an age check was anchored: ${transaction}`);
        },
        () => {
          report(NOT_SUBMITTED);
        },
      );
    } catch {
      // A queue or a submitter that throws before returning a promise must not
      // reach the caller either: the caller has already answered a player.
      report(NOT_SUBMITTED);
      started = Promise.resolve();
    }

    pending = Promise.all([pending, started]).then(() => undefined);
  };

  return {
    anchor,
    drained: async () => {
      await pending;
    },
  };
}
