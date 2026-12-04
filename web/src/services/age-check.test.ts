/**
 * The age-check service: what it sends, what it refuses to believe, and the one
 * thing it must never do — unlock something on an answer it could not read.
 *
 * Every case drives the real module against a stood-in `fetch`, so the routes,
 * the bodies and the re-reading are exercised with no server and no network.
 * The SDK is stood in too, because loading it here would fetch a chunk to prove
 * something about JSON.
 */

import type { VerificationRequestV1, VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome } from '@voxel-guard/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { asAgeOutcome, asGateState, createAgeCheckPort, type LoadRequestReader } from './age-check';

const SERVER = 'http://127.0.0.1:8787';
const SESSION = 'age-20261204-abcdefghij';
const TRANSACTION = 'a'.repeat(64);
const RECORD_HASH = 'b'.repeat(64);

const PASSED: AgeOutcome = {
  outcome: 'passed',
  anchorTransaction: TRANSACTION,
  recordHash: RECORD_HASH,
};

/** A request, as the SDK would have rebuilt one. */
const REQUEST = { rebuilt: true } as unknown as VerificationRequestV1.Type;
const PRESENTATION = { presentationContext: {} } as unknown as VerifiablePresentationV1.Type;

/** The SDK, stood in: no chunk fetched to prove something about JSON. */
const READER: LoadRequestReader = () => Promise.resolve({ fromJSON: () => REQUEST });

/**
 * What one call to the server looked like.
 *
 * `undefined` is spelled out rather than left to an optional field:
 * `exactOptionalPropertyTypes` is on, so an absent field and one holding
 * `undefined` are not the same type.
 */
type Call = {
  readonly url: string;
  readonly method: string | undefined;
  readonly body: unknown;
};

/**
 * A `fetch` that answers what a test tells it to, and records what it was sent.
 *
 * Replaces the global, because the module is meant to use the platform's
 * `fetch` exactly as the other services do.
 */
function serverThat(
  answers: readonly (
    | { readonly status: number; readonly json: unknown }
    | { readonly throws: 'network' | 'timeout' }
    | { readonly notJson: true; readonly status?: number }
  )[],
): { readonly calls: readonly Call[] } {
  const calls: Call[] = [];
  const queue = [...answers];

  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next === undefined) {
      return Promise.reject(new Error('nothing left to answer'));
    }
    if ('throws' in next) {
      const error = new Error('no');
      error.name = next.throws === 'timeout' ? 'TimeoutError' : 'TypeError';
      return Promise.reject(error);
    }
    if ('notJson' in next) {
      return Promise.resolve({
        ok: (next.status ?? 200) < 400,
        status: next.status ?? 200,
        json: () => Promise.reject(new Error('not JSON')),
      } as unknown as Response);
    }
    return Promise.resolve({
      ok: next.status < 400,
      status: next.status,
      json: () => Promise.resolve(next.json),
    } as unknown as Response);
  });

  return { calls };
}

function port(): ReturnType<typeof createAgeCheckPort> {
  return createAgeCheckPort({ serverUrl: SERVER, timeoutMs: 1000 }, READER);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('what the service sends', () => {
  it('begins with a POST carrying nothing', async () => {
    const { calls } = serverThat([{ status: 200, json: { session: SESSION, request: {} } }]);

    await port().begin();

    expect(calls[0]?.url).toBe(`${SERVER}/age-check/begin`);
    expect(calls[0]?.method).toBe('POST');
    // Nothing a caller could say about its own check that the server would use.
    expect(calls[0]?.body).toEqual({});
  });

  it('finishes with a POST carrying the session and the presentation', async () => {
    const { calls } = serverThat([{ status: 200, json: PASSED }]);

    await port().finish(SESSION, PRESENTATION);

    expect(calls[0]?.url).toBe(`${SERVER}/age-check/finish`);
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.body).toEqual({ session: SESSION, presentation: PRESENTATION });
  });

  it('asks for a state with a POST carrying the session', async () => {
    const { calls } = serverThat([{ status: 200, json: { state: 'locked' } }]);

    await port().state(SESSION);

    expect(calls[0]?.url).toBe(`${SERVER}/age-check/state`);
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.body).toEqual({ session: SESSION });
  });

  it('never puts the session in a URL, on any route', async () => {
    const { calls } = serverThat([
      { status: 200, json: { session: SESSION, request: {} } },
      { status: 200, json: PASSED },
      { status: 200, json: { state: 'unlocked' } },
    ]);
    const subject = port();

    await subject.begin();
    await subject.finish(SESSION, PRESENTATION);
    await subject.state(SESSION);

    // From a URL it reaches access logs and a referrer header, and it is what
    // an unlocked feature is asked for.
    for (const call of calls) {
      expect(call.url).not.toContain(SESSION);
      expect(call.url).not.toContain('?');
    }
  });

  it('carries the session the server minted, and builds none of its own', async () => {
    serverThat([{ status: 200, json: { session: SESSION, request: {} } }]);

    const begun = await port().begin();

    expect(begun.begun === 'yes' && begun.session).toBe(SESSION);
  });
});

