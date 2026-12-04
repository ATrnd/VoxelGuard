/**
 * The gate: which sessions have proved their age, and what a locked feature is.
 *
 * **Everything here is in memory, and that is deliberate.** An unlock is a fact
 * about a session, and a session does not outlive the process. Persisting one
 * would mean deciding when it expires, what a restart does to it and how it is
 * revoked — a design with its own change. A restarted server reporting every
 * session locked is the safe direction to fail in.
 *
 * It is **not** the same question as the owed "orders do not survive a page
 * reload" item in `docs/handoff/obligations.md`. That one is about not losing
 * something a player paid for. This one is about not keeping something that
 * grants access.
 *
 * **It remembers the request each session was begun with**, which is what makes
 * a proof answering a request the server never issued refusable: judging is
 * handed a request, so without this there would be nothing to check a
 * presentation against but the presentation's own say-so.
 *
 * **A session is judged once.** An attempt *is* a request and a request is
 * anchored once, so a retry is a new session rather than a second proof against
 * an old one. That also closes replay: a presentation cannot be submitted twice
 * to flip an outcome, a failure cannot be overwritten by another try, and a
 * pass cannot be undone by a failing one.
 */

import type { VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome, AgeSessionRef, GateState } from '@voxel-guard/shared-types';

import { createAgeSessionRefs, type NewAgeSessionRef } from './age-session-ref.js';
import { DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT, DEFAULT_AGE_SESSION_TTL_MS } from './config.js';

/**
 * What the gate knows about a session.
 *
 * `unknown` covers a reference the gate never minted *and* one it never heard
 * about, because they are the same thing to it and telling them apart would
 * leak which references exist.
 */
export type AgeSessionLookup =
  | {
      /** Begun and not yet judged. The request is what a proof is judged against. */
      readonly found: 'awaiting';
      readonly request: VerificationRequestV1.Type;
    }
  | { readonly found: 'judged'; readonly outcome: AgeOutcome }
  | { readonly found: 'unknown' };

/** What recording a judgement did. */
export type AgeJudgementRecorded = 'recorded' | 'already-judged' | 'unknown';

export type AgeGate = {
  /**
   * Mint a reference for a check about to begin.
   *
   * Separate from {@link began} because the reference has to exist *before* the
   * request is built — the context names it — and the request only exists once
   * the chain has finalised its anchor. A reference minted and never begun is
   * simply forgotten.
   */
  readonly mint: () => AgeSessionRef;
  /**
   * Whether another check may be begun.
   *
   * Asked before anything is anchored, because beginning a check costs a
   * transaction fee. See {@link createAgeGate}'s `maxInFlight`.
   */
  readonly roomToBegin: () => boolean;
  /** Remember a begun check and the request it must be answered with. */
  readonly began: (session: AgeSessionRef, request: VerificationRequestV1.Type) => void;
  /** What the gate knows about a session. */
  readonly lookup: (session: AgeSessionRef) => AgeSessionLookup;
  /** Record a judgement, once. */
  readonly judged: (session: AgeSessionRef, outcome: AgeOutcome) => AgeJudgementRecorded;
  /** Whether this session may use the features an age proof gates. */
  readonly state: (session: AgeSessionRef) => GateState;
  /**
   * How many begun checks are still unjudged and unexpired.
   *
   * For the cap, and for tests. Expired checks do not count: an abandoned one
   * must not wedge the cap for ever.
   */
  readonly inFlight: () => number;
  /** How many sessions the gate is holding. For proving it does not grow. */
  readonly size: () => number;
};

/** One session, as the gate holds it. */
type Held = {
  /** When this session stops existing. */
  readonly expiresAt: number;
} & (
  | { readonly phase: 'awaiting'; readonly request: VerificationRequestV1.Type }
  | { readonly phase: 'judged'; readonly outcome: AgeOutcome }
);

export function createAgeGate(parts?: {
  readonly newSession?: NewAgeSessionRef;
  /**
   * How many begun checks may be unjudged at once.
   *
   * A plain count, because the server has no caller identity to rate-limit
   * against. It is the difference between a stuck browser costing a few CCD and
   * costing the whole fee balance. **Not a defence against a determined
   * caller** — one that judges each check before beginning the next still
   * spends — and recorded as such. Falls back to
   * `DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT`, which is finite: an absent limit must
   * never mean no limit.
   */
  readonly maxInFlight?: number;
  /** How long a session lives. See `DEFAULT_AGE_SESSION_TTL_MS` in `config.ts`. */
  readonly sessionTtlMs?: number;
  /** The clock, injected so a test does not have to wait a quarter of an hour. */
  readonly now?: () => number;
}): AgeGate {
  const newSession = parts?.newSession ?? createAgeSessionRefs();
  const maxInFlight = parts?.maxInFlight ?? DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT;
  const sessionTtlMs = parts?.sessionTtlMs ?? DEFAULT_AGE_SESSION_TTL_MS;
  const now = parts?.now ?? ((): number => Date.now());

  // In memory and nowhere else. See the note at the top of the file.
  const held = new Map<AgeSessionRef, Held>();

  /**
   * Forget every session whose lifetime has elapsed.
   *
   * Swept rather than merely hidden, so that "the map cannot grow without
   * bound" is true of the map and not only of what it answers. Called on every
   * read and every write: there is no timer, because a timer that fires on an
   * idle server is a reason for a process to stay awake, and the cost here is
   * one pass over a map that an expiry keeps small.
   */
  const sweep = (): void => {
    const at = now();
    for (const [session, value] of held) {
      if (value.expiresAt <= at) {
        held.delete(session);
      }
    }
  };

  /** The session, if it exists and has not expired. */
  const live = (session: AgeSessionRef): Held | undefined => {
    sweep();
    return held.get(session);
  };

  const inFlight = (): number => {
    sweep();
    let count = 0;
    for (const session of held.values()) {
      if (session.phase === 'awaiting') {
        count += 1;
      }
    }
    return count;
  };

  return {
    mint: newSession,
    roomToBegin: () => inFlight() < maxInFlight,
    began: (session, request) => {
      sweep();
      held.set(session, { phase: 'awaiting', request, expiresAt: now() + sessionTtlMs });
    },
    lookup: (session) => {
      const found = live(session);
      if (found === undefined) {
        // An expired session and one the gate never heard of are the same
        // answer. Telling them apart would say which references once existed.
        return { found: 'unknown' };
      }
      return found.phase === 'awaiting'
        ? { found: 'awaiting', request: found.request }
        : { found: 'judged', outcome: found.outcome };
    },
    judged: (session, outcome) => {
      const found = live(session);
      if (found === undefined) {
        return 'unknown';
      }
      if (found.phase === 'judged') {
        // The first judgement stands. A second proof cannot flip an outcome in
        // either direction.
        return 'already-judged';
      }
      // The lifetime is **not** extended by being judged: a session is a window
      // in which one check happens, not a subscription that renews on use.
      held.set(session, { phase: 'judged', outcome, expiresAt: found.expiresAt });
      return 'recorded';
    },
    state: (session) => {
      const found = live(session);
      // Everything that is not a live recorded pass is locked: a session that
      // has proved nothing, one that failed, one no judgement was reached on,
      // one that has expired, and a reference the gate never heard of. One
      // answer for all of them, so a caller watching this cannot learn which
      // references exist.
      return found?.phase === 'judged' && found.outcome.outcome === 'passed'
        ? 'unlocked'
        : 'locked';
    },
    inFlight,
    size: () => {
      sweep();
      return held.size;
    },
  };
}
