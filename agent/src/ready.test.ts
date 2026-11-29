import { describe, expect, it, vi } from 'vitest';

import type { RequestHandler } from './merchant.js';
import { createReadiness, NOT_READY_REASONS } from './ready.js';

/**
 * Becoming ready, in every order and every failure.
 *
 * The cases that matter are the negative ones: a facilitator that is absent, a
 * facilitator that hangs, and a facilitator that appears late. The agent must
 * survive all three, and the first two must not be reported as readiness.
 *
 * Time is injected rather than faked. Every case drives `attempt` directly, so
 * nothing here waits and nothing depends on a timer firing — the one case about
 * the retry *schedule* asserts on the injected scheduler instead.
 */

/** A handler that would serve, if it were ever reached. */
function handlerThatWouldServe(): RequestHandler {
  return () => {
    throw new Error('the handler was called, which these cases never do');
  };
}

/** A scheduler that records instead of waiting. */
function recordingSchedule(): {
  readonly schedule: (run: () => void, afterMs: number) => { readonly cancel: () => void };
  readonly delays: readonly number[];
  readonly runNext: () => void;
  readonly cancelled: () => number;
} {
  const delays: number[] = [];
  const queued: (() => void)[] = [];
  let cancelled = 0;

  return {
    schedule: (run, afterMs) => {
      delays.push(afterMs);
      queued.push(run);
      return {
        cancel: () => {
          cancelled += 1;
        },
      };
    },
    delays,
    runNext: () => {
      const next = queued.shift();
      next?.();
    },
    cancelled: () => cancelled,
  };
}

describe('before anything has been tried', () => {
  it('is not ready, and says it is starting', () => {
    const keeper = createReadiness({
      connect: () => Promise.resolve(handlerThatWouldServe()),
      attemptDeadlineMs: 50,
      retryDelayMs: 10,
    });

    const state = keeper.state();

    expect(state.ready).toBe(false);
    if (state.ready) {
      throw new Error('expected not-ready before the first attempt');
    }
    expect(state.reason).toBe(NOT_READY_REASONS.starting);
  });
});

describe('a facilitator that answers', () => {
  it('becomes ready, carrying the handler it will serve with', async () => {
    const handler = handlerThatWouldServe();
    const keeper = createReadiness({
      connect: () => Promise.resolve(handler),
      attemptDeadlineMs: 50,
      retryDelayMs: 10,
    });

    const state = await keeper.attempt();

    expect(state.ready).toBe(true);
    if (!state.ready) {
      throw new Error('expected ready');
    }
    // The handler travels with the verdict, so there is no state in which the
    // agent believes it is ready and has nothing to serve with.
    expect(state.handler).toBe(handler);
  });
});

describe('a facilitator that is not there', () => {
  it('does not throw, and reports not ready', async () => {
    const keeper = createReadiness({
      connect: () => Promise.reject(new Error('ECONNREFUSED')),
      attemptDeadlineMs: 50,
      retryDelayMs: 10,
    });

    // The whole point: a rejection here is the normal case, not an error.
    const state = await keeper.attempt();

    expect(state.ready).toBe(false);
    if (state.ready) {
      throw new Error('expected not-ready with no facilitator');
    }
    expect(state.reason).toBe(NOT_READY_REASONS.unreachable);
  });

  it('gives a reason that says what to do about it', async () => {
    const keeper = createReadiness({
      connect: () => Promise.reject(new Error('ECONNREFUSED')),
      attemptDeadlineMs: 50,
      retryDelayMs: 10,
    });

    const state = await keeper.attempt();
    if (state.ready) {
      throw new Error('expected not-ready');
    }
    expect(state.reason).toContain('facilitator');
    expect(state.reason).toContain('running');
  });

  it('never lets the facilitator’s own error text out', async () => {
    // The failing direction: the rejection carries something that must not be
    // echoed. Reasons are ours, and a library message could hold an address.
    const secret = 'c'.repeat(64);
    const keeper = createReadiness({
      connect: () => Promise.reject(new Error(`connect failed with key ${secret}`)),
      attemptDeadlineMs: 50,
      retryDelayMs: 10,
    });

    const state = await keeper.attempt();
    if (state.ready) {
      throw new Error('expected not-ready');
    }
    expect(state.reason).not.toContain(secret);
  });
});

