/**
 * Noting down what the server just did, in a way that cannot cost it anything.
 *
 * **Recording happens after the work and never in front of it.** {@link note}
 * returns immediately, having started the append and not waited for it. The
 * answer is already written by the time it is called, so a slow disk, a full
 * disk, a log that refuses the payload or one that throws outright cannot
 * block, delay, change or fail a verification, a payment or a delivery.
 *
 * That is not a nicety. `createKeepReport` in `paying.ts` runs *after real
 * money has moved*, and the comment there is the whole argument: an exception
 * escaping at that point would turn a payment that succeeded into a `500` for
 * the browser. A record is worth strictly less than the work it describes, and
 * is never allowed to put it at risk.
 *
 * The price of that is a gap nothing can see. An answer the server gave and
 * could not record leaves no trace, and the chain cannot show the hole because
 * positions are assigned at append and stay contiguous. Two things keep it from
 * being silent: every failure is reported through {@link createRecorder}'s
 * sink, which is the server's own output, and it is written down as a known
 * limit in `docs/handoff/obligations.md` rather than left to be discovered.
 *
 * {@link Recorder.drained} exists so a shutdown can let an in-flight append
 * finish instead of losing it. The tests use it too, which is a consequence of
 * it existing and not the reason.
 *
 * See openspec/changes/hash-chain-log/specs/server-runtime/spec.md.
 */

import type {
  AgeOutcome,
  AgeVerificationPayload,
  DeliveryPayload,
  LogPayload,
  PaymentPayload,
  PaymentRequest,
  PaymentOutcome,
  VerificationPayload,
  VerificationResult,
} from '@voxel-guard/shared-types';

import type { Form } from './delivery.js';
import type { TrustLog } from './log.js';

export type Recorder = {
  /**
   * Note one thing down. Returns at once, and never throws.
   *
   * Deliberately `void` rather than a promise: a caller that could await this
   * is a caller that might, and the whole guarantee is that nobody waits.
   */
  readonly note: (payload: LogPayload) => void;
  /** Wait for everything noted so far to settle. For shutdown, and for tests. */
  readonly drained: () => Promise<void>;
};

/**
 * What a verification entry says, given what the check actually found.
 *
 * The token is recorded exactly as it arrived, `null` included: a claim naming
 * no token is a request the server answered, and flattening it to an empty
 * string would record something that was never sent.
 */
export function verificationRecorded(
  claimedToken: string | null,
  result: VerificationResult,
): VerificationPayload {
  if (result.outcome === 'unavailable') {
    return { kind: 'verification', claimedToken, outcome: 'unavailable', reason: result.reason };
  }
  // The role is dropped on purpose — a role is a conclusion and the checks are
  // the evidence. So are `issues`, which are the registry's prose rather than
  // evidence. See design.md, "The record states no agent's role".
  return { kind: 'verification', claimedToken, outcome: result.outcome, checks: result.checks };
}

/**
 * What a payment entry says.
 *
 * `amountAtomic` is **the amount the request named**, not a price the server
 * re-derived. Usually they agree, because `/pay` refuses a mismatch loudly; a
 * refusal may be precisely because they did not, and in that case this records
 * what was asked for, which is the thing worth knowing.
 */
export function paymentRecorded(request: PaymentRequest, outcome: PaymentOutcome): PaymentPayload {
  const order = request.order;
  const amountAtomic = request.amountAtomic;

  if (outcome.outcome === 'paid') {
    return {
      kind: 'payment',
      order,
      amountAtomic,
      outcome: 'paid',
      transaction: outcome.transaction,
    };
  }
  if (outcome.outcome === 'pending') {
    return {
      kind: 'payment',
      order,
      amountAtomic,
      outcome: 'pending',
      transaction: outcome.transaction,
      reason: outcome.reason,
    };
  }
  return { kind: 'payment', order, amountAtomic, outcome: outcome.outcome, reason: outcome.reason };
}

/** A report kept against the order that paid for it. */
export function deliveryKept(order: string): DeliveryPayload {
  return { kind: 'delivery', order, what: 'kept' };
}

/** Paid for and not kept: the one failure that costs money and leaves nothing. */
export function deliveryNotKept(order: string, reason: string): DeliveryPayload {
  return { kind: 'delivery', order, what: 'not-kept', reason };
}

/**
 * A report actually handed over.
 *
 * Takes the order, not the delivery's reference. They are the same string
 * today, and `docs/handoff/obligations.md` requires the reference to become
 * unguessable — at which point this must be given the order separately rather
 * than quietly starting to record a secret.
 */
export function deliveryServed(order: string, form: Form): DeliveryPayload {
  return { kind: 'delivery', order, what: 'served', form };
}

/** Asked for, and the server does not hold it. */
export function deliveryRefused(order: string, reason: string): DeliveryPayload {
  return { kind: 'delivery', order, what: 'refused', reason };
}

/**
 * An age check the server judged.
 *
 * **It takes the outcome and nothing else**, which is the whole of its safety:
 * there is no session to pass in and so none to record. The session reference
 * is what an unlocked feature is asked for, and a value written into an
 * append-only record can never be taken back if it later turns out to unlock
 * something — the reasoning `deliveryServed` gives about a delivery's
 * reference, except that a session unlocks something *now* rather than one day.
 *
 * The outcome itself has nowhere to put a date of birth or an attribute value,
 * so nothing personal can reach this function to be dropped: it was never
 * carried. A pass records the request anchor's transaction and the audit
 * record's hash, which together let a reader confirm a check happened without
 * being shown who it was about.
 */
export function ageVerificationRecorded(outcome: AgeOutcome): AgeVerificationPayload {
  if (outcome.outcome === 'passed') {
    return {
      kind: 'age-verification',
      outcome: 'passed',
      anchorTransaction: outcome.anchorTransaction,
      recordHash: outcome.recordHash,
    };
  }
  // `failed` and `unavailable` are kept apart rather than flattened, because a
  // node that could not be asked is not a player who is too young, and a
  // record that conflated them would be a record of an accusation nobody made.
  return { kind: 'age-verification', outcome: outcome.outcome, reason: outcome.reason };
}

/**
 * A recorder over a log.
 *
 * `report` is the server's own output — the one place an outage already speaks
 * up. It is handed in rather than reached for so that a test can read what was
 * said without listening to the console.
 */
export function createRecorder(
  log: Pick<TrustLog, 'record'>,
  report: (message: string) => void,
): Recorder {
  // Everything noted so far, so a shutdown can wait for it. Never rejects:
  // every failure is turned into a report below.
  let pending: Promise<unknown> = Promise.resolve();

  const note = (payload: LogPayload): void => {
    let started: Promise<unknown>;
    try {
      started = log.record(payload).then(
        (outcome) => {
          if (outcome.outcome !== 'ok') {
            // The reason is our own short text, so this names what went wrong
            // and never a value out of the payload.
            report(`the log did not record an entry: ${outcome.reason}`);
          }
        },
        () => {
          report('the log failed while recording an entry');
        },
      );
    } catch {
      // A `record` that throws before returning a promise must not reach the
      // caller either — the caller has already answered and may have spent
      // money.
      report('the log failed while recording an entry');
      started = Promise.resolve();
    }

    pending = Promise.all([pending, started]).then(() => undefined);
  };

  return {
    note,
    drained: (): Promise<void> => pending.then(() => undefined),
  };
}