describe('reading an outcome', () => {
  it('reads a pass with both pieces of evidence', () => {
    expect(
      asAgeOutcome({ outcome: 'passed', anchorTransaction: TRANSACTION, recordHash: RECORD_HASH }),
    ).toEqual(PASSED);
  });

  it('reads a failure and an outage, and keeps them apart', () => {
    expect(asAgeOutcome({ outcome: 'failed', reason: 'no' })).toEqual({
      outcome: 'failed',
      reason: 'no',
    });
    expect(asAgeOutcome({ outcome: 'unavailable', reason: 'node' })).toEqual({
      outcome: 'unavailable',
      reason: 'node',
    });
  });

  it('refuses a pass missing its anchor transaction', () => {
    // Repairing this would invent evidence: the transaction and the hash are
    // the whole of what a pass is evidence of.
    expect(asAgeOutcome({ outcome: 'passed', recordHash: RECORD_HASH })).toBeNull();
  });

  it('refuses a pass missing its record hash', () => {
    expect(asAgeOutcome({ outcome: 'passed', anchorTransaction: TRANSACTION })).toBeNull();
  });

  it('refuses a failure that carries evidence', () => {
    // A failure with a transaction would read as a proof that was checked
    // through — the one contradiction the server's shapes make impossible.
    expect(
      asAgeOutcome({ outcome: 'failed', reason: 'no', anchorTransaction: TRANSACTION }),
    ).toBeNull();
    expect(
      asAgeOutcome({ outcome: 'unavailable', reason: 'no', recordHash: RECORD_HASH }),
    ).toBeNull();
  });

  it('refuses an outcome it does not know', () => {
    for (const body of [
      { outcome: 'pending' },
      { outcome: 'passed' },
      { outcome: 'failed' },
      { outcome: 42 },
      {},
      null,
      [],
      'passed',
    ]) {
      expect(asAgeOutcome(body)).toBeNull();
    }
  });

  it('ignores extra fields, so a newer server stays compatible', () => {
    expect(
      asAgeOutcome({
        outcome: 'passed',
        anchorTransaction: TRANSACTION,
        recordHash: RECORD_HASH,
        somethingNew: true,
      }),
    ).toEqual(PASSED);
  });

  it('reads only the two states a gate can be in', () => {
    expect(asGateState({ state: 'locked' })).toBe('locked');
    expect(asGateState({ state: 'unlocked' })).toBe('unlocked');
    for (const body of [{ state: 'pending' }, { state: true }, {}, null]) {
      expect(asGateState(body)).toBeNull();
    }
  });
});

describe('an answer that cannot be read', () => {
  it('is not a failed check', async () => {
    serverThat([{ status: 200, json: { outcome: 'something-else' } }]);

    const judged = await port().finish(SESSION, PRESENTATION);

    expect(judged.judged).toBe('unreadable');
    expect(judged).not.toMatchObject({ outcome: { outcome: 'failed' } });
  });

  it('unlocks nothing', async () => {
    serverThat([{ status: 200, json: { state: 'probably fine' } }]);

    const state = await port().state(SESSION);

    // The whole reason the re-reading is strict: an answer misread as a pass
    // would unlock something.
    expect(state).toEqual({ known: 'no', reason: 'the server answered with something unexpected' });
    expect(state).not.toMatchObject({ state: 'unlocked' });
  });

  it('is not a pass when the evidence is missing', async () => {
    serverThat([{ status: 200, json: { outcome: 'passed' } }]);

    expect((await port().finish(SESSION, PRESENTATION)).judged).toBe('unreadable');
  });

  it('says nothing about a player', async () => {
    serverThat([{ status: 200, json: { outcome: 'nonsense' } }]);

    const judged = await port().finish(SESSION, PRESENTATION);
    const asText = JSON.stringify(judged);

    expect(asText).not.toContain('too young');
    expect(asText).not.toMatch(/\d{8}/);
  });
});

