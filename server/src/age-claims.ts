/**
 * What the wallet is asked to prove about a player's age, and what it may never
 * be asked.
 *
 * Pure: no clock of its own, no randomness of its own, no I/O. The one thing it
 * cannot keep that promise about is noted under {@link ageClaims} — the SDK's
 * age helper reads the clock itself — and the consequence is recorded rather
 * than hidden.
 *
 * **One statement, and it discloses nothing.** The ask is a range over the
 * holder's date of birth. The wallet answers with a zero-knowledge proof that
 * the birthdate falls in that range, and the birthdate itself never leaves the
 * device. So the server learns a yes, never a value — which is the only reason
 * it is safe for the server to be the party that decides.
 *
 * **Why the refusal below exists even though nothing here asks for a
 * disclosure.** {@link ageClaims} builds one range statement and has no way to
 * ask for anything else, so {@link disclosureIn} should never find anything.
 * That is exactly why it is asserted: a guarantee that holds only because of
 * what the current code happens to build is not a guarantee, and the cheap
 * moment to catch a disclosure is before the request is anchored to a public
 * chain.
 */

import {
  AttributeKeyString,
  IdentityProviderDID,
  StatementTypes,
  type AtomicStatementV2,
} from '@concordium/web-sdk';
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeSessionRef } from '@voxel-guard/shared-types';

import type { Network } from './config.js';
import { sdkNetwork } from './sdk-network.js';

/**
 * The claims a request asks for, as the SDK models them.
 *
 * Read off the builder rather than restated, so this cannot drift from the
 * shape the SDK actually produces and the shape the chain is asked to anchor.
 */
export type AgeClaims = ReturnType<
  ReturnType<typeof VerificationRequestV1.claimsBuilder>['getClaims']
>;

/**
 * The only attribute an age check may mention, and the statement type it
 * refuses.
 *
 * Derived from the SDK's own enums rather than written out as bare strings, for
 * the reason `anchor-node.ts` gives about transaction kinds: a literal typed by
 * hand would silently stop matching if a member's value were ever changed.
 *
 * **The `` `${...}` `` is doing real work and is not decoration.** A statement's
 * `type` and `attributeTag` are not typed as these enums — the SDK widens them
 * to the string literals behind them, so that a caller may pass a plain string.
 * Comparing such a field against an enum *member* is the mistake
 * `no-unsafe-enum-comparison` exists to catch, and it caught it here. The
 * template literal converts the member to exactly the literal the SDK uses, so
 * the comparison is literal against literal while the value still comes from
 * the enum and cannot drift from it.
 */
const ONLY_ATTRIBUTE: `${AttributeKeyString.dob}` = AttributeKeyString.dob;
const DISCLOSES: `${StatementTypes.RevealAttribute}` = StatementTypes.RevealAttribute;

/**
 * What the wallet is asked.
 *
 * `addAccountOrIdentityClaims` lets the wallet decide whether it proves from an
 * account credential or from the identity credential behind it. Both carry
 * `dob` — it is a mandatory attribute on every individual identity — and
 * insisting on one would refuse a player whose wallet holds the other for no
 * gain to us.
 *
 * **The cutoff is the SDK's, and it reads the clock itself.** `addMinimumAge`
 * calls `getPastDate(age, 1)`, which builds the bound from `new Date()`. There
 * is no clock to inject, so this function is pure in everything except the day
 * it is called on, and a test that wants to pin the boundary has to pin the
 * system time. Two consequences worth knowing rather than discovering:
 *
 * - The bound is **exclusive**. The SDK's range is `[lower, upper[` —
 *   `isStringAttributeInRange` returns `upCmp < 0` — and the `+1 day` in
 *   `getPastDate(age, 1)` is precisely what makes a holder who turns the
 *   minimum age *today* fall inside it. Checked, not assumed; see the boundary
 *   cases in the tests.
 * - It is built from **local** time, not UTC. `order-ref.ts` went out of its
 *   way to stamp in UTC and said why; this cannot, because the arithmetic is
 *   inside the library. The effect is that the day the cutoff lands on follows
 *   the server's timezone, so two servers either side of midnight UTC can
 *   disagree about a holder whose birthday is today. One day, at one boundary,
 *   for one local player — recorded in `docs/handoff/obligations.md` rather
 *   than worked around with arithmetic of our own that would then have to agree
 *   with the wallet's.
 */
