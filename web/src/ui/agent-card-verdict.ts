/**
 * What a real verification answer means to the card, and nothing else.
 *
 * Two jobs, both pure and both free of the DOM:
 *
 * - {@link revealFrom} decides which of the brief's three verdict faces the
 *   card shows. It is decided by **whether the agent claimed an identity**
 *   together with a plain pass or fail — never by the role the answer also
 *   happens to carry. That is `agents`' rule "The reveal needs no role", and
 *   the card must obey it or the robot and its card drift apart. A source test
 *   reads this file as text and fails if it ever reaches for that field.
 * - {@link rowsFor} turns the registry's real checks into the brief's four
 *   rows, and {@link tallyFor} into its "{N} of {M} checks passed" line.
 *
 * See `docs/visual-spec/07-agent-card.md`, decisions 2, 3 and 5, and this
 * change's `design.md` decisions 1 and 2.
 */

import type { VerificationResult } from '../game/index';

/**
 * Which face the card shows once a check has answered.
 *
 * `unrevealed` covers both "no check has run" and "the check could not be
 * completed": the brief's decision 3 says an unfinished check reveals nothing,
 * so it is the same answer as not having asked, not a fourth face.
 */
export type CardReveal = 'unrevealed' | 'passed' | 'impostor' | 'unknown';

/**
 * The brief's reveal table.
 *
 * | claimed | outcome | reveal |
 * |---|---|---|
 * | any | nothing yet | unrevealed |
 * | any | could not be run | unrevealed |
 * | any | passed | passed |
 * | claimed | failed | impostor |
 * | claimed nothing | failed | unknown |
 *
 * Note what is **not** consulted: an answer's own `villain` or `stranger`
 * reading. The server decides one, and it is right, but the card deciding from
 * a claim and a verdict is what keeps this agreeing with the robot — and it is
 * also more correct in one case the cast cannot currently reach. A claimed
 * token the registry has no record of comes back a stranger; it did claim an
 * identity, and the claim did not hold, so the honest face is Impostor. A card
 * reading the answer's reading would call it an unknown agent instead.
 */
export function revealFrom(claimed: boolean, result: VerificationResult | null): CardReveal {
  if (result === null || result.outcome === 'unavailable') {
    return 'unrevealed';
  }

  if (result.outcome === 'passed') {
    return 'passed';
  }

  return claimed ? 'impostor' : 'unknown';
}

/** Whether the card is showing an answer that could not be completed. */
export function isUnfinished(result: VerificationResult | null): boolean {
  return result !== null && result.outcome === 'unavailable';
}

/** The reasons the brief gives, word for word. */
export const REASONS = Object.freeze({
  impostor: "Its Agent Card doesn't match its record on the chain.",
  unknown: "This agent isn't in the Agent Registry, so nobody vouches for it.",
  unavailable: "We couldn't reach the chain to check this agent. Nothing was decided.",
});

/** The reason line under a verdict, or `null` where there is none to give. */
export function reasonFor(reveal: CardReveal, unfinished: boolean): string | null {
  if (unfinished) {
    return REASONS.unavailable;
  }
  if (reveal === 'impostor') {
    return REASONS.impostor;
  }
  if (reveal === 'unknown') {
    return REASONS.unknown;
  }
  return null;
}

/** One of the brief's four rows, and the registry checks that decide it. */
export interface CheckRowSpec {
  readonly label: string;
  readonly checks: readonly string[];
}

/**
 * The four rows, and the real checks behind each.
 *
 * The registry reports seven booleans for a healthy badge, and these are all
 * seven: one row of one, one of two, one of three, one of one. The mapping is
 * `design.md` decision 1 and is the only place it is stated.
 *
 * `badge_embedding` is absent because it is not a boolean — the registry sends
 * the string `"extension"`, and the server already drops anything that is not
 * a pass or a fail rather than claiming `"extension"` passed.
 */
export const CHECK_ROWS: readonly CheckRowSpec[] = Object.freeze([
  Object.freeze({ label: 'Listed in the Agent Registry', checks: ['on_chain_agent_found'] }),
  Object.freeze({
    label: "Owner's identity verified",
    checks: ['badge_present', 'badge_well_formed'],
  }),
  Object.freeze({
    label: 'Agent Card matches the chain',
    checks: ['has_agent_uri', 'card_fetched', 'hash_matches_on_chain'],
  }),
  Object.freeze({ label: 'Agent is active', checks: ['status_active'] }),
]);

export type RowState = 'passed' | 'failed' | 'not-checked' | 'checking';

export interface CheckRow {
  readonly label: string;
  readonly state: RowState;
}

/** The words a screen reader is given for a row, per the brief's decision 12. */
export const ROW_STATE_WORDS: Readonly<Record<RowState, string>> = Object.freeze({
  passed: 'passed',
  failed: 'failed',
  'not-checked': 'not checked',
  checking: 'checking',
});

/**
 * The four rows as they stand for this answer.
 *
 * A row passes only when **every** check mapped to it is present and passed;
 * it fails when any present one failed; and it reads "not checked" when the
 * answer carries none of them, which is what the registry does when it stopped
 * early. An agent that claimed nothing is exactly that case: its answer carries
 * only `on_chain_agent_found`, so the first row fails and the other three were
 * genuinely never reached.
 *
 * While a check is still running, every row reads "checking" — no row may turn
 * red or green before the verdict, because the order they resolved in would
 * hint at the answer.
 */
export function rowsFor(result: VerificationResult | null, checking = false): readonly CheckRow[] {
  if (checking) {
    return Object.freeze(
      CHECK_ROWS.map((row) => Object.freeze({ label: row.label, state: 'checking' as const })),
    );
  }

  if (result === null || result.outcome === 'unavailable') {
    return Object.freeze(
      CHECK_ROWS.map((row) => Object.freeze({ label: row.label, state: 'not-checked' as const })),
    );
  }

  const answered = new Map(result.checks.map((check) => [check.name, check.passed]));

  return Object.freeze(
    CHECK_ROWS.map((row) => {
      const present = row.checks.filter((name) => answered.has(name));

      if (present.length === 0) {
        return Object.freeze({ label: row.label, state: 'not-checked' as const });
      }

      const allPresent = present.length === row.checks.length;
      const allPassed = present.every((name) => answered.get(name) === true);

      return Object.freeze({
        label: row.label,
        // Every one of them, present and passed. A row that is only partly
        // answered has not passed, whatever the part that answered said.
        state: allPresent && allPassed ? ('passed' as const) : ('failed' as const),
      });
    }),
  );
}

export interface CheckTally {
  readonly passed: number;
  readonly total: number;
}

/**
 * How many of the answer's checks passed, over every check it carries.
 *
 * Over **all** of them rather than only the ones the rows name, which is the
 * brief's "if the real result has more checks". The registry documents several
 * this repo has never seen reported; if one arrives it counts here and joins no
 * row, rather than being silently dropped from a count the player can read.
 */
export function tallyFor(result: VerificationResult | null): CheckTally | null {
  if (result === null || result.outcome === 'unavailable') {
    return null;
  }

  return Object.freeze({
    passed: result.checks.filter((check) => check.passed).length,
    total: result.checks.length,
  });
}

/** `7 of 7 checks passed`, shown only when the answer carries more than four. */
export function tallyLine(tally: CheckTally | null): string | null {
  if (tally === null || tally.total <= CHECK_ROWS.length) {
    return null;
  }
  return `${String(tally.passed)} of ${String(tally.total)} checks passed`;
}
