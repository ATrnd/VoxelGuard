/**
 * The browser's reading of the record and of the anchor's standing.
 *
 * The four standings as they are *shown* are covered end to end by the page's
 * own tests. What is here is the half the page cannot reach: an answer shaped
 * almost right. A standing is the one thing in this project that says a record
 * is genuine or says it was rewritten, so neither may be arrived at by
 * trusting a field that happened to look plausible.
 *
 * `fetch` is replaced rather than a server started: these are about what the
 * reader does with an answer.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAnchorAsk, createLogReader } from './trust-log';

const SETTINGS = { serverUrl: 'http://127.0.0.1:8787', timeoutMs: 5000 };

const ENTRY = {
  seq: 1,
  prev: '0'.repeat(64),
  source: 'server-observed',
  payload: { kind: 'delivery', order: 'order-1', what: 'kept' },
  hash: 'a'.repeat(64),
};

const TRANSACTION = 'b'.repeat(64);

/** A whole answer carrying this standing. */
function answerWith(anchor: unknown): unknown {
  return { entries: [ENTRY], verdict: { outcome: 'intact', entries: 1 }, anchor };
}

function answering(body: unknown): void {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(body))));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reading the standing', () => {
  const UNREACHABLE = { outcome: 'unreachable', reason: 'the log could not be read' };

  it('reads each of the four standings', async () => {
    const standings = [
      { outcome: 'none' },
      { outcome: 'anchored', seq: 1, hash: 'a'.repeat(64), transaction: TRANSACTION, beyond: 3 },
      { outcome: 'contradicted', seq: 1, transaction: TRANSACTION },
      { outcome: 'unconfirmed', reason: 'the node did not answer' },
    ];

    for (const anchor of standings) {
      answering(answerWith(anchor));

      const reading = await createLogReader(SETTINGS)();

      expect(reading).toMatchObject({ outcome: 'read', view: { anchor } });
    }
  });

  it('refuses an answer carrying no standing at all', async () => {
    // Not defaulted to "nothing anchored": that would invent reassurance
    // nobody sent, about the one thing this readout exists to be honest about.
    answering({ entries: [ENTRY], verdict: { outcome: 'intact', entries: 1 } });

    await expect(createLogReader(SETTINGS)()).resolves.toEqual(UNREACHABLE);
  });

  it('refuses an anchored standing that does not say what lies beyond it', async () => {
    // `beyond` is the part a reader must not be allowed to miss, so an answer
    // without it is not an anchored record as far as this reader is concerned.
    answering(
      answerWith({ outcome: 'anchored', seq: 1, hash: 'a'.repeat(64), transaction: TRANSACTION }),
    );

    await expect(createLogReader(SETTINGS)()).resolves.toEqual(UNREACHABLE);
  });

  it('refuses an anchored standing missing its position, hash or transaction', async () => {
    const broken = [
      { outcome: 'anchored', hash: 'a'.repeat(64), transaction: TRANSACTION, beyond: 0 },
      { outcome: 'anchored', seq: 1, transaction: TRANSACTION, beyond: 0 },
      { outcome: 'anchored', seq: 1, hash: 'a'.repeat(64), beyond: 0 },
      { outcome: 'anchored', seq: 0, hash: 'a'.repeat(64), transaction: TRANSACTION, beyond: 0 },
      { outcome: 'anchored', seq: 1, hash: 'a'.repeat(64), transaction: TRANSACTION, beyond: -1 },
    ];

    for (const anchor of broken) {
      answering(answerWith(anchor));
      await expect(createLogReader(SETTINGS)()).resolves.toEqual(UNREACHABLE);
    }
  });

  it('refuses a contradicted standing that names no position or transaction', async () => {
    // The accusation is the last thing that should be accepted on a guess.
    for (const anchor of [
      { outcome: 'contradicted', transaction: TRANSACTION },
      { outcome: 'contradicted', seq: 1 },
      { outcome: 'contradicted', seq: 'two', transaction: TRANSACTION },
    ]) {
      answering(answerWith(anchor));
      await expect(createLogReader(SETTINGS)()).resolves.toEqual(UNREACHABLE);
    }
  });

  it('refuses an unconfirmed standing with no reason', async () => {
    for (const anchor of [
      { outcome: 'unconfirmed' },
      { outcome: 'unconfirmed', reason: '' },
      { outcome: 'unconfirmed', reason: 7 },
    ]) {
      answering(answerWith(anchor));
      await expect(createLogReader(SETTINGS)()).resolves.toEqual(UNREACHABLE);
    }
  });

  it('refuses an outcome it does not know', async () => {
    for (const anchor of [{ outcome: 'probably-fine' }, {}, 'anchored', 42, null, []]) {
      answering(answerWith(anchor));
      await expect(createLogReader(SETTINGS)()).resolves.toEqual(UNREACHABLE);
    }
  });
});