describe('a server that cannot be reached', () => {
  it('is not a failed check, on any route', async () => {
    for (const throws of ['network', 'timeout'] as const) {
      serverThat([{ throws }]);
      const subject = port();

      expect((await subject.begin()).begun).toBe('unreachable');
      expect((await subject.finish(SESSION, PRESENTATION)).judged).toBe('unreachable');
      expect((await subject.state(SESSION)).known).toBe('no');
    }
  });

  it('tells a timeout apart from a refused connection', async () => {
    serverThat([{ throws: 'timeout' }]);
    const timedOut = await port().begin();
    serverThat([{ throws: 'network' }]);
    const refused = await port().begin();

    expect(timedOut).toEqual({ begun: 'unreachable', reason: 'the server did not answer in time' });
    expect(refused).toEqual({ begun: 'unreachable', reason: 'the server could not be reached' });
  });

  it('reads a reply that is not JSON as unreachable rather than as a verdict', async () => {
    serverThat([{ notJson: true }]);

    expect((await port().finish(SESSION, PRESENTATION)).judged).toBe('unreadable');
  });

  it('reads a 500 as a problem and never as a failed check', async () => {
    serverThat([{ status: 500, json: {} }]);
    const subject = port();

    expect((await subject.begin()).begun).toBe('refused');
    serverThat([{ status: 500, json: {} }]);
    expect((await port().finish(SESSION, PRESENTATION)).judged).toBe('unreachable');
  });

  /**
   * The 413 a real proof actually met.
   *
   * On 2026-12-04 a real wallet's presentation was refused by the server for
   * its size, and the page was right about it: a problem with the server, not a
   * statement about the player. The behaviour needed no change — but it arrives
   * through the `!response.ok` catch-all rather than through a case anybody
   * wrote for 413, and a catch-all is correct right up until a branch is added
   * above it. So the status a real proof met is pinned by name.
   *
   * The server-side cap is fixed in `age-proof-body-limit`; this is the browser
   * half of the same finding, and is test-only.
   */
  it('reads a 413 as a problem and never as a failed check', async () => {
    serverThat([{ status: 413, json: { error: 'the request body is too large' } }]);

    const judged = await port().finish(SESSION, PRESENTATION);

    expect(judged).toEqual({
      judged: 'unreachable',
      reason: 'the server reported a problem',
    });
    // Each of these would refuse a player, or unlock a feature, for a reason
    // that is entirely ours.
    expect(JSON.stringify(judged)).not.toContain('failed');
    expect(JSON.stringify(judged)).not.toContain('unavailable');
    expect(JSON.stringify(judged)).not.toContain('passed');
  });

  it('says nothing about a player, however it failed', async () => {
    for (const answer of [
      { throws: 'network' } as const,
      { throws: 'timeout' } as const,
      { status: 500, json: {} },
      { notJson: true } as const,
    ]) {
      serverThat([answer]);
      const asText = JSON.stringify(await port().finish(SESSION, PRESENTATION));

      expect(asText).not.toContain('passed');
      expect(asText).not.toContain('too young');
    }
  });
});

describe('beginning a check the server declines', () => {
  it('reports too many in flight as its own thing', async () => {
    serverThat([{ status: 429, json: { error: 'too many age checks are in flight' } }]);

    expect(await port().begin()).toEqual({
      begun: 'refused',
      reason: 'too many age checks are in flight',
    });
  });

  it('reports an anchor that did not finalise as not begun', async () => {
    serverThat([{ status: 503, json: { error: 'the request anchor did not finalise in time' } }]);

    const begun = await port().begin();

    expect(begun).toEqual({ begun: 'refused', reason: 'the age check could not be begun' });
  });

  it('writes the server own words to the console and not into a reason', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    serverThat([{ status: 503, json: { error: 'block 9f3a… account 4JPYw1tF' } }]);

    const begun = await port().begin();

    expect(logged).toHaveBeenCalled();
    expect(JSON.stringify(begun)).not.toContain('4JPYw1tF');
  });

  it('hands out no request when it was not begun', async () => {
    serverThat([{ status: 503, json: {} }]);

    expect('request' in (await port().begin())).toBe(false);
  });

  it('refuses a reply with no session in it', async () => {
    serverThat([{ status: 200, json: { request: {} } }]);

    expect((await port().begin()).begun).toBe('refused');
  });
});

