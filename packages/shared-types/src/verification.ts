/**
 * What a verification found.
 *
 * The shape makes a contradiction unrepresentable: `passed` carries only
 * `legit`, `failed` carries only `villain` or `stranger`, and `unavailable`
 * carries no role at all — so a check that could not be run can never brand an
 * agent. Declared as `type` aliases so the game's recordability assertion can
 * see them.
 *
 * Shared because the server produces this and the browser reads it. The rules
 * about what it *means* for an agent stay in the game.
 */

import type { AgentTokenId, RegistryTokenId } from './ids.js';

/**
 * One thing the badge check examined, and whether it held.
 *
 * Carried so a screen can show the checks ticking off and say which one failed,
 * rather than only that something did.
 */
export type VerificationCheck = {
  readonly name: string;
  readonly passed: boolean;
};

/** Why a check did not hold, in the words of whoever examined it. */
export type VerificationIssue = {
  readonly field: string;
  readonly severity: string;
  readonly message: string;
};

/**
 * A verdict and what it was based on.
 *
 * `passed` and `failed` carry the checks, the issues and the agent the registry
 * named; `unavailable` carries none of them — there is nowhere to put them,
 * which is how "an outage implies no verdict" is enforced rather than
 * remembered.
 *
 * `tokenId` is `null` whenever the registry named nobody: an agent that claimed
 * nothing, so no call was made, and a claim the registry has no record of. A
 * claim nobody confirmed is never reported back as an identity.
 */
export type VerificationResult =
  | {
      readonly outcome: 'passed';
      readonly role: 'legit';
      readonly tokenId: RegistryTokenId | null;
      readonly checks: readonly VerificationCheck[];
      readonly issues: readonly VerificationIssue[];
    }
  | {
      readonly outcome: 'failed';
      readonly role: 'villain' | 'stranger';
      readonly tokenId: RegistryTokenId | null;
      readonly checks: readonly VerificationCheck[];
      readonly issues: readonly VerificationIssue[];
    }
  | {
      readonly outcome: 'unavailable';
      /** Why the check could not run, in plain words. Never a role. */
      readonly reason: string;
    };

/** Fails to compile unless `T` is `true`. */
type AssertTrue<T extends true> = T;

/**
 * Every key of every member of a union.
 *
 * `keyof` over a union answers only the shared keys — here just `outcome` — so
 * an exact-keys assertion written with a bare `keyof` would be vacuously true.
 * See the same note in `age-proof.ts`, where a probe proved it guards nothing.
 */
type KeysOfEach<T> = T extends unknown ? keyof T : never;

/**
 * Compile-time proof that an outage names no agent.
 *
 * Fails the build the moment `unavailable` gains anywhere to put a token id.
 * It carries no role and no checks for the same reason: there must be nothing
 * in an outage to work an identity out of.
 */
export type UnavailableNamesNoAgent = AssertTrue<
  KeysOfEach<Extract<VerificationResult, { readonly outcome: 'unavailable' }>> extends
    'outcome' | 'reason'
    ? true
    : false
>;

/**
 * Compile-time proof that the registry's id and a claimed token cannot be
 * swapped.
 *
 * Both directions, because a brand that only worked one way would still let the
 * wrong value through on the return trip. These are the two opaque strings in
 * this package that describe the same agent, so they are the pair most likely
 * to be passed in the wrong order.
 */
export type RegistryIdIsNotAClaim = AssertTrue<AgentTokenId extends RegistryTokenId ? false : true>;
export type ClaimIsNotARegistryId = AssertTrue<RegistryTokenId extends AgentTokenId ? false : true>;
export type RegistryIdIsNotAString = AssertTrue<string extends RegistryTokenId ? false : true>;
