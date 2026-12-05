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

import { VerificationAuditRecordV1 } from '@concordium/web-sdk/wasm';

import type { AgeAnchorIndex } from './age-anchor-index.js';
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
/**
 * The bytes went out but do not read as an audit anchor.
 *
 * Reported on its own rather than folded into the line below, because it is a
 * disagreement about what was registered and not a failure to register it.
 */
const NOT_AN_AUDIT_ANCHOR = 'the anchored bytes do not read as a version 1 audit anchor';

/**
 * The prefix the server's own lines already carry, at startup and when it
 * refuses to start. Worn here for one reason: this line goes out on the error
 * stream, arrives well after the page has already said `passed` — 14 s and 72 s
 * apart in the two rounds measured — and an operator who sees an unlabelled
 * lowercase sentence there reads it as something having gone wrong.
 */
const PREFIX = '[voxel-guard/server]';

/**
 * The hash these bytes carry, or `null` if they are not an audit anchor.
 *
 * Read back out of the bytes that were actually registered rather than taken
 * from whatever asked for the anchor, so the hash reported and recorded is the
 * one the chain now holds and not one a caller claimed.
 */
function hashFrom(bytes: Uint8Array): string | null {
  let decoded: ReturnType<typeof VerificationAuditRecordV1.decodeAnchor>;
  try {
    decoded = VerificationAuditRecordV1.decodeAnchor(bytes);
  } catch {
    return null;
  }
  if (decoded.type !== 'CCDVAA' || decoded.version !== 1) {
    return null;
  }
  return Buffer.from(decoded.hash).toString('hex');
}

export function createAgeAnchoring(parts: {
  readonly submitter: AnchorSubmitter;
  /** Shared with the facilitator and every other anchor. See `signing-queue.ts`. */
  readonly queue: SigningQueue;
  /** The server's own output, handed in so a test can read what was said. */
  readonly report: (message: string) => void;
  /**
   * Where a submitted anchor is written down so it can be found again.
   *
   * Optional, as `createAgeJudging`'s `auditAnchoring` is: an anchor with
   * nowhere to be recorded is still submitted and still reported. Failing to
   * record never changes an outcome — see `age-anchor-index.ts`.
   */
  readonly index?: AgeAnchorIndex;
  /** The clock, handed in so a test is not at the mercy of one. */
  readonly now?: () => Date;
}): AgeAnchoring {
  const { submitter, queue, report, index } = parts;
  const now = parts.now ?? ((): Date => new Date());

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
        async (transaction) => {
          // The one place this transaction is named. It is not in the outcome
          // and not in the record, which is why it is also written down where
          // it can be found afterwards — see `age-anchor-index.ts`.
          const hash = hashFrom(bytes);
          if (hash === null) {
            // Submitted, but not under a hash we could read. Recording it
            // against a hash nobody can verify would be worse than not
            // recording it: the index's whole value is that its hash is the
            // one the bytes carry.
            report(`${PREFIX} age audit anchor registered: transaction ${transaction}`);
            report(NOT_AN_AUDIT_ANCHOR);
            return;
          }
          report(
            `${PREFIX} age audit anchor registered: transaction ${transaction} carries audit record ${hash}`,
          );

          if (index === undefined) {
            return;
          }
          // A line here means submitted, not confirmed: nothing above waited
          // for finalisation and this does not make it start. Whether the
          // chain kept it is answered by reading the transaction back, which
          // `preflight:anchor` does for free.
          const written = await index.append({
            transaction,
            hash,
            at: now().toISOString(),
          });
          if (written.outcome !== 'ok') {
            // Reported as what it is. An anchor that went out and could not be
            // written down must never read as an anchor that did not go out.
            report(written.reason);
          }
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
