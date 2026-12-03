/**
 * Writing an anchor: the record's head onto the chain, and back off it again
 * before anything is believed.
 *
 * **Nothing is indexed until the chain has confirmed it.** The sequence is
 * submit, wait for finalisation under our own deadline, read the registered
 * bytes back, compare them to the bytes that were sent, and only then append to
 * the index. So an indexed anchor always exists and always holds what the index
 * says it holds, and a standing never rests on a hopeful write.
 *
 * **The submitting is behind a seam.** `AnchorSubmitter` is two methods, which
 * is what lets every case here — the deadline, a read-back that differs, a
 * submit that throws — be tested without a key, a node or a testnet. The real
 * implementation of that seam lives in `anchor-node.ts`; nothing in this file
 * imports the Concordium SDK.
 *
 * **The deadline is ours.** The research this reuses returned the moment it had
 * submitted and left callers to poll, unbounded in two of its three. Here the
 * wait is bounded by a setting, and giving up says so rather than reporting the
 * record as contradicted — not knowing is its own answer.
 *
 * See `openspec/changes/log-anchor/specs/trust-anchor/spec.md`.
 */

import type { Anchor } from '@voxel-guard/shared-types';

import { anchorBytes, ANCHOR_VERSION, factsFrom } from './anchor-bytes.js';
import type { AnchorIndex } from './anchor-index.js';
import type { TrustLog } from './log.js';
import type { SigningQueue } from './signing-queue.js';

/**
 * How often to ask whether a submitted transaction has finalised.
 *
 * One second, as the research's own loops used. The register-data transaction
 * it measured finalised in about seven.
 */
export const FINALIZATION_POLL_MS = 1000;

/** What the chain holds for a transaction we submitted. */
export type RegisteredData =
  | { readonly state: 'final'; readonly data: Uint8Array }
  /** Finalised, and not a data registration — so not one of ours. */
  | { readonly state: 'final-not-data' }
  /** Submitted and not yet in a finalised block, or not yet seen at all. */
  | { readonly state: 'waiting' };

/**
 * The two things this module needs the chain for, and nothing else.
 *
 * Narrower than the SDK on purpose: it is the seam the deadline and the
 * read-back comparison are tested through, so those are exercised for real
 * rather than stood in for.
 */
export type AnchorSubmitter = {
  /**
   * Build, sign and submit a register-data transaction carrying these bytes,
   * and answer its transaction hash. May throw; the writer handles it.
   */
  readonly submit: (data: Uint8Array) => Promise<string>;
  /** What the chain holds for that transaction. May throw; handled. */
  readonly registered: (transaction: string) => Promise<RegisteredData>;
};

export type AnchorWriting =
  | { readonly outcome: 'anchored'; readonly anchor: Anchor }
  /** An empty record. Nothing was submitted and nothing is wrong. */
  | { readonly outcome: 'nothing-to-anchor' }
  | { readonly outcome: 'failed'; readonly reason: string };

export type AnchorWriter = {
  /** Anchor the record as it stands. Never throws. */
  readonly write: () => Promise<AnchorWriting>;
};

/** Short, written by us. Never a node's message, which can carry an address. */
const NO_HEAD = 'the record could not be read';
const NO_INDEX = 'the anchor index could not be read';
const NOT_SUBMITTED = 'the anchor could not be submitted';
const TIMED_OUT = 'the anchor did not finalise in time';
const DID_NOT_MATCH = 'the registered bytes are not the bytes that were sent';
const NOT_INDEXED = 'the anchor was written but could not be indexed';

/**
 * Our own deadline, and never a timer left behind.
 *
 * Copied rather than imported *across packages*, as `agent/src/chain.ts` and
 * `packages/concordium-registry` each do: the reasons a wait failed are written
 * locally, in words we chose. `unref` so that waiting for a block can never be
 * what keeps the process alive.
 *
 * **Exported, because `age-proof.ts` waits for a finalisation too.** That is the
 * same wait on the same chain from the same process, so a third copy inside one
 * workspace would be two implementations of one deadline that could drift. What
 * stays local to each caller is the *reason* a wait ended, which is the part the
 * note above is actually about.
 */
