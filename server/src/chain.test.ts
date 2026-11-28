/**
 * Asking the chain, without a chain.
 *
 * These drive the real waiting and failure handling through the node-reader
 * seam, so the timeout and the reasons are exercised rather than stood in for.
 * No network, and no real time: the slow case uses fake timers.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { chainClientOver, type NodeReader, type NodeTransaction } from './chain.js';

/** Questions these status cases never ask. Reaching one is the bug. */
const NOT_ASKED = {
  transaction: () => Promise.reject(new Error('a status check must not ask about a transaction')),
  tokenBalance: () => Promise.reject(new Error('a status check must not ask about a balance')),
};

const ANSWERS: NodeReader = {
  bestBlockHeight: () => Promise.resolve(51289239n),
  peerVersion: () => Promise.resolve('10.0.11'),
  ...NOT_ASKED,
};

/** A reader that never answers, for the slow case. */
const NEVER: NodeReader = {
  bestBlockHeight: () => new Promise<bigint>(() => undefined),
  peerVersion: () => new Promise<string>(() => undefined),
  transaction: () => new Promise(() => undefined),
  tokenBalance: () => new Promise(() => undefined),
};

function refusing(message: string): NodeReader {
  return {
    bestBlockHeight: () => Promise.reject(new Error(message)),
    peerVersion: () => Promise.reject(new Error(message)),
    transaction: () => Promise.reject(new Error(message)),
    tokenBalance: () => Promise.reject(new Error(message)),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('a node that answers', () => {
  it('reports its version and how far the chain has got', async () => {
    const status = await chainClientOver(ANSWERS, 5000).check();

    expect(status).toEqual({
      reachable: true,
      nodeVersion: '10.0.11',
      blockHeight: '51289239',
    });
  });

  it('reports the height as text, because it is a bigint', async () => {
    const status = await chainClientOver(ANSWERS, 5000).check();

    expect(status.reachable).toBe(true);
    if (status.reachable) {
      expect(typeof status.blockHeight).toBe('string');
      // Survives JSON, which a bigint would not.
      expect(JSON.parse(JSON.stringify(status))).toEqual(status);
    }
  });
});

describe('a node that does not answer', () => {
  it('reports unavailable with a reason rather than throwing', async () => {
    const status = await chainClientOver(refusing('ECONNREFUSED 127.0.0.1:20000'), 5000).check();

    expect(status.reachable).toBe(false);
    if (!status.reachable) {
      expect(status.reason).not.toBe('');
    }
  });

  it('says it timed out when the failure was a deadline', async () => {
    const status = await chainClientOver(refusing('Deadline exceeded'), 5000).check();

    expect(status).toEqual({ reachable: false, reason: 'the node did not answer in time' });
  });

  it('never puts the thrown detail in the reason', async () => {
    const status = await chainClientOver(
      refusing('connect ECONNREFUSED 10.1.2.3:20000'),
      5000,
    ).check();

    expect(status.reachable).toBe(false);
    if (!status.reachable) {
      expect(status.reason).not.toContain('10.1.2.3');
      expect(status.reason).not.toContain('ECONNREFUSED');
    }
  });
});

describe('a node slower than we are willing to wait', () => {
  it('gives up when the time is up, without the test waiting for it', async () => {
    vi.useFakeTimers();

    const pending = chainClientOver(NEVER, 5000).check();
    await vi.advanceTimersByTimeAsync(5000);

    await expect(pending).resolves.toEqual({
      reachable: false,
      reason: 'the node did not answer in time',
    });
  });

  it('is still waiting just before the time is up', async () => {
    vi.useFakeTimers();

    let settled = false;
    const pending = chainClientOver(NEVER, 5000)
      .check()
      .then((status) => {
        settled = true;
        return status;
      });

    await vi.advanceTimersByTimeAsync(4999);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(settled).toBe(true);
  });
});

describe('whether the chain settled a transaction', () => {
  /** A reader that answers only about transactions. */
  function sawTransaction(found: NodeTransaction): NodeReader {
    return { ...ANSWERS, transaction: () => Promise.resolve(found) };
  }

  it('reports a successful final transaction as settled', async () => {
    const client = chainClientOver(sawTransaction({ state: 'final', succeeded: true }), 5000);

    await expect(client.settlement('abc123')).resolves.toEqual({ outcome: 'settled' });
  });

  it('reports a failed final transaction as not settled', async () => {
    const client = chainClientOver(sawTransaction({ state: 'final', succeeded: false }), 5000);
    const settlement = await client.settlement('abc123');

    expect(settlement.outcome).toBe('not-settled');
  });

  it('reports a pending transaction as could-not-confirm, never as failed', async () => {
    const client = chainClientOver(sawTransaction({ state: 'pending' }), 5000);
    const settlement = await client.settlement('abc123');

    // The money may well have moved. Calling this a failure is the mistake.
    expect(settlement.outcome).toBe('could-not-confirm');
    expect(settlement.outcome).not.toBe('not-settled');
  });

  it('reports an absent transaction as could-not-confirm', async () => {
    // Absent for a moment after submission is normal; it is not evidence of
    // failure, and the deadline is what stops the waiting.
    const client = chainClientOver(sawTransaction({ state: 'absent' }), 5000);

    expect((await client.settlement('abc123')).outcome).toBe('could-not-confirm');
  });

  it('keeps the three outcomes distinct', async () => {
    const outcomes = await Promise.all(
      (
        [
          { state: 'final', succeeded: true },
          { state: 'final', succeeded: false },
          { state: 'pending' },
        ] as const
      ).map(
        async (found) =>
          (await chainClientOver(sawTransaction(found), 5000).settlement('abc123')).outcome,
      ),
    );

    expect(new Set(outcomes).size).toBe(3);
  });

  it('gives up on its own deadline rather than waiting on the node', async () => {
    vi.useFakeTimers();
    const client = chainClientOver(NEVER, 5000);

    const asked = client.settlement('abc123');
    await vi.advanceTimersByTimeAsync(5000);

    const settlement = await asked;
    expect(settlement.outcome).toBe('could-not-confirm');
    // Nothing left behind to keep the process alive.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('answers with a value when the node throws, and never throws itself', async () => {
    const client = chainClientOver(refusing('deadline exceeded'), 5000);

    await expect(client.settlement('abc123')).resolves.toMatchObject({
      outcome: 'could-not-confirm',
    });
  });
});

describe('what an account holds', () => {
  function holding(balance: string | null): NodeReader {
    return { ...ANSWERS, tokenBalance: () => Promise.resolve(balance) };
  }

  it('reports the balance in the smallest unit', async () => {
    const client = chainClientOver(holding('100000000'), 5000);

    await expect(client.holding('an-account', 'EUDemo')).resolves.toEqual({
      outcome: 'holds',
      atomic: '100000000',
    });
  });

  it('reports holding none as zero, not as an outage', async () => {
    // An account absent from an allow-listed token holds none of it. That is
    // an answer, and it should read as "cannot afford", not "cannot tell".
    const client = chainClientOver(holding(null), 5000);

    await expect(client.holding('an-account', 'EUDemo')).resolves.toEqual({
      outcome: 'holds',
      atomic: '0',
    });
  });

  it('reports could-not-read when the node throws', async () => {
    const client = chainClientOver(refusing('connection refused'), 5000);
    const answer = await client.holding('an-account', 'EUDemo');

    expect(answer.outcome).toBe('could-not-read');
    // Distinguishable from a balance that was read and found to be zero.
    expect(answer).not.toEqual({ outcome: 'holds', atomic: '0' });
  });

  it('gives up on its own deadline', async () => {
    vi.useFakeTimers();
    const client = chainClientOver(NEVER, 5000);

    const asked = client.holding('an-account', 'EUDemo');
    await vi.advanceTimersByTimeAsync(5000);

    expect((await asked).outcome).toBe('could-not-read');
    expect(vi.getTimerCount()).toBe(0);
  });
});
