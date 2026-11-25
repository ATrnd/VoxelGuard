/**
 * Asking the chain, without a chain.
 *
 * These drive the real waiting and failure handling through the node-reader
 * seam, so the timeout and the reasons are exercised rather than stood in for.
 * No network, and no real time: the slow case uses fake timers.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { chainClientOver, type NodeReader } from './chain.js';

const ANSWERS: NodeReader = {
  bestBlockHeight: () => Promise.resolve(51289239n),
  peerVersion: () => Promise.resolve('10.0.11'),
};

/** A reader that never answers, for the slow case. */
const NEVER: NodeReader = {
  bestBlockHeight: () => new Promise<bigint>(() => undefined),
  peerVersion: () => new Promise<string>(() => undefined),
};

function refusing(message: string): NodeReader {
  return {
    bestBlockHeight: () => Promise.reject(new Error(message)),
    peerVersion: () => Promise.reject(new Error(message)),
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
