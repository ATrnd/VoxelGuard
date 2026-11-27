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
 * `passed` and `failed` carry the checks and issues; `unavailable` carries
 * neither — there is nowhere to put them, which is how "an outage implies no
 * verdict" is enforced rather than remembered.
 */
export type VerificationResult =
  | {
      readonly outcome: 'passed';
      readonly role: 'legit';
      readonly checks: readonly VerificationCheck[];
      readonly issues: readonly VerificationIssue[];
    }
  | {
      readonly outcome: 'failed';
      readonly role: 'villain' | 'stranger';
      readonly checks: readonly VerificationCheck[];
      readonly issues: readonly VerificationIssue[];
    }
  | {
      readonly outcome: 'unavailable';
      /** Why the check could not run, in plain words. Never a role. */
      readonly reason: string;
    };
