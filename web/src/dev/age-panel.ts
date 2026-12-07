/**
 * The harness's view of an age check.
 *
 * **The machine itself moved on 2026-12-07.** It is
 * `web/src/services/age-flow.ts` now, unchanged in behaviour, because
 * `eslint.config.mjs` does not let a non-dev entry file import this layer and
 * the player-facing age lock needs the same five steps the harness has been
 * running against a real wallet since `age-proof-browser`. What is left here is
 * what was always the harness's own: the words it puts on screen.
 *
 * **Why the words stay here.** `wallet-connection` requires that a wallet's own
 * message is never passed on and that the words shown are the caller's. There
 * are two callers now — this panel and the service window's age lock — and they
 * say different things about the same stop, because one is read by an operator
 * and the other by a player. The flow carries an `AgeStopCause` so each can.
 *
 * See openspec/specs/dev-round-page and openspec/specs/age-proof.
 */

import {
  canCancel,
  createAgeFlow,
  type AgeFlow,
  type AgeSpend,
  type AgeStep,
  type AgeStopCause,
} from '../services/age-flow';

export { canCancel, type AgeSpend, type AgeStep, type AgeStopCause };

/** What the harness calls the flow. Its own name for it, kept so nothing moves. */
export type AgePanel = AgeFlow;

/**
 * Build the harness's age panel.
 *
 * A name rather than a re-export, so the harness keeps reading as the harness
 * and the flow keeps reading as the flow.
 */
export const createAgePanel = createAgeFlow;

/**
 * What a stopped check says, including what it does not claim.
 *
 * The second sentence is the point of the whole thing. A player who cancels
 * after the request was recorded has still paid for it, and a page that said
 * "cancelled" and stopped there would be letting them believe otherwise.
 */
export function describeStop(stop: Extract<AgeStep, { readonly step: 'stopped' }>): string {
  const spent =
    stop.spend === 'yes'
      ? ' The request was already recorded on chain and that cannot be undone; the age check itself is abandoned and the server will let it expire.'
      : stop.spend === 'possibly'
        ? ' The request may already have been recorded on chain, in which case that part cannot be undone; the age check itself is abandoned and the server will let it expire.'
        : ' Nothing was recorded on chain and nothing was spent.';
  return `${stop.why}.${spent}`;
}

/** What each step says while it is being waited on. */
export function describeStep(step: AgeStep): string {
  switch (step.step) {
    case 'ready':
      return step.libraryReady
        ? 'ready — press begin to prove your age'
        : 'ready — the proof library is still loading, which the first press will wait for';
    case 'preparing':
      return 'preparing the check — loading the proof library';
    case 'connecting':
      return 'connect your wallet — approve the connection in the extension if it asks';
    case 'recording':
      return 'recording the request on chain — this takes several seconds, and is the chain rather than the page';
    case 'wallet':
      return 'waiting for your wallet — approve or decline the request in the extension';
    case 'checking':
      return 'checking the proof — the server is judging it';
    case 'done':
      return step.outcome.outcome === 'passed'
        ? 'passed — the server judged the proof and it holds'
        : step.outcome.outcome === 'failed'
          ? `failed — ${step.outcome.reason}`
          : `could not be checked — ${step.outcome.reason}`;
    case 'stopped':
      return describeStop(step);
  }
}
