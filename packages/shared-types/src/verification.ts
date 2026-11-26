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

export type VerificationResult =
  | { readonly outcome: 'passed'; readonly role: 'legit' }
  | { readonly outcome: 'failed'; readonly role: 'villain' | 'stranger' }
  | {
      readonly outcome: 'unavailable';
      /** Why the check could not run, in plain words. Never a role. */
      readonly reason: string;
    };
