/**
 * Becoming ready, without needing to be started in the right order.
 *
 * The merchant cannot exist until a facilitator answers: building it asks one
 * what it supports, which is the property that makes the three parties real
 * rather than structural. The obvious consequence would be a startup order —
 * facilitator, then agent — and an order is a thing that gets documented and
 * then forgotten.
 *
 * So there is no order. If the facilitator is not there, the agent starts
 * anyway: it keeps trying, answers its health check with not-ready, and refuses
 * to sell with a reason that says so. **It never throws and never exits.** Once
 * the facilitator appears it becomes ready on its own, with no restart.
 *
 * This is the same discipline the rest of the project applies to outages — an
 * unreachable dependency is a value to report, never an exception to die on —
 * applied to startup instead of to a request.
 *
 * **What "with a deadline" means here.** The deadline bounds each *attempt*,
 * not the agent's willingness to keep trying. A facilitator that accepts a
 * connection and then says nothing would otherwise wedge the attempt forever,
 * which looks identical to being ready from the outside and is the worse
 * failure. Retrying does not stop, because "becomes ready once the facilitator
 * appears" has to hold at minute thirty as well as at second one.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import type { RequestHandler } from './merchant.js';

/**
 * Whether the agent can sell.
 *
 * The handler travels *with* the ready verdict rather than beside it, so there
 * is no state in which the agent believes it is ready and has nothing to serve
 * with. A reason travels with not-ready for the same reason in reverse.
 */
export type Readiness =
  | { readonly ready: true; readonly handler: RequestHandler }
  | { readonly ready: false; readonly reason: string };

/** How the agent explains itself while it cannot sell. */
export const NOT_READY_REASONS = {
  starting: 'the agent is starting and has not reached the facilitator yet',
  unreachable: 'the agent cannot reach the facilitator — check that the server is running',
  tooSlow: 'the facilitator did not answer in time',
  noWallet: 'the agent could not establish its own payment wallet from the registry',
} as const;

/** The closed set of reasons. Nothing outside it can become one. */
const KNOWN_REASONS: readonly string[] = Object.values(NOT_READY_REASONS);

/**
 * Reject an attempt with one of our own reasons.
 *
 * Needed because becoming ready is now two questions, not one: where the agent
 * is paid (the registry) and what the facilitator supports. Both are outages
 * and neither is fatal, but "cannot reach the facilitator" is the wrong thing
 * to tell an operator whose registry is down — the project's rule is that a
 * verdict says why.
 */
export class NotReady extends Error {
  constructor(public readonly reason: string) {
    // The message is the reason, which is one of ours and carries no value.
    super(reason);
    this.name = 'NotReady';
  }
}

/**
 * The reason behind a failed attempt.
 *
 * **Membership-checked, not merely read.** A rejection is usually somebody
 * else's error object, and one of those with a `reason` property would
 * otherwise put arbitrary text — a URL, a host, a stack — into an answer this
 * project promises is a short reason of our own.
 */
function reasonOf(error: unknown): string {
  const named: unknown = error instanceof NotReady ? error.reason : undefined;
  return typeof named === 'string' && KNOWN_REASONS.includes(named)
    ? named
    : NOT_READY_REASONS.unreachable;
}

/** What a readiness needs in order to keep trying. */
export type ReadinessOptions = {
  /**
   * One attempt at becoming ready. Expected to reject when there is no
   * facilitator — that is the normal case this module exists for.
   */
  readonly connect: () => Promise<RequestHandler>;
  /** How long one attempt may take before it is abandoned. */
  readonly attemptDeadlineMs: number;
  /** How long to wait before trying again. */
  readonly retryDelayMs: number;
  /**
   * How to wait. Injected so the tests need neither real time nor fake timers:
   * they drive `attempt` directly and assert on the state it leaves behind.
   */
  readonly schedule?: (run: () => void, afterMs: number) => { readonly cancel: () => void };
};

export type ReadinessKeeper = {
  /** What to tell anyone who asks, including the health check. */
  readonly state: () => Readiness;
  /** Try once, now. Never throws. Returns the state it produced. */
  readonly attempt: () => Promise<Readiness>;
  /** Begin trying, and keep trying until ready. Never throws. */
  readonly start: () => void;
  /** Stop trying. Safe to call when not started, and twice. */
  readonly stop: () => void;
};

/** Wait, by default with a timer that does not hold the process open. */
function defaultSchedule(run: () => void, afterMs: number): { readonly cancel: () => void } {
  const timer = setTimeout(run, afterMs);
  // The agent's own listener is what keeps it alive. A pending retry should not
  // be the reason a process refuses to exit.
  timer.unref();
  return {
    cancel: () => {
      clearTimeout(timer);
    },
  };
}

/**
 * Run one attempt under a deadline.
 *
 * Resolves to the handler, or to the reason it did not arrive. **It does not
 * reject**, because every caller here would have to catch it and the one that
 * forgot would take the process down.
 */
async function attemptWithin(
  connect: () => Promise<RequestHandler>,
  deadlineMs: number,
): Promise<{ readonly handler: RequestHandler } | { readonly reason: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const deadline = new Promise<{ readonly reason: string }>((resolve) => {
    timer = setTimeout(() => {
      resolve({ reason: NOT_READY_REASONS.tooSlow });
    }, deadlineMs);
    timer.unref();
  });

  try {
    return await Promise.race([
      connect().then(
        (handler) => ({ handler }),
        // A rejection is the expected shape of "not ready yet", so it becomes
        // a reason rather than travelling any further as an error.
        (error: unknown) => ({ reason: reasonOf(error) }),
      ),
      deadline,
    ]);
  } finally {
    // Cleared on every path, including the one where the deadline won. A timer
    // left pending is a handle leak, and in a test it is a test that passes
    // and then complains about an open handle.
    clearTimeout(timer);
  }
}

/**
 * Keep trying to become ready, and answer honestly in the meantime.
 */
export function createReadiness(options: ReadinessOptions): ReadinessKeeper {
  const schedule = options.schedule ?? defaultSchedule;

  let current: Readiness = { ready: false, reason: NOT_READY_REASONS.starting };
  let pending: { readonly cancel: () => void } | undefined;
  let stopped = false;

  const attempt = async (): Promise<Readiness> => {
    const result = await attemptWithin(options.connect, options.attemptDeadlineMs);

    // A `stop()` during the attempt means nobody is listening for this answer
    // any more. The state is left as it was rather than being moved by a
    // result that arrived after the lights went out.
    if (stopped) {
      return current;
    }

    current =
      'handler' in result
        ? { ready: true, handler: result.handler }
        : { ready: false, reason: result.reason };

    return current;
  };

  const loop = (): void => {
    void attempt().then((state) => {
      // Ready is terminal: there is nothing left to retry for, and a loop that
      // kept going would rebuild a working merchant on a timer forever.
      if (state.ready || stopped) {
        return;
      }
      pending = schedule(loop, options.retryDelayMs);
    });
  };

  return {
    state: () => current,
    attempt,
    start: () => {
      if (stopped) {
        return;
      }
      loop();
    },
    stop: () => {
      stopped = true;
      pending?.cancel();
      pending = undefined;
    },
  };
}
