/**
 * The player's journey through a round: which steps exist, their order, where
 * each sits in that order, and what follows it.
 *
 * Nothing here says which step may follow which in play — that is the state
 * machine, a later change. See openspec/specs/round-steps.
 */

/**
 * The six steps of a round, in order. This tuple is the only place the order is
 * written; the step type and both helpers below derive from it, so they cannot
 * disagree with each other.
 */
export const ROUND_STEPS = [
  'request',
  'choose-service',
  'pick-agent',
  'verify',
  'pay',
  'receive',
] as const;

/** One of the six numbered steps of a round. */
export type RoundStep = (typeof ROUND_STEPS)[number];

/** The state a round reaches once the last step is done. */
export const ROUND_FINISHED = 'round-finished';

/**
 * Where a round stands: on one of the six steps, or finished. Kept distinct
 * from `RoundStep` so that "on the last step" can never be read as "over".
 */
export type RoundPhase = RoundStep | typeof ROUND_FINISHED;

/** A step's place in the round, counting from one. */
export type RoundStepPosition = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Where this step sits in the round, for the on-screen numbering. Only the six
 * steps have a position; the finished state is not one of them, so it is not
 * accepted here.
 */
export function roundStepPosition(step: RoundStep): RoundStepPosition {
  // `indexOf` always finds the step, because `RoundStep` is derived from this
  // very tuple — so the result is always within 1..6.
  return (ROUND_STEPS.indexOf(step) + 1) as RoundStepPosition;
}

/** What follows this step: the next step, or the finished state after the last. */
export function nextRoundPhase(step: RoundStep): RoundPhase {
  return ROUND_STEPS[ROUND_STEPS.indexOf(step) + 1] ?? ROUND_FINISHED;
}