describe('a facilitator that accepts and then says nothing', () => {
  it('is abandoned at the deadline rather than wedging forever', async () => {
    // The case a plain retry loop misses. A connect that never settles looks
    // identical to one in progress, and an agent stuck mid-attempt reports
    // whatever it last believed — which could be "starting" for all time.
    const keeper = createReadiness({
      connect: () => new Promise<RequestHandler>(() => {}),
      attemptDeadlineMs: 1,
      retryDelayMs: 10,
    });

    const state = await keeper.attempt();

    expect(state.ready).toBe(false);
    if (state.ready) {
      throw new Error('expected the attempt to be abandoned');
    }
    expect(state.reason).toBe(NOT_READY_REASONS.tooSlow);
  });
});

describe('a facilitator that appears late', () => {
  it('becomes ready with no restart', async () => {
    const handler = handlerThatWouldServe();
    let facilitatorIsUp = false;
    const keeper = createReadiness({
      connect: () =>
        facilitatorIsUp ? Promise.resolve(handler) : Promise.reject(new Error('ECONNREFUSED')),
      attemptDeadlineMs: 50,
      retryDelayMs: 10,
    });

    expect((await keeper.attempt()).ready).toBe(false);

    // The server starts, well after the agent did. Nothing is restarted.
    facilitatorIsUp = true;

    expect((await keeper.attempt()).ready).toBe(true);
  });

  it('keeps retrying on a schedule until it is ready', async () => {
    const recorder = recordingSchedule();
    let attempts = 0;
    const keeper = createReadiness({
      connect: () => {
        attempts += 1;
        return attempts < 3
          ? Promise.reject(new Error('ECONNREFUSED'))
          : Promise.resolve(handlerThatWouldServe());
      },
      attemptDeadlineMs: 50,
      retryDelayMs: 250,
      schedule: recorder.schedule,
    });

    keeper.start();
    // Each attempt is a microtask chain, so letting the queue drain between
    // scheduled runs is what advances this — no clock involved.
    await vi.waitFor(() => {
      expect(recorder.delays.length).toBe(1);
    });
    recorder.runNext();
    await vi.waitFor(() => {
      expect(recorder.delays.length).toBe(2);
    });
    recorder.runNext();
    await vi.waitFor(() => {
      expect(keeper.state().ready).toBe(true);
    });

    expect(attempts).toBe(3);
    expect(recorder.delays).toEqual([250, 250]);
  });

  it('stops retrying once ready, rather than rebuilding on a timer forever', async () => {
    const recorder = recordingSchedule();
    const keeper = createReadiness({
      connect: () => Promise.resolve(handlerThatWouldServe()),
      attemptDeadlineMs: 50,
      retryDelayMs: 250,
      schedule: recorder.schedule,
    });

    keeper.start();
    await vi.waitFor(() => {
      expect(keeper.state().ready).toBe(true);
    });

    expect(recorder.delays).toEqual([]);
  });
});

describe('stopping', () => {
  it('cancels a pending retry', async () => {
    const recorder = recordingSchedule();
    const keeper = createReadiness({
      connect: () => Promise.reject(new Error('ECONNREFUSED')),
      attemptDeadlineMs: 50,
      retryDelayMs: 250,
      schedule: recorder.schedule,
    });

    keeper.start();
    await vi.waitFor(() => {
      expect(recorder.delays.length).toBe(1);
    });
    keeper.stop();

    expect(recorder.cancelled()).toBe(1);
  });

  it('is safe to call twice, and before starting', () => {
    const keeper = createReadiness({
      connect: () => Promise.reject(new Error('ECONNREFUSED')),
      attemptDeadlineMs: 50,
      retryDelayMs: 10,
    });

    expect(() => {
      keeper.stop();
      keeper.stop();
    }).not.toThrow();
  });

  it('does not move the state with an answer that arrives after stopping', async () => {
    let settle: ((handler: RequestHandler) => void) | undefined;
    const keeper = createReadiness({
      connect: () =>
        new Promise<RequestHandler>((resolve) => {
          settle = resolve;
        }),
      attemptDeadlineMs: 1000,
      retryDelayMs: 10,
    });

    const inFlight = keeper.attempt();
    keeper.stop();
    settle?.(handlerThatWouldServe());
    await inFlight;

    // Nobody is listening any more. Becoming ready after being stopped would
    // leave a keeper that reports ready and has been told to shut down.
    expect(keeper.state().ready).toBe(false);
  });
});
