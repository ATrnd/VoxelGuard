/**
 * Beginning an age check: the request, anchored to the chain before the wallet
 * is ever shown it.
 *
 * **Why an anchor is not optional here.** A V1 verification request carries the
 * transaction that anchors it as a required field, and the wallet builds its
 * presentation with `createFromAnchor`, which refuses a request whose anchor is
 * not *finalised*. So this is not notarisation we chose to add on the way past:
 * without it there is no request to put to a wallet at all. The consequence is
 * that beginning a check is slow — about seven seconds on testnet, which is the
 * chain's wait and not ours — and that the deadline below is the difference
 * between a clear refusal and a player staring at a wallet error.
 *
 * **Nothing here signs.** The bytes go out through the same
 * {@link AnchorSubmitter} the record's own anchors use, inside the same signing
 * queue, because the facilitator account signs payments too and two
 * transactions built against one nonce means one of them is rejected — and a
 * payment must never be the one that loses. The SDK offers
 * `VerificationRequestV1.createAndAnchor`, which would do all of this in one
 * call; it reads the account's next nonce and signs on its own behalf, outside
 * the queue, so it is exactly the race the queue exists to prevent. It is not
 * used, and `age-proof.source.test.ts` is what keeps that true rather than
 * remembered.
 *
 * **Nothing here knows a node exists.** The chain is reached only through the
 * submitter seam, so every path in this file — including the deadline and the
 * refusals — is exercised in tests with no network and nothing spent.
 */

import { TransactionHash } from '@concordium/web-sdk';
import type { VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome, AgeSessionRef } from '@voxel-guard/shared-types';

import { ageClaims, ageContext, disclosureIn, type NewAgeNonce } from './age-claims.js';
import { giveUpAfter, pause, type AnchorSubmitter, type RegisteredData } from './anchor.js';
import { MAX_REGISTER_DATA_BYTES } from './anchor-bytes.js';
import type { Network } from './config.js';
import type { SigningQueue } from './signing-queue.js';

/**
 * How often the chain is asked whether the request anchor has finalised.
 *
 * The same interval the record's anchor uses, for the same reason: a
 * register-data transaction was observed finalising in about seven seconds, so
 * asking once a second is often enough to feel immediate and rare enough not to
 * hammer a node.
 */
export const AGE_ANCHOR_POLL_MS = 1000;

/** Minting one session. See `age-session-ref.ts` for the real one. */
export type NewAgeSession = () => AgeSessionRef;

/**
 * What beginning a check answers.
 *
 * `refused` carries a reason and **no session**, so a caller cannot hold on to
 * a half-begun check: if there is no request to put to a wallet there is
 * nothing for a session to name.
 */
export type AgeBeginning =
  | {
      readonly outcome: 'begun';
      readonly session: AgeSessionRef;
      /** Hand this to the wallet. Its anchor is finalised by the time it exists. */
      readonly request: VerificationRequestV1.Type;
    }
  | { readonly outcome: 'refused'; readonly reason: string };

/**
 * Judging a presentation against the request it answers.
 *
 * Declared here with {@link AgeBeginning}'s half of the port so that `http.ts`
 * depends on one shape; implemented in `age-proof-node.ts`, which is the only
 * file that holds a node client.
 */
export type AgeJudging = (
  request: VerificationRequestV1.Type,
  presentation: VerifiablePresentationV1.JSON,
) => Promise<AgeOutcome>;

/** The whole port the server is wired to. */
export type AgeProof = {
  readonly begin: () => Promise<AgeBeginning>;
  readonly judge: AgeJudging;
};

/** Just the half this module builds. */
export type AgeRequests = Pick<AgeProof, 'begin'>;

/**
 * Short, written by us.
 *
 * Never a node's message: those can carry an account address, and the whole
 * point of this change is that an age check publishes nothing about anybody.
 */
const NOT_SUBMITTED = 'the request anchor could not be submitted';
const TIMED_OUT = 'the request anchor did not finalise in time';
const NOT_DATA = 'the request anchor transaction is not a data registration';
const TOO_LONG = 'the request anchor is too long to register';