describe('the locked state is asked for, never remembered', () => {
  it('comes from the server', async () => {
    serverThat([{ status: 200, json: { state: 'unlocked' } }]);

    expect(await port().state(SESSION)).toEqual({ known: 'yes', state: 'unlocked' });
  });

  it('answers locked after a pass when the server says locked', async () => {
    const { calls } = serverThat([
      { status: 200, json: PASSED },
      { status: 200, json: { state: 'locked' } },
    ]);
    const subject = port();

    const judged = await subject.finish(SESSION, PRESENTATION);
    const state = await subject.state(SESSION);

    // What a restarted server looks like. A service that derived the state from
    // the outcome it just saw would show unlocked against a server that says
    // locked — which is the browser deciding something the server owns.
    expect(judged).toEqual({ judged: 'yes', outcome: PASSED });
    expect(state).toEqual({ known: 'yes', state: 'locked' });
    expect(calls).toHaveLength(2);
  });

  it('asks the server every time rather than caching an answer', async () => {
    const { calls } = serverThat([
      { status: 200, json: { state: 'locked' } },
      { status: 200, json: { state: 'unlocked' } },
    ]);
    const subject = port();

    expect(await subject.state(SESSION)).toEqual({ known: 'yes', state: 'locked' });
    expect(await subject.state(SESSION)).toEqual({ known: 'yes', state: 'unlocked' });
    expect(calls).toHaveLength(2);
  });
});

describe('the proof library', () => {
  it('is loaded only once a check is genuinely beginning', async () => {
    let loaded = 0;
    const counted: LoadRequestReader = () => {
      loaded += 1;
      return Promise.resolve({ fromJSON: () => REQUEST });
    };
    serverThat([{ status: 503, json: {} }]);

    await createAgeCheckPort({ serverUrl: SERVER, timeoutMs: 1000 }, counted).begin();

    // The server declined, so there was nothing to rebuild — and a visitor who
    // never gets that far never downloads the chunk.
    expect(loaded).toBe(0);
  });

  it('is loaded when there is a request to rebuild', async () => {
    let loaded = 0;
    const counted: LoadRequestReader = () => {
      loaded += 1;
      return Promise.resolve({ fromJSON: () => REQUEST });
    };
    serverThat([{ status: 200, json: { session: SESSION, request: {} } }]);

    await createAgeCheckPort({ serverUrl: SERVER, timeoutMs: 1000 }, counted).begin();

    expect(loaded).toBe(1);
  });

  it('is not asked for on the other two routes at all', async () => {
    let loaded = 0;
    const counted: LoadRequestReader = () => {
      loaded += 1;
      return Promise.resolve({ fromJSON: () => REQUEST });
    };
    serverThat([
      { status: 200, json: PASSED },
      { status: 200, json: { state: 'locked' } },
    ]);
    const subject = createAgeCheckPort({ serverUrl: SERVER, timeoutMs: 1000 }, counted);

    await subject.finish(SESSION, PRESENTATION);
    await subject.state(SESSION);

    expect(loaded).toBe(0);
  });

  it('reports a library that will not load, rather than throwing', async () => {
    const broken: LoadRequestReader = () => Promise.reject(new Error('no chunk'));
    serverThat([{ status: 200, json: { session: SESSION, request: {} } }]);

    const begun = await createAgeCheckPort({ serverUrl: SERVER, timeoutMs: 1000 }, broken).begin();

    expect(begun).toEqual({ begun: 'refused', reason: 'the proof library could not be loaded' });
  });

  it('reports a request its own SDK cannot read back', async () => {
    const refusing: LoadRequestReader = () =>
      Promise.resolve({
        fromJSON: () => {
          throw new Error('not a request');
        },
      });
    serverThat([{ status: 200, json: { session: SESSION, request: { wrong: true } } }]);

    const begun = await createAgeCheckPort(
      { serverUrl: SERVER, timeoutMs: 1000 },
      refusing,
    ).begin();

    // Refused rather than handed to a wallet that would refuse it less clearly.
    expect(begun).toEqual({
      begun: 'refused',
      reason: 'the server answered with something unexpected',
    });
  });

  it('hands on the request the SDK rebuilt', async () => {
    serverThat([{ status: 200, json: { session: SESSION, request: { some: 'json' } } }]);

    const begun = await port().begin();

    expect(begun.begun === 'yes' && begun.request).toBe(REQUEST);
  });
});