describe('asking the server to anchor', () => {
  const NOT_ASKED = { outcome: 'unreachable', reason: 'the server could not be asked to anchor' };

  /** What the ask actually sent, so the "nothing at all" rule can be checked. */
  function sent(): { readonly method: string | undefined; readonly body: unknown } {
    const calls = vi.mocked(globalThis.fetch).mock.calls;
    const init = calls[0]?.[1];
    return { method: init?.method, body: init?.body };
  }

  it('reads back an anchor that was written', async () => {
    answering({
      outcome: 'anchored',
      anchor: { seq: 4, hash: 'a'.repeat(64), transaction: TRANSACTION },
    });

    await expect(createAnchorAsk(SETTINGS)()).resolves.toEqual({
      outcome: 'anchored',
      anchor: { seq: 4, hash: 'a'.repeat(64), transaction: TRANSACTION },
    });
  });

  it('reads back nothing-to-anchor and a failure with its reason', async () => {
    answering({ outcome: 'nothing-to-anchor' });
    await expect(createAnchorAsk(SETTINGS)()).resolves.toEqual({ outcome: 'nothing-to-anchor' });

    answering({ outcome: 'failed', reason: 'the anchor did not finalise in time' });
    await expect(createAnchorAsk(SETTINGS)()).resolves.toEqual({
      outcome: 'failed',
      reason: 'the anchor did not finalise in time',
    });
  });

  it('sends a POST carrying nothing, because the record is the server’s', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ outcome: 'nothing-to-anchor' })))),
    );

    await createAnchorAsk(SETTINGS)();

    expect(sent().method).toBe('POST');
    // Nothing to send, and the server rejects a request carrying a field
    // rather than ignoring it — so inventing one here would be refused.
    expect(sent().body).toBeUndefined();
  });

  it('says it could not ask when nothing is listening', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('nothing listening')));

    await expect(createAnchorAsk(SETTINGS)()).resolves.toEqual(NOT_ASKED);
  });

  it('says it could not ask when the server refused the request', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: 'this server does not anchor' }), { status: 503 }),
      ),
    );

    await expect(createAnchorAsk(SETTINGS)()).resolves.toEqual(NOT_ASKED);
  });

  it('says it could not ask when the answer is not one it understands', async () => {
    for (const body of [
      { outcome: 'anchored' },
      { outcome: 'anchored', anchor: { seq: 1, hash: 'a'.repeat(64) } },
      { outcome: 'anchored', anchor: { seq: 0, hash: 'a'.repeat(64), transaction: TRANSACTION } },
      { outcome: 'failed' },
      { outcome: 'failed', reason: '' },
      { outcome: 'something-else' },
      'anchored',
      null,
      [],
    ]) {
      answering(body);
      await expect(createAnchorAsk(SETTINGS)()).resolves.toEqual(NOT_ASKED);
    }
  });

  it('says it could not ask when the answer is not JSON', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('not json at all')));

    await expect(createAnchorAsk(SETTINGS)()).resolves.toEqual(NOT_ASKED);
  });
});
