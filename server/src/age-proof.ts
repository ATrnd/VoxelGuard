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
 * One statement as a presentation *proves* it, rather than as a request asks
 * for it.
 *
 * The difference is the whole of {@link disclosedIn}: a request asks with
 * `RevealAttribute` and a presentation answers with `AttributeValue`, carrying
 * the value. So the shape to look for on the way back is not the shape we
 * refuse on the way out.
 */
export type ProvenStatement = VerifiablePresentationV1.AtomicStatementV1;

/**
 * What the library concluded, before we decide what to call it.
 *
 * Deliberately **not** an {@link AgeOutcome}: `rejected` here means the library
 * returned a failure, which is not yet the same as the proof being bad. See
 * {@link createAgeJudging} for why that distinction is the most important thing
 * in this file.
 */
export type AgeChecked =
  | {
      readonly outcome: 'checked';
      /** The hash of the audit record, which is all we ever keep of it. */
      readonly recordHash: string;
      /**
       * The audit anchor's bytes, ready to register.
       *
       * Encoded here rather than by us: the format is the library's, and
       * rebuilding CBOR from {@link recordHash} would be a second
       * implementation of somebody else's encoding that could drift from it.
       * The two agree by construction, and a test asserts it.
       */
      readonly auditAnchor: Uint8Array;
      /** What the presentation proved, for {@link disclosedIn} to read. */
      readonly proven: readonly ProvenStatement[];
    }
  | { readonly outcome: 'rejected'; readonly reason: string };

/**
 * The two things judging needs the chain for, and nothing else.
 *
 * Narrower than the SDK on purpose, exactly as `AnchorSubmitter` is: it is the
 * seam the whole of {@link createAgeJudging}'s mapping is tested through, so
 * every path — including the ones that must never say `failed` — is exercised
 * for real with no network.
 */
export type AgeChecker = {
  /**
   * Whether the node is answering at all. Should not throw; a throw is read as
   * "not answering", because that is what it means.
   */
  readonly answering: () => Promise<boolean>;
  /** Judge the presentation against the request. May throw; handled. */
  readonly check: (
    request: VerificationRequestV1.Type,
    presentation: VerifiablePresentationV1.JSON,
  ) => Promise<AgeChecked>;
};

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

/**
 * The statement type a disclosed value arrives as.
 *
 * Not in the SDK's `StatementTypes` enum, which describes what a request may
 * *ask*; this is what a presentation *answers* with when it discloses. A plain
 * literal, matched against the SDK's own type so a rename there fails here.
 */
const DISCLOSED: ProvenStatement['type'] = 'AttributeValue';

/**
 * The attribute a presentation disclosed, or `null` when it disclosed nothing.
 *
 * **This is a second line, and today the library also catches it.** The SDK's
 * own comparison requires a request's `RevealAttribute` to be answered by an
 * `AttributeValue` and an `AttributeInRange` by an `AttributeInRange`, so a
 * disclosure arriving against our range-only request would already be rejected
 * as a mismatch. That is not a reason to leave this out: asking for no
 * disclosure is not the same as refusing one that arrives, the guarantee should
 * not rest on another library's comparison staying exactly this strict, and the
 * cost here is one loop.
 *
 * **It never reads the value.** Only the tag is returned, because a refusal
 * that quoted the value would be the leak it exists to prevent.
 */
export function disclosedIn(proven: readonly ProvenStatement[]): string | null {
  for (const statement of proven) {
    if (statement.type === DISCLOSED) {
      return statement.attributeTag;
    }
  }
  return null;
}

/**
 * Short, written by us. Never a node's message or a library's.
 *
 * A library error can carry a block hash, a credential identifier or an
 * address, and these reasons are written into an append-only record and handed
 * to a browser. So the reason a player sees is one of ours, and the detail
 * stays in the server's own output.
 */