export function giveUpAfter(ms: number): {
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

/** A pause between asks, which also must not hold the process open. */
export function pause(ms: number): Promise<'waited'> {
  return new Promise<'waited'>((resolve) => {
    const timer = setTimeout(() => {
      resolve('waited');
    }, ms);
    timer.unref();
  });
}

/** Byte-for-byte, which is the only comparison worth making here. */
function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) {
    return false;
  }
  return left.every((byte, index) => byte === right[index]);
}

export function createAnchorWriter(parts: {
  readonly log: Pick<TrustLog, 'head'>;
  readonly index: AnchorIndex;
  readonly submitter: AnchorSubmitter;
  /** Shared with the facilitator. See `signing-queue.ts`. */
  readonly queue: SigningQueue;
  readonly finalizationTimeoutMs: number;
  /** Settable so a test does not have to sleep for real. */
  readonly pollMs?: number;
}): AnchorWriter {
  const { log, index, submitter, queue, finalizationTimeoutMs } = parts;
  const pollMs = parts.pollMs ?? FINALIZATION_POLL_MS;

  /**
   * Wait for the bytes to come back, or give up saying so.
   *
   * An ask that throws is retried rather than ending the wait: a node that
   * blinks should not lose an anchor that is already submitted and already
   * paid for. The deadline is what ends this, in every path.
   */
  const settled = async (transaction: string, sent: Uint8Array): Promise<AnchorWriting | null> => {
    const deadline = giveUpAfter(finalizationTimeoutMs);
    try {
      for (;;) {
        const answer = await Promise.race([
          submitter.registered(transaction).catch((): RegisteredData => ({ state: 'waiting' })),
          deadline.expired,
        ]);
        if (answer === 'timeout') {
          return { outcome: 'failed', reason: TIMED_OUT };
        }
        if (answer.state === 'final-not-data') {
          return { outcome: 'failed', reason: DID_NOT_MATCH };
        }
        if (answer.state === 'final') {
          return sameBytes(answer.data, sent) ? null : { outcome: 'failed', reason: DID_NOT_MATCH };
        }
        if ((await Promise.race([pause(pollMs), deadline.expired])) === 'timeout') {
          return { outcome: 'failed', reason: TIMED_OUT };
        }
      }
    } finally {
      // Nothing should keep the process alive because somebody anchored once.
      deadline.stop();
    }
  };

  const write = async (): Promise<AnchorWriting> => {
    const head = await log.head();
    if (head.outcome !== 'ok') {
      return { outcome: 'failed', reason: NO_HEAD };
    }
    if (head.value.seq === 0) {
      // A record of nothing has nothing to pin. Not a failure: there is simply
      // no claim an anchor could make about it.
      return { outcome: 'nothing-to-anchor' };
    }

    const latest = await index.latest();
    if (latest.outcome !== 'ok') {
      // Anchoring without knowing the previous anchor would write a `prev` of
      // null and break the back-chain at that point — the one thing that makes
      // anchors findable without this file.
      return { outcome: 'failed', reason: NO_INDEX };
    }

    const bytes = anchorBytes({
      version: ANCHOR_VERSION,
      seq: head.value.seq,
      hash: head.value.hash,
      previous: latest.value?.transaction ?? null,
    });
    if (bytes.outcome !== 'ok') {
      return { outcome: 'failed', reason: bytes.reason };
    }

    // The queue is held across submission and released here, before the wait
    // below. See `signing-queue.ts` for why that line is where it is.
    let transaction: string;
    try {
      transaction = await queue(() => submitter.submit(bytes.value));
    } catch {
      return { outcome: 'failed', reason: NOT_SUBMITTED };
    }

    const problem = await settled(transaction, bytes.value);
    if (problem !== null) {
      return problem;
    }

    // Read from the bytes the chain gave back rather than from the head read
    // earlier, so what is indexed is what was actually registered.
    const confirmed = factsFrom(bytes.value);
    if (confirmed.outcome !== 'ok') {
      return { outcome: 'failed', reason: DID_NOT_MATCH };
    }

    const anchor: Anchor = {
      seq: confirmed.value.seq,
      hash: confirmed.value.hash,
      transaction,
    };
    const appended = await index.append(anchor);
    if (appended.outcome !== 'ok') {
      // The anchor exists on chain and this server has lost its note of it.
      // Said plainly rather than reported as success: the next anchor's
      // back-link will be wrong, and that is worth knowing about.
      return { outcome: 'failed', reason: NOT_INDEXED };
    }

    return { outcome: 'anchored', anchor };
  };

  return { write };
}