export function createAgeRequests(parts: {
  readonly network: Network;
  readonly minimumAge: number;
  readonly identityProviders: readonly number[];
  readonly submitter: AnchorSubmitter;
  /** Shared with the facilitator and the record's anchors. See `signing-queue.ts`. */
  readonly queue: SigningQueue;
  readonly newSession: NewAgeSession;
  readonly newNonce: NewAgeNonce;
  readonly anchorTimeoutMs: number;
  /** Settable so a test does not have to sleep for real. */
  readonly pollMs?: number;
}): AgeRequests {
  const { network, minimumAge, identityProviders, submitter, queue, newSession, newNonce } = parts;
  const pollMs = parts.pollMs ?? AGE_ANCHOR_POLL_MS;

  /**
   * Wait for the anchor to finalise, or give up saying so.
   *
   * An ask that throws is retried rather than ending the wait: a node that
   * blinks should not throw away an anchor already submitted and already paid
   * for. The deadline is what ends this, on every path.
   *
   * Unlike the record's anchor, the bytes are **not** read back and compared.
   * There is nothing to compare them against that would tell us anything: the
   * anchored bytes are a hash of the request we are about to build, so a
   * mismatch would mean the chain returned somebody else's transaction for our
   * hash. What matters here is only that the transaction is final, because that
   * is the one thing the wallet checks before it will answer.
   */
  const finalised = async (transaction: string): Promise<string | null> => {
    const deadline = giveUpAfter(parts.anchorTimeoutMs);
    try {
      for (;;) {
        const answer = await Promise.race([
          submitter.registered(transaction).catch((): RegisteredData => ({ state: 'waiting' })),
          deadline.expired,
        ]);
        if (answer === 'timeout') {
          return TIMED_OUT;
        }
        if (answer.state === 'final-not-data') {
          return NOT_DATA;
        }
        if (answer.state === 'final') {
          return null;
        }
        if ((await Promise.race([pause(pollMs), deadline.expired])) === 'timeout') {
          return TIMED_OUT;
        }
      }
    } finally {
      // Nothing should keep the process alive because somebody proved their age.
      deadline.stop();
    }
  };

  const begin = async (): Promise<AgeBeginning> => {
    const session = newSession();
    const claims = ageClaims(network, minimumAge, identityProviders);

    // Before anything is anchored, and before any wallet is approached. The
    // check should never find anything — `ageClaims` builds one range statement
    // and has no way to ask for a value — which is why it is asked rather than
    // assumed. A disclosure that reached the chain would be permanent.
    const disclosure = disclosureIn(claims);
    if (disclosure !== null) {
      return { outcome: 'refused', reason: disclosure };
    }

    const context = ageContext(session, newNonce(), minimumAge);
    const bytes = VerificationRequestV1.createAnchor(context, claims);

    // A register-data transaction carries at most 256 bytes and this anchor is
    // about sixty, so this is headroom rather than a limit anybody runs into.
    // Checked anyway, because the alternative to refusing here is a transaction
    // the node rejects after the fee has been committed to.
    if (bytes.byteLength > MAX_REGISTER_DATA_BYTES) {
      return { outcome: 'refused', reason: TOO_LONG };
    }

    // The queue is held across building, signing and submitting, and released
    // here — before the wait below. The account's next position is spent at
    // submission, so nothing after that needs the queue, and a payment must
    // never wait on an age check's finalisation.
    let transaction: string;
    try {
      transaction = await queue(() => submitter.submit(bytes));
    } catch {
      return { outcome: 'refused', reason: NOT_SUBMITTED };
    }

    const problem = await finalised(transaction);
    if (problem !== null) {
      // The fee is spent and the request is useless: the wallet would refuse it.
      // Said plainly rather than handed out hopefully.
      return { outcome: 'refused', reason: problem };
    }

    return {
      outcome: 'begun',
      session,
      request: VerificationRequestV1.create(context, claims, transactionFrom(transaction)),
    };
  };

  return { begin };
}

/**
 * The submitter answers a transaction hash as a string; the SDK wants its own
 * type. Parsed rather than cast, so a hash that is not one fails here.
 */
function transactionFrom(transaction: string): Parameters<typeof VerificationRequestV1.create>[2] {
  return TransactionHash.fromHexString(transaction);
}