const NODE_SILENT = 'the chain could not be asked about the proof';
const TOO_SLOW = 'the chain did not answer about the proof in time';
const UNEXPECTED = 'the proof could not be judged';
const PROOF_REJECTED = 'the proof did not hold';
const DISCLOSED_A_VALUE = 'the proof disclosed an attribute value';

/**
 * Judging, and the one distinction that matters.
 *
 * `createChecked` answers a failure for a bad proof **and** for a node it could
 * not reach — the anchor check and the claims check both catch their own
 * network errors and turn them into the same shape. Mapping that shape straight
 * to `failed` would have the server tell a player they are not old enough
 * because a node timed out. That is a lie about a person, and it is worse than
 * an outage.
 *
 * So the node is asked whether it is answering **before** judging and again
 * after any rejection, and the deadline is ours:
 *
 * - not answering, before or after ⇒ `unavailable`
 * - slower than the deadline ⇒ `unavailable`
 * - threw anything at all ⇒ `unavailable`
 * - rejected, with the node still answering ⇒ `failed`
 * - checked, and nothing disclosed ⇒ `passed`
 *
 * The asymmetry is deliberate: every doubt resolves to `unavailable`, which
 * claims nothing about the player and lets them try again, and only an answer
 * the node was demonstrably present for becomes `failed`.
 */
export function createAgeJudging(parts: {
  readonly checker: AgeChecker;
  readonly timeoutMs: number;
  /**
   * Where a passed check's audit anchor goes.
   *
   * **`void`, so that anchoring cannot decide an outcome.** A sink that
   * returned a promise would be one a caller could await, and a pass the server
   * verified must not become a failure because a notarisation did not go out.
   * Optional, because a server with nothing wired to anchor with still judges
   * proofs correctly — it simply writes no audit trail.
   */
  readonly auditAnchoring?: (bytes: Uint8Array) => void;
}): AgeJudging {
  const { checker, timeoutMs } = parts;

  // A throw is an answer: it means the node is not answering.
  const answering = (): Promise<boolean> => checker.answering().catch(() => false);

  return async (request, presentation): Promise<AgeOutcome> => {
    if (!(await answering())) {
      return { outcome: 'unavailable', reason: NODE_SILENT };
    }

    const deadline = giveUpAfter(timeoutMs);
    let checked: AgeChecked | 'timeout' | 'threw';
    try {
      checked = await Promise.race([
        checker.check(request, presentation).catch((): 'threw' => 'threw'),
        deadline.expired,
      ]);
    } finally {
      deadline.stop();
    }

    if (checked === 'timeout') {
      return { outcome: 'unavailable', reason: TOO_SLOW };
    }
    if (checked === 'threw') {
      // Anything unexpected at all. A judgement nobody understands is not a
      // judgement, and it is certainly not evidence about a player.
      return { outcome: 'unavailable', reason: UNEXPECTED };
    }

    if (checked.outcome === 'rejected') {
      // The rejection may have *been* the node failing, caught inside the
      // library and handed back in the same shape as a bad proof. Asking again
      // is what tells the two apart, and the benefit of the doubt goes to the
      // player.
      if (!(await answering())) {
        return { outcome: 'unavailable', reason: NODE_SILENT };
      }
      return { outcome: 'failed', reason: PROOF_REJECTED };
    }

    const disclosed = disclosedIn(checked.proven);
    if (disclosed !== null) {
      // Verified, and still refused. Nothing about the value is recorded — not
      // even in the reason, which names no tag either, because a tag in an
      // append-only record narrows what was disclosed. And no audit anchor is
      // written: there is nothing here worth notarising.
      return { outcome: 'failed', reason: DISCLOSED_A_VALUE };
    }

    // After the pass is decided and never before it. Returns at once; a
    // notarisation that cannot be written is reported where it is written from,
    // and the outcome below is unaffected either way.
    parts.auditAnchoring?.(checked.auditAnchor);

    return {
      outcome: 'passed',
      anchorTransaction: request.transactionRef.toJSON(),
      recordHash: checked.recordHash,
    };
  };
}
