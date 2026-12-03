/**
 * The anchor, wired to the server: anchoring after an answer, and reading what
 * the chain says when the record is read.
 *
 * **Anchoring happens after the work and never in front of it.** {@link
 * Anchoring.after} returns immediately, having started the write and not waited
 * for it. The payment's answer is already written by the time it is called, so a
 * slow node, an unreachable node, a write that fails, one that throws outright
 * and one that never returns at all cannot block, delay, change or fail a
 * payment. This is `recording.ts`'s rule, for the same reason and with the same
 * `void` return: a caller that could await it is a caller that might.
 *
 * An anchor is worth strictly less than the payment it attests to, and is never
 * allowed to put it at risk. Every failure is reported through the sink — the
 * server's own output — rather than being swallowed.
 *
 * **Reading a standing asks the chain, under its own deadline.** A node that
 * does not answer makes the standing `unconfirmed`, which claims nothing either
 * way; it never makes the record look contradicted, and it never fails the
 * read. The record's entries can always be shown.
 */

import type { AnchorStanding, LogEntry } from '@voxel-guard/shared-types';

import { factsFrom } from './anchor-bytes.js';
import type { AnchorIndex } from './anchor-index.js';
import { anchorStanding, type ChainAnswer } from './anchor-standing.js';
import type { AnchorSubmitter } from './anchor.js';
import type { AnchorWriter } from './anchor.js';

export type Anchoring = {
  /**
   * Anchor the record, after the answer has gone. Returns at once, never
   * throws.
   *
   * Deliberately `void` rather than a promise, exactly as `Recorder.note` is:
   * the whole guarantee is that nobody waits, and a promise invites waiting.
   */
  readonly after: () => void;
  /** Wait for everything started so far to settle. For shutdown, and tests. */
  readonly drained: () => Promise<void>;
};

/** Short, written by us. Never a node's message. */
const COULD_NOT_ASK = 'the chain could not be asked about the anchor';
const NOT_FINALISED = 'the anchor has not finalised yet';

/**
 * Anchoring over a writer.
 *
 * `report` is the server's own output, handed in rather than reached for so a
 * test can read what was said without listening to the console.
 */
export function createAnchoring(
  writer: AnchorWriter,
  report: (message: string) => void,
): Anchoring {
  // Everything started so far, so a shutdown can wait for it. Never rejects:
  // every failure is turned into a report below.
  let pending: Promise<unknown> = Promise.resolve();

  const after = (): void => {
    let started: Promise<unknown>;
    try {
      started = writer.write().then(
        (writing) => {
          if (writing.outcome === 'failed') {
            // The reason is our own short text, so this names what went wrong
            // and never an address or a key.
            report(`the record was not anchored: ${writing.reason}`);
          }
        },
        () => {
          report('anchoring the record failed');
        },
      );
    } catch {
      // A `write` that throws before returning a promise must not reach the
      // caller either — the caller has already answered and has already spent
      // money.
      report('anchoring the record failed');
      started = Promise.resolve();
    }

    pending = Promise.all([pending, started]).then(() => undefined);
  };

  return {
    after,
    drained: async () => {
      await pending;
    },
  };
}

/** What the chain says about the latest anchor, for a set of entries. */
export type AnchorStandingReader = {
  readonly standing: (entries: readonly LogEntry[]) => Promise<AnchorStanding>;
};

/**
 * Our own deadline, and never a timer left behind.
 *
 * Copied rather than imported, as every other module that waits on this node
 * copies it: the reasons a wait failed are written locally, in words we chose.
 */
function giveUpAfter(ms: number): {
  readonly expired: Promise<'timeout'>;
  readonly stop: () => void;
} {
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
    }, ms);
    timer.unref();
  });
  return {
    expired,
    stop: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * A standing reader that asks the chain each time.
 *
 * It does **not** trust the index about anything but which transaction to ask
 * about: whoever can edit the record can edit the index beside it, so the
 * position and hash compared against the record come off the chain. See
 * `anchor-standing.ts`.
 *
 * One node call per read of the record. The route this serves already re-reads
 * and re-verifies the whole record every time, so the cost is in keeping with
 * what is already paid for a verdict that must never be stale.
 */
export function createStandingReader(parts: {
  readonly index: Pick<AnchorIndex, 'latest'>;
  readonly submitter: Pick<AnchorSubmitter, 'registered'>;
  readonly timeoutMs: number;
}): AnchorStandingReader {
  const { index, submitter, timeoutMs } = parts;

  const asked = async (transaction: string): Promise<ChainAnswer> => {
    const deadline = giveUpAfter(timeoutMs);
    try {
      const answer = await Promise.race([
        submitter.registered(transaction).catch((): 'failed' => 'failed'),
        deadline.expired,
      ]);
      if (answer === 'timeout' || answer === 'failed') {
        return { outcome: 'unavailable', reason: COULD_NOT_ASK };
      }
      if (answer.state === 'waiting') {
        // Submitted and not yet final. Nothing is wrong and nothing is proven.
        return { outcome: 'unavailable', reason: NOT_FINALISED };
      }
      if (answer.state === 'final-not-data') {
        return { outcome: 'not-an-anchor', reason: COULD_NOT_ASK };
      }

      const facts = factsFrom(answer.data);
      if (facts.outcome !== 'ok') {
        return { outcome: 'not-an-anchor', reason: facts.reason };
      }
      return { outcome: 'registered', facts: facts.value };
    } finally {
      // Nothing should keep the process alive because somebody read the log.
      deadline.stop();
    }
  };

  return {
    standing: async (entries) => {
      const latest = await index.latest();
      if (latest.outcome !== 'ok') {
        // An index that cannot be read is not "nothing anchored": saying so
        // would report an anchored record as unanchored.
        return { outcome: 'unconfirmed', reason: latest.reason };
      }
      if (latest.value === null) {
        return { outcome: 'none' };
      }
      return anchorStanding(entries, {
        anchor: latest.value,
        onChain: await asked(latest.value.transaction),
      });
    },
  };
}
