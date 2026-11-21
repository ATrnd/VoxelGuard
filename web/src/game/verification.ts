/**
 * How an agent's true role becomes known.
 *
 * The game core states what it needs — verify this agent — and knows nothing
 * about where the check runs or what it examines. See
 * openspec/specs/agent-verification.
 */

import type { JsonValue } from '../shared/index';

import type { Agent } from './agent';

/**
 * What a verification found.
 *
 * The shape makes a contradiction unrepresentable: `passed` carries only
 * `legit`, `failed` carries only `villain` or `stranger`, and `unavailable`
 * carries no role at all. Declared as `type` aliases so the recordability
 * assertion below can see them.
 */
export type VerificationResult =
  | { readonly outcome: 'passed'; readonly role: 'legit' }
  | { readonly outcome: 'failed'; readonly role: 'villain' | 'stranger' }
  | {
      readonly outcome: 'unavailable';
      /** Why the check could not run, in plain words. Never a role. */
      readonly reason: string;
    };

/**
 * A result that actually revealed a role. `unavailable` is excluded by
 * construction, so an outage cannot reach the reveal operation below — a legit
 * agent can never be branded a villain because the server was down.
 */
export type RevealingVerificationResult = Exclude<VerificationResult, { outcome: 'unavailable' }>;

/**
 * What the game core needs in order to verify an agent. Implemented outside the
 * game core; asynchronous because the real one will ask the server.
 */
export interface VerificationPort {
  verify(agent: Agent): Promise<VerificationResult>;
}

/** Fails to compile unless `T` is plain, recordable data. */
type AssertRecordable<T extends JsonValue> = T;

/** Compile-time proof that a verification result survives the log's JSON round trip. */
export type VerificationResultIsRecordable = AssertRecordable<VerificationResult>;

/**
 * Establish an agent's role from a verification result that revealed one.
 *
 * This is the single producer of an established role: nothing else in the game
 * core constructs established role knowledge. Returns a new agent and leaves
 * the original untouched.
 */
export function revealRole(agent: Agent, result: RevealingVerificationResult): Agent {
  return {
    ...agent,
    roleKnowledge: { kind: 'established', role: result.role },
  };
}
