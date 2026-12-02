/**
 * The record of what the server witnessed, and whether it still holds together.
 *
 * Shared because the server writes these and the harness reads them. The rules
 * about what an entry *means* stay where they belong: hashing and verification
 * are the server's, and nothing here can do either — see the note on
 * {@link LogPayload} about why a list of payload kinds cannot live in this
 * package.
 *
 * **Who writes a record decides what it is worth.** A hash chain protects a
 * record from being edited afterwards; it says nothing about whether the record
 * was true when written. So the only entries worth chaining are ones written by
 * the party that saw the thing — which for a verification, a payment and a
 * delivery is the server, because it did the work and holds the answer
 * first-hand. {@link LogSource} is how an entry says which it is, and it is
 * covered by the entry's hash so that provenance cannot be edited quietly.
 *
 * The shapes make three mistakes unrepresentable:
 *
 * - **A verdict cannot carry an outage's reason, and an outage cannot carry
 *   checks.** So a check that could not be run can never be read as evidence
 *   about an agent.
 * - **A payment that went through cannot be described as failed.** `paid` and
 *   `pending` carry a transaction; the rest carry a reason and no transaction.
 * - **No entry can state a role.** There is no field for one. A role is a
 *   conclusion drawn from the checks, and a record holding both the conclusion
 *   and its evidence invites the two to disagree.
 */

import type { VerificationCheck } from './verification.js';

/**
 * Plain data, as a record can hold it.
 *
 * Declared here rather than imported for the same reason `Branded` is: this
 * package depends on nothing. Unlike a brand this is safe to declare
 * twice — it is structural and has no `unique symbol`, so this and
 * `web/src/shared`'s are the same type and accept each other's values.
 */
type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/**
 * Where an entry came from.
 *
 * - `server-observed` — the server did the work and wrote the entry itself.
 *   Nothing relayed it.
 * - `browser-reported` — another party told the server this happened. A claim,
 *   not an observation, and weighed accordingly by whoever reads it.
 *
 * Both values are named from the outset although only the first is ever
 * written today, so that the change which adds the second adds a *writer*
 * rather than widening a type that entries have already been hashed against.
 */
export type LogSource = 'server-observed' | 'browser-reported';

/**
 * A verification the server performed.
 *
 * Identified by the claimed token, because that is what the server was given.
 * It does not know the round or which agent the game has in mind, and it should
 * not: the round is the game's bookkeeping. The consequence is that this record
 * is a faithful account of the server's work and not yet a narrative of a
 * round — nothing here says which pick preceded which verification.
 */
export type VerificationPayload =
  | {
      readonly kind: 'verification';
      /** `null` when the claim named no token, which is a thing that happens. */
      readonly claimedToken: string | null;
      readonly outcome: 'passed' | 'failed';
      /** What was examined, and which part of it held. Never a role. */
      readonly checks: readonly VerificationCheck[];
    }
  | {
      readonly kind: 'verification';
      readonly claimedToken: string | null;
      readonly outcome: 'unavailable';
      /** Why no verdict was reached. There is nowhere here to put checks. */
      readonly reason: string;
    };

/**
 * A payment the server made, or later resolved.
 *
 * The transaction is recorded and no account is: a transaction is a public
 * pointer to something that happened, whereas a payee or payer address is a
 * machine identity with no business in a game's record. `unknown` is here
 * because resolving a payment is work the server witnessed, even when the
 * answer is that nothing can be said about it.
 */
export type PaymentPayload =
  | {
      readonly kind: 'payment';
      readonly order: string;
      readonly amountAtomic: string;
      readonly outcome: 'paid';
      readonly transaction: string;
    }
  | {
      readonly kind: 'payment';
      readonly order: string;
      readonly amountAtomic: string;
      readonly outcome: 'pending';
      readonly transaction: string;
      readonly reason: string;
    }
  | {
      readonly kind: 'payment';
      readonly order: string;
      readonly amountAtomic: string;
      readonly outcome: 'failed' | 'refused' | 'unknown';
      readonly reason: string;
    };

/**
 * A delivery the server kept, served or refused.
 *
 * **It names the order and never the delivery's own reference.** The reference
 * is the order today, so recording it would add nothing; it is also required to
 * become unguessable before the server faces anyone but one local player, and
 * an append-only record cannot give back a value that later turns into a
 * secret. See `docs/handoff/obligations.md`, "A delivery's reference is
 * guessable".
 */