export function ageClaims(
  network: Network,
  minimumAge: number,
  identityProviders: readonly number[],
): AgeClaims {
  const issuers = identityProviders.map(
    (index) => new IdentityProviderDID(sdkNetwork(network), index),
  );

  return VerificationRequestV1.claimsBuilder()
    .addAccountOrIdentityClaims(issuers, (builder) => {
      builder.addMinimumAge(minimumAge);
    })
    .getClaims();
}

/**
 * The reason a set of claims may not be asked for, or `null` when it may.
 *
 * Two things are refused, and they fail differently:
 *
 * - A **disclosure**: a statement that would hand us an attribute's value. The
 *   whole point of the gate is that the server never holds one.
 * - Any attribute **other than date of birth**: a statement we did not mean to
 *   ask, however harmless its type. An age check that quietly also asked about
 *   nationality would be a different question put to the player than the one
 *   the screen told them about.
 *
 * Answered as a reason rather than thrown, because the caller's job is to
 * refuse the request and say why — and because a thrown error at this point
 * would be indistinguishable from the chain being unreachable later.
 */
export function disclosureIn(claims: AgeClaims): string | null {
  for (const subject of claims) {
    for (const statement of subject.statements) {
      const refusal = problemWith(statement);
      if (refusal !== null) {
        return refusal;
      }
    }
  }
  return null;
}

/**
 * What the request says it is for.
 *
 * Not a screen and not a layout — it is a field the protocol carries and the
 * wallet shows the player beside the statement it is being asked to prove. The
 * alternative is leaving it out, which the SDK allows and which would show the
 * player a bare range over a date with nothing saying who asked or why. So it
 * is deliberately the plainest true sentence: who is asking, and what for.
 */
export const AGE_RESOURCE_ID = '/age-restricted';

/** The sentence the wallet shows. Built from the setting, never hardcoded to 18. */
export function ageContextString(minimumAge: number): string {
  return `Voxel Guard asks you to prove you are ${String(minimumAge)} or older`;
}

/** How many bytes of freshness a request carries. */
const NONCE_BYTES = 32;

/**
 * Drawing one nonce.
 *
 * Injected, so nothing that builds a context reaches for the platform's
 * randomness itself — the same shape `order-ref.ts` uses for the same reason:
 * what the runtime holds is always a thing it was handed.
 */
export type NewAgeNonce = () => Uint8Array;

/** A source of nonces, from the platform's cryptographic randomness. */
export function createAgeNonces(): NewAgeNonce {
  return (): Uint8Array => {
    const bytes = new Uint8Array(NONCE_BYTES);
    crypto.getRandomValues(bytes);
    return bytes;
  };
}

/**
 * The context one request is made in.
 *
 * Four things, and each is there for a reason:
 *
 * - The **nonce** is freshness. Without it, a request for the same claims on
 *   the same day would hash identically, and so would its anchor — two checks
 *   would be indistinguishable on the chain.
 * - The **session** is the connection this request belongs to, which is what
 *   stops a proof answering one check being submitted against another. It is
 *   inside the hashed request and therefore **not** inside the anchored bytes,
 *   which carry only a hash: the chain is public and permanent, and a session
 *   reference unlocks something.
 * - The **resource** names what is being unlocked.
 * - The **block hash** is `requested` rather than given, meaning the wallet
 *   fills it in. That is what ties the proof to a point on the chain.
 */
export function ageContext(
  session: AgeSessionRef,
  nonce: Uint8Array,
  minimumAge: number,
): VerificationRequestV1.Context {
  return VerificationRequestV1.createSimpleContext(
    nonce,
    session,
    AGE_RESOURCE_ID,
    ageContextString(minimumAge),
  );
}

/** One statement, judged. Split out so the loop above reads as a loop. */
function problemWith(statement: AtomicStatementV2): string | null {
  if (statement.type === DISCLOSES) {
    // Names the tag and never a value: there is no value here to name, and a
    // refusal that quoted one would be the leak it exists to prevent.
    return `a statement would disclose ${statement.attributeTag}`;
  }
  if (statement.attributeTag !== ONLY_ATTRIBUTE) {
    return `a statement asks about ${statement.attributeTag}, which an age check may not ask about`;
  }
  return null;
}
