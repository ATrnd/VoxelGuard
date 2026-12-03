/**
 * A player's age proved to the server, and what a proof unlocks.
 *
 * Shared because the server writes these and the browser reads them. Everything
 * that *does* anything — building the claims, anchoring the request, judging a
 * presentation, holding an unlock — is the server's, and nothing here can do any
 * of it.
 *
 * **What a proof is.** The wallet proves a range over the holder's date of
 * birth: born on or before the day that makes them old enough. The birthdate
 * never leaves the device and the server never learns it, so what the server
 * holds afterwards is a yes, not a value it would then have to be trusted with.
 *
 * **What these shapes deliberately cannot carry.** No date of birth, no
 * attribute value, no account address, no credential identifier. Not as a rule
 * somebody has to remember — {@link OutcomeHoldsNoPersonalData} fails the build
 * if a field for one is added. The same reasoning `trust-anchor` gives for
 * anchored bytes, applied one step earlier: the cheapest place to make personal
 * data unrecordable is the shape it would have to pass through.
 *
 * **Why an outcome has three results and not two.** Judging a proof asks a
 * node, and a node that cannot be reached is not a player who is too young.
 * See {@link AgeOutcome}.
 */

import type { Branded } from './branded.js';
import type { AgentTokenId } from './ids.js';

/**
 * Plain data, as a route's answer can hold it.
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
 * Every key of every member of a union.
 *
 * **`keyof` over a union answers only the keys the members share**, which for
 * every union in this file is just `outcome`. An exact-keys assertion written
 * with a bare `keyof` is therefore vacuously true and guards nothing — it was,
 * here, until a probe added a `dob` field and the build stayed green. The
 * conditional makes the type distribute, so this answers the union of each
 * member's keys and an assertion over it actually bites.
 */
type KeysOfEach<T> = T extends unknown ? keyof T : never;

/**
 * The reference naming one age check.
 *
 * **Minted by the server, never by the browser**, which is the whole reason it
 * is worth having a type for. A reference the browser chose would let any
 * caller name a session that is not theirs and ask whether it is unlocked — or
 * be handed one. So the server mints it and the browser only ever carries it
 * back.
 *
 * Branded, so no other identifier and no bare string can be passed where a
 * session is expected. An `OrderRef` is branded over in `web/src/game` and is
 * therefore incompatible with this by construction rather than by assertion:
 * two `unique symbol` brands never accept each other's values, and this package
 * depends on nothing so it cannot see that type to assert against it.
 *
 * One session is one attempt. A session is judged once — see
 * {@link AgeOutcome} — so a retry is a new session with a new reference, not a
 * second proof against this one.
 */
export type AgeSessionRef = Branded<string, 'AgeSessionRef'>;

/**
 * What the server concluded about one age check.
 *
 * Three results, and the shapes keep them from being confused:
 *
 * - `passed` — every check held. Carries the request anchor's transaction and
 *   the hash of the audit record, which together are what lets somebody outside
 *   this repo confirm the check happened without being shown anything about the
 *   player.
 * - `failed` — a check did not hold. Carries a reason and **has nowhere to put
 *   a transaction or a record hash**, so a failure can never be dressed up as
 *   evidence that a proof was checked through.
 * - `unavailable` — no judgement could be reached, because the node could not
 *   be asked. Carries a reason and likewise carries no evidence.
 *
 * **`unavailable` is not a `failed` with a nicer reason.** The library answers
 * a failure for an unreachable node exactly as it does for a bad proof, and
 * collapsing the two would have the server tell a player they are not old
 * enough because a node timed out. That is a lie about a person, which is worse
 * than an outage, so the shape makes the two unmixable and every reader is
 * made to handle both.
 */
export type AgeOutcome =
  | {
      readonly outcome: 'passed';
      /** The request anchor's transaction. A public pointer, not an identity. */
      readonly anchorTransaction: string;
      /** The hash of the audit record. Never the record, which is private. */
      readonly recordHash: string;
    }
  | {
      readonly outcome: 'failed';
      /** Which check did not hold. Never an attribute value. */
      readonly reason: string;
    }
  | {
      readonly outcome: 'unavailable';
      /** Why no judgement was reached. Never evidence about the player. */
      readonly reason: string;
    };

/**
 * Whether a session may use the features an age proof gates.
 *
 * Two values and no third: there is no "pending" here on purpose. A check that
 * has begun and not been judged is `locked`, which is the same answer as one
 * that failed and the same answer as a reference the server never minted — so a
 * caller watching this answer cannot learn which sessions exist.
 */
export type GateState = 'locked' | 'unlocked';

/** Compile-time proof that the outcome survives being answered as JSON. */
export type AgeOutcomeIsRecordable = AssertRecordable<AgeOutcome>;

/** And that a gate's state does. */
export type GateStateIsRecordable = AssertRecordable<GateState>;

/**
 * Compile-time proof that a failure claims no evidence.
 *
 * Fails the build the moment `failed` gains anywhere to put a transaction or a
 * record hash — which would make "this proof did not hold" indistinguishable
 * from "this proof was checked through".
 */
export type FailedClaimsNoEvidence = AssertTrue<
  KeysOfEach<Extract<AgeOutcome, { readonly outcome: 'failed' }>> extends 'outcome' | 'reason'
    ? true
    : false
>;

/** And that an outage claims none either, for the same reason. */
export type UnavailableClaimsNoEvidence = AssertTrue<
  KeysOfEach<Extract<AgeOutcome, { readonly outcome: 'unavailable' }>> extends 'outcome' | 'reason'
    ? true
    : false
>;

/**
 * Compile-time proof that the outcome names exactly these three results.
 *
 * Both directions, as `log.ts` does for payload kinds and `trust-anchor.ts` for
 * a standing: a fourth result added here fails this proof, and whoever adds it
 * is sent to every reader that switches on an outcome rather than finding out
 * later that one of them silently fell through.
 */
export type OutcomeNamesEveryResult = AssertTrue<
  AgeOutcome['outcome'] extends 'passed' | 'failed' | 'unavailable'
    ? 'passed' | 'failed' | 'unavailable' extends AgeOutcome['outcome']
      ? true
      : false
    : false
>;

/**
 * Compile-time proof that no result has anywhere to put personal data.
 *
 * An exact-keys assertion over every member of the union — see
 * {@link KeysOfEach} for why it must distribute — so adding a `dob`, an
 * `attributeValue`, an `address` or a `credential` to any of them fails the
 * build. This is the point of the whole file: the server cannot leak a
 * birthdate to the browser by mistake if the shape it must answer through has
 * no field for one.
 */
export type OutcomeHoldsNoPersonalData = AssertTrue<
  KeysOfEach<AgeOutcome> extends 'outcome' | 'anchorTransaction' | 'recordHash' | 'reason'
    ? true
    : false
>;

/**
 * Compile-time proof that a session reference is nobody else's reference.
 *
 * Both directions against a bare string and against the package's other
 * branded identifier, because a brand that only worked one way would still let
 * the wrong value through on the return trip.
 */
export type SessionIsNotAString = AssertTrue<string extends AgeSessionRef ? false : true>;
export type SessionIsNotATokenId = AssertTrue<AgentTokenId extends AgeSessionRef ? false : true>;
export type TokenIdIsNotASession = AssertTrue<AgeSessionRef extends AgentTokenId ? false : true>;