export type DeliveryPayload =
  | {
      readonly kind: 'delivery';
      readonly order: string;
      readonly what: 'kept';
    }
  | {
      /**
       * Paid for, and not kept.
       *
       * The worst outcome the server has: the money moved and what it bought
       * was not held onto. Recorded as its own thing rather than left out,
       * because a record that goes quiet exactly when the expensive failure
       * happens is worse than no record.
       */
      readonly kind: 'delivery';
      readonly order: string;
      readonly what: 'not-kept';
      readonly reason: string;
    }
  | {
      readonly kind: 'delivery';
      readonly order: string;
      readonly what: 'served';
      readonly form: 'view' | 'download';
    }
  | {
      readonly kind: 'delivery';
      readonly order: string;
      readonly what: 'refused';
      readonly reason: string;
    };

/**
 * What an entry is about.
 *
 * **The runtime list of these kinds is the server's, not this package's.** A
 * `const` array is JavaScript, and this package ships none — which is what
 * makes "no logic here" true rather than merely asked for. The server declares
 * the list and keeps it in step with this type by assertion.
 */
export type LogPayload = VerificationPayload | PaymentPayload | DeliveryPayload;

/**
 * One record, and its place in the chain.
 *
 * `hash` covers `seq`, `prev`, `source` and `payload` — everything but itself.
 * Hashing the source is what stops provenance being changed without breaking a
 * link; hashing the position is what stops an entry being moved.
 */
export type LogEntry = {
  /** Its position in the chain. The first entry recorded is 1. */
  readonly seq: number;
  /** The hash of the entry before it, or the fixed anchor for the first. */
  readonly prev: string;
  readonly source: LogSource;
  readonly payload: LogPayload;
  /** Over everything above, and not over itself. */
  readonly hash: string;
};

/**
 * How a chain fails.
 *
 * `link-points-elsewhere` is kept apart from `position-missing` because they
 * say different things: the first is an entry grafted in or re-pointed with its
 * hash recomputed to match, the second is that the record stops running in
 * order at all.
 *
 * `position-missing` deliberately covers both a removed entry and a reordered
 * one. At the first break those are the same evidence — an entry whose own hash
 * is sound sitting in a place that is not its own — because the position is
 * inside the hashed bytes. Telling them apart would mean reading past the first
 * break, which is the one thing worth reporting.
 *
 * `entry-unreadable` is a different kind of damage: a line that is not an entry
 * at all, which is what a write interrupted part-way leaves behind. It is kept
 * separate because, unlike the two above, it genuinely is distinguishable —
 * a crash mid-append and a deletion are different diagnoses.
 */
export type LogProblem =
  | 'contents-do-not-match-hash'
  | 'link-points-elsewhere'
  | 'position-missing'
  | 'first-entry-not-anchored'
  | 'entry-unreadable';

/**
 * Whether a chain holds together, and where it stops if not.
 *
 * `broken` names the **earliest** failure, because every entry after an edited
 * one fails too and reporting all of them says less than reporting the first.
 *
 * What `intact` does and does not mean: the entries are consistent with each
 * other. It is not a claim that they are the entries that were written —
 * anyone able to edit one entry can rehash every entry after it and present an
 * intact chain. Closing that needs the latest hash kept somewhere its holder
 * cannot rewrite, which is `log-anchor`'s job and not this record's.
 */
export type LogVerdict =
  | { readonly outcome: 'intact'; readonly entries: number }
  | { readonly outcome: 'broken'; readonly at: number; readonly problem: LogProblem };

/**
 * The record as it is handed to a reader.
 *
 * The two travel together deliberately: entries shown without a verdict invite
 * being read as trustworthy, which is the one mistake this whole record exists
 * to prevent.
 */
export type LogView = {
  readonly entries: readonly LogEntry[];
  readonly verdict: LogVerdict;
};

/** Compile-time proof that an entry survives the record's JSON round trip. */
export type LogEntryIsRecordable = AssertRecordable<LogEntry>;

/** Compile-time proof that each payload kind survives it too. */
export type LogPayloadIsRecordable = AssertRecordable<LogPayload>;

/** Compile-time proof that a verdict, and the view carrying it, survive it. */
export type LogVerdictIsRecordable = AssertRecordable<LogVerdict>;
export type LogViewIsRecordable = AssertRecordable<LogView>;
