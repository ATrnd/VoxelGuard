/**
 * The record's head, written where the party holding the record cannot rewrite
 * it, and what that is worth.
 *
 * Shared because the server writes these and the harness reads them. Everything
 * that *does* anything — building the bytes, signing, submitting, reading back,
 * deciding a standing — is the server's, and nothing here can do any of it.
 *
 * **Why an anchor exists at all.** A hash chain proves that a record is
 * consistent with itself and nothing more: anybody able to edit one entry can
 * rehash every entry after it and present a chain that reads intact. The only
 * way out is to put the latest hash somewhere its holder cannot reach, which is
 * what a `register-data` transaction on Concordium is for. See
 * {@link AnchorStanding} for the four things that can then be said, and the one
 * of them that is an accusation.
 *
 * **What an anchor deliberately does not carry.** No order reference, no
 * delivery reference, no account address. The anchored hash already commits to
 * every entry up to its position, order references included, so naming one in
 * the clear adds nothing a reader could not already check by reading the record
 * — while a chain is public and permanent, and an order reference is what
 * fetches the report bought for it. `trust-log` refuses a payload carrying an
 * address or a URL for the same kind of reason; this is that principle at the
 * one place in the project that writes to a public ledger.
 */

import type { LogView } from './trust-log.js';

/**
 * Plain data, as a transaction and a file can hold it.
 *
 * Declared here rather than imported for the reason the whole package is: it
 * depends on nothing. Safe to declare twice because it is structural and holds
 * no `unique symbol` — this and `trust-log.ts`'s are the same type.
 */
type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/** Fails to compile unless `T` is `true`. The package's only way to assert. */
type AssertTrue<T extends true> = T;

/**
 * What an anchor's bytes say.
 *
 * These are the facts, not the bytes: the byte format — UTF-8 JSON, fixed key
 * order, `prev` omitted rather than null when there is no predecessor — is the
 * server's, because a format is a decision about encoding and this package
 * holds none.
 *
 * `version` is `1` rather than `number` so that a reader written against this
 * shape cannot be handed a later one by accident. A `register-data` transaction
 * carries at most 256 bytes and these facts use 167 of them, so there is room
 * for a version 2 — which is the whole reason the field is here.
 */
export type AnchorFacts = {
  readonly version: 1;
  /**
   * The position the anchor pins, which is the record's latest entry at the
   * moment it was written. The record may since have grown past it; see
   * {@link AnchorStanding}'s `beyond`.
   */
  readonly seq: number;
  /** The hash stored on the entry at that position. Never a rehash of it. */
  readonly hash: string;
  /**
   * The transaction of the anchor before this one, or `null` for the first.
   *
   * This is what makes the anchors a chain of their own. The server keeps an
   * index of its anchors, but an index is a convenience its holder can edit or
   * delete; a reader holding any one anchor's transaction can follow these
   * links back to the first with nothing but a node. Losing the index loses the
   * way of finding anchors, not the anchors.
   */
  readonly previous: string | null;
};

/**
 * An anchor the chain has confirmed.
 *
 * Only ever built after the transaction finalised *and* its bytes were read
 * back and found equal to the bytes that were sent — so an `Anchor` in hand is
 * never a hopeful one. An anchor that did not get that far does not become a
 * value with a sad field in it; it does not become a value at all.
 */
export type Anchor = {
  readonly seq: number;
  readonly hash: string;
  /** Where to look on chain. A public pointer, not a machine identity. */
  readonly transaction: string;
};

/**
 * What the chain says about the record.
 *
 * Four outcomes, and the shapes keep them from being confused:
 *
 * - `none` — nothing has been anchored. Carries nothing, because there is
 *   nothing to carry.
 * - `anchored` — the bytes were read from the chain and the record's entry at
 *   that position carries that hash. **Evidence about the entries up to `seq`
 *   and no others**, which is why `beyond` is not optional: a reader is made to
 *   see how much of the record the anchor does not cover.
 * - `contradicted` — the chain and the record disagree, or the record has no
 *   entry at that position. The loud one, and the first thing in this project
 *   able to say a record was rewritten rather than merely damaged. It can and
 *   should be reported alongside a verdict of `intact`: that pairing is exactly
 *   what a rehashed record looks like.
 * - `unconfirmed` — there is an anchor but the node could not be asked. It
 *   carries a reason and **has nowhere to put a position or a hash**, so it
 *   cannot be mistaken for evidence either way. Not knowing is its own answer
 *   and is kept distinct from both good news and bad.
 */
export type AnchorStanding =
  | { readonly outcome: 'none' }
  | {
      readonly outcome: 'anchored';
      readonly seq: number;
      readonly hash: string;
      readonly transaction: string;
      /** How many entries were written after the anchored position. */
      readonly beyond: number;
    }
  | {
      readonly outcome: 'contradicted';
      readonly seq: number;
      readonly transaction: string;
    }
  | {
      readonly outcome: 'unconfirmed';
      /** Why the chain could not be asked. Never evidence about the record. */
      readonly reason: string;
    };

/**
 * The record as it is handed to a reader, with what the chain says about it.
 *
 * The three travel together deliberately, for the reason {@link LogView}'s two
 * already do: entries shown without a verdict invite being read as
 * trustworthy, and a verdict shown without a standing invites `intact` being
 * read as "this is the record that was written" — which is the one thing an
 * intact chain cannot say by itself.
 */
export type LogReadout = LogView & {
  readonly anchor: AnchorStanding;
};

/** Compile-time proof that the facts survive the round trip through bytes. */
export type AnchorFactsAreRecordable = AssertRecordable<AnchorFacts>;

/** And that the readout does, so the harness can be handed it as JSON. */
export type LogReadoutIsRecordable = AssertRecordable<LogReadout>;

/** Compile-time proof that an anchor and a standing survive JSON. */
export type AnchorIsRecordable = AssertRecordable<Anchor>;
export type AnchorStandingIsRecordable = AssertRecordable<AnchorStanding>;

/**
 * Compile-time proof that an unconfirmed standing claims nothing.
 *
 * Fails the build the moment `unconfirmed` gains anywhere to put a position, a
 * hash or a transaction — which would make "the node did not answer"
 * indistinguishable from an answer.
 */
export type UnconfirmedClaimsNothing = AssertTrue<
  keyof Extract<AnchorStanding, { readonly outcome: 'unconfirmed' }> extends 'outcome' | 'reason'
    ? true
    : false
>;

/**
 * Compile-time proof that the standing names exactly these four outcomes.
 *
 * Both directions, as `log.ts` does for payload kinds: a fifth outcome added
 * here fails this proof, and whoever adds it is sent to every reader that
 * switches on an outcome rather than finding out later that one of them
 * silently fell through.
 */
export type StandingNamesEveryOutcome = AssertTrue<
  AnchorStanding['outcome'] extends 'none' | 'anchored' | 'contradicted' | 'unconfirmed'
    ? 'none' | 'anchored' | 'contradicted' | 'unconfirmed' extends AnchorStanding['outcome']
      ? true
      : false
    : false
>;
