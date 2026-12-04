/**
 * The three age-check routes, met as a browser meets them.
 *
 * A real server on an ephemeral port, called with `fetch`, with the chain
 * stood in throughout — so the routing, the refusals and the status codes are
 * exercised for real while nothing is signed, submitted or spent.
 *
 * What these cases are about is the boundary: that a caller cannot assert an
 * outcome, cannot name a session the server did not mint, cannot learn which
 * sessions exist, and cannot get a session reference into a URL.
 */

import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { TransactionHash } from '@concordium/web-sdk';
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome, AgeSessionRef } from '@voxel-guard/shared-types';
import { afterEach, describe, expect, it } from 'vitest';

import { ageClaims, ageContext } from './age-claims.js';
import { createAgeGate, type AgeGate } from './age-gate.js';
import type { AgeBeginning, AgeProof } from './age-proof.js';
import { createCountingAgeSessionRefs } from './age-session-ref.js';
import type { BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import type { Settings } from './config.js';
import {
  AGE_BEGIN_ROUTE,
  AGE_FINISH_ROUTE,
  AGE_STATE_ROUTE,
  createHttpServer,
  LISTEN_ADDRESS,
  readAgeFinishRequest,
  readAgeSessionRequest,
  type AgeParts,
} from './http.js';

const TRANSACTION = 'c'.repeat(64);
const RECORD_HASH = 'd'.repeat(64);

const PASSED: AgeOutcome = {
  outcome: 'passed',
  anchorTransaction: TRANSACTION,
  recordHash: RECORD_HASH,
};
const FAILED: AgeOutcome = { outcome: 'failed', reason: 'the proof did not hold' };
const UNAVAILABLE: AgeOutcome = {
  outcome: 'unavailable',
  reason: 'the chain could not be asked about the proof',
};

const SETTINGS: Settings = {
  port: 0,
  network: 'testnet',
  nodeAddress: 'grpc.testnet.concordium.com',
  nodePort: 20000,
  nodeTimeoutMs: 5000,
  webOrigin: 'http://localhost:5173',
  registryUrl: 'https://agent-registry-mcp.concordium.com/mcp',
  registryTimeoutMs: 15000,
  anchorFinalizationTimeoutMs: 60000,
  ageMinimumYears: 18,
  ageIdentityProviders: [0, 1, 2, 3],
  ageAnchorTimeoutMs: 30000,
  ageMaxChecksInFlight: 8,
  ageSessionTtlMs: 900000,
  playerAccount: 'the-paying-account',
  playerSigningKey: 'not-a-key',
  facilitatorAccount: 'the-fee-account',
  facilitatorSigningKey: 'not-a-key',
  paymentCapAtomic: '1000000',
  facilitatorPort: 8789,
  agentUrl: 'http://127.0.0.1:8788',
};

/**
 * Neither of these is reached by an age check.
 *
 * They are here because `createHttpServer` takes them, and they throw rather
 * than answer: if an age-check route ever asked the chain or the registry
 * anything, a test should fail loudly rather than quietly pass against a
 * plausible stand-in.
 */
const CHAIN: ChainClient = {
  check: () => Promise.reject(new Error('an age check must not ask the chain')),
  settlement: () => Promise.reject(new Error('an age check must not ask the chain')),
  holding: () => Promise.reject(new Error('an age check must not ask the chain')),
};
const BADGES: BadgeCheck = {
  check: () => Promise.reject(new Error('an age check must not ask the registry')),
  establish: () => Promise.reject(new Error('an age check must not ask the registry')),
};

/** A request, as the age proof would have built one. */
function requestFor(session: AgeSessionRef): VerificationRequestV1.Type {
  return VerificationRequestV1.create(
    ageContext(session, new Uint8Array(32).fill(1), 18),
    ageClaims('testnet', 18, [0]),
    TransactionHash.fromHexString(TRANSACTION),
  );
}

/** An age proof stood in: it anchors nothing and judges by instruction. */
function proofThat(options: {
  readonly begins?: 'refused';
  readonly judges?: AgeOutcome;
  readonly gate: AgeGate;
}): AgeProof & { readonly judged: () => number } {
  let judged = 0;
  return {
    judged: () => judged,
    begin: (): Promise<AgeBeginning> => {
      if (options.begins === 'refused') {
        return Promise.resolve({
          outcome: 'refused',
          reason: 'the request anchor did not finalise in time',
        });
      }
      const session = options.gate.mint();
      return Promise.resolve({ outcome: 'begun', session, request: requestFor(session) });
    },
    judge: (): Promise<AgeOutcome> => {
      judged += 1;
      return Promise.resolve(options.judges ?? PASSED);
    },
  };
}

let running: Server | undefined;

async function serve(age?: AgeParts): Promise<string> {
  const server = createHttpServer(
    SETTINGS,
    CHAIN,
    BADGES,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    age,
  );
  running = server;
  await new Promise<void>((resolve) => {
    server.listen(0, LISTEN_ADDRESS, resolve);
  });
  const address = server.address() as AddressInfo;
  return `http://${LISTEN_ADDRESS}:${String(address.port)}`;
}

afterEach(async () => {
  const server = running;
  running = undefined;
  if (server !== undefined) {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }
});

/** A server with a working age check, and the parts a test can inspect. */
function wired(options: { readonly begins?: 'refused'; readonly judges?: AgeOutcome } = {}): {
  readonly age: AgeParts & { readonly proof: ReturnType<typeof proofThat> };
  readonly gate: AgeGate;
} {
  const gate = createAgeGate({
    newSession: createCountingAgeSessionRefs(),
    maxInFlight: 2,
  });
  const proof = proofThat({ ...options, gate });
  return { age: { gate, proof }, gate };
}

function post(base: string, route: string, body?: unknown): Promise<Response> {
  return fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? '{}' : JSON.stringify(body),
  });
}

describe('beginning an age check', () => {
  it('answers a session and the request to put to the wallet', async () => {
    const { age } = wired();
    const base = await serve(age);

    const answer = await post(base, AGE_BEGIN_ROUTE);
    expect(answer.status).toBe(200);

    const body = (await answer.json()) as { session: string; request: unknown };
    expect(body.session).toBe('age-session-1');
    expect(JSON.stringify(body.request)).toContain(TRANSACTION);
  });

  it('remembers the session it handed out, so a proof has a target', async () => {
    const { age, gate } = wired();
    const base = await serve(age);

    const body = (await (await post(base, AGE_BEGIN_ROUTE)).json()) as { session: string };

    expect(gate.lookup(body.session as AgeSessionRef).found).toBe('awaiting');
  });

  it('refuses a body that proposes anything at all', async () => {
    const { age } = wired();
    const base = await serve(age);

    // There is nothing a caller could say about its own age check that the
    // server would believe, so a body is refused rather than ignored — the
    // mistake is made visible instead of hidden.
    for (const body of [{ session: 'mine' }, { outcome: 'passed' }, { minimumAge: 1 }]) {
      const answer = await post(base, AGE_BEGIN_ROUTE, body);
      expect(answer.status).toBe(400);
    }
  });

  it('says plainly when the check could not be begun, handing out no session', async () => {
    const { age, gate } = wired({ begins: 'refused' });
    const base = await serve(age);

    const answer = await post(base, AGE_BEGIN_ROUTE);
    expect(answer.status).toBe(503);

    const body = (await answer.json()) as { error?: string; session?: string };
    expect(body.error).toBe('the request anchor did not finalise in time');
    expect(body.session).toBeUndefined();
    expect(gate.inFlight()).toBe(0);
  });

  it('refuses once too many checks are in flight, before anything is anchored', async () => {
    const { age } = wired();
    const base = await serve(age);

    await post(base, AGE_BEGIN_ROUTE);
    await post(base, AGE_BEGIN_ROUTE);
    const answer = await post(base, AGE_BEGIN_ROUTE);

    expect(answer.status).toBe(429);
    expect(((await answer.json()) as { error: string }).error).toBe(
      'too many age checks are in flight',
    );
  });

  it('says the server does not check ages when nothing is wired', async () => {
    const base = await serve();

    expect((await post(base, AGE_BEGIN_ROUTE)).status).toBe(503);
  });
});

describe('finishing an age check', () => {
  /** Begin, and answer with the session the server minted. */
  async function begun(base: string): Promise<string> {
    const body = (await (await post(base, AGE_BEGIN_ROUTE)).json()) as { session: string };
    return body.session;
  }

  it('answers the outcome the server judged', async () => {
    const { age } = wired();
    const base = await serve(age);
    const session = await begun(base);

    const answer = await post(base, AGE_FINISH_ROUTE, { session, presentation: {} });

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual(PASSED);
  });

  it('unlocks the session a pass was judged for', async () => {
    const { age, gate } = wired();
    const base = await serve(age);
    const session = await begun(base);

    await post(base, AGE_FINISH_ROUTE, { session, presentation: {} });

    expect(gate.state(session as AgeSessionRef)).toBe('unlocked');
  });

  it('leaves the session locked when the proof failed', async () => {
    const { age, gate } = wired({ judges: FAILED });
    const base = await serve(age);
    const session = await begun(base);

    const answer = await post(base, AGE_FINISH_ROUTE, { session, presentation: {} });

    expect(await answer.json()).toEqual(FAILED);
    expect(gate.state(session as AgeSessionRef)).toBe('locked');
  });

  it('reports an outage as an outage, so a player is not told they are too young', async () => {
    const { age, gate } = wired({ judges: UNAVAILABLE });
    const base = await serve(age);
    const session = await begun(base);

    const answer = await post(base, AGE_FINISH_ROUTE, { session, presentation: {} });

    expect(await answer.json()).toEqual(UNAVAILABLE);
    expect(gate.state(session as AgeSessionRef)).toBe('locked');
  });

  it('refuses a session the server never minted, with nothing asked of the chain', async () => {
    const { age } = wired();
    const base = await serve(age);

    const answer = await post(base, AGE_FINISH_ROUTE, {
      session: 'age-20261203-zzzzzzzzzz',
      presentation: {},
    });

    // The carried-over §4.5 case at the boundary: refused on the lookup, so
    // judging is never reached and the chain is never asked anything.
    expect(answer.status).toBe(404);
    expect(age.proof.judged()).toBe(0);
  });

  it('refuses a body with no proof in it, with nothing asked of the chain', async () => {
    const { age } = wired();
    const base = await serve(age);
    const session = await begun(base);

    const answer = await post(base, AGE_FINISH_ROUTE, { session });

    expect(answer.status).toBe(400);
    expect(((await answer.json()) as { error: string }).error).toContain('presentation');
    expect(age.proof.judged()).toBe(0);
  });

  it('judges a proof rather than believing a claimed outcome', async () => {
    const { age } = wired({ judges: FAILED });
    const base = await serve(age);
    const session = await begun(base);

    // A caller smuggling an outcome alongside the proof is refused outright —
    // and even if it got through, the answer comes from the server's own
    // judgement.
    const answer = await post(base, AGE_FINISH_ROUTE, {
      session,
      presentation: {},
      outcome: 'passed',
    });

    expect(answer.status).toBe(400);
    expect(((await answer.json()) as { error: string }).error).toContain('outcome');
  });

  it('refuses a session that has already been judged', async () => {
    const { age } = wired();
    const base = await serve(age);
    const session = await begun(base);
    await post(base, AGE_FINISH_ROUTE, { session, presentation: {} });

    const again = await post(base, AGE_FINISH_ROUTE, { session, presentation: {} });

    expect(again.status).toBe(409);
    // Judged once: the second proof is not judged at all, so it cannot flip
    // the outcome in either direction.
    expect(age.proof.judged()).toBe(1);
  });

  it('frees room in the cap once a check is judged', async () => {
    const { age } = wired();
    const base = await serve(age);
    const first = await begun(base);
    await begun(base);
    expect((await post(base, AGE_BEGIN_ROUTE)).status).toBe(429);

    await post(base, AGE_FINISH_ROUTE, { session: first, presentation: {} });

    expect((await post(base, AGE_BEGIN_ROUTE)).status).toBe(200);
  });
});

describe('asking whether a session is locked', () => {
  it('answers locked for a session that has proved nothing', async () => {
    const { age } = wired();
    const base = await serve(age);
    const body = (await (await post(base, AGE_BEGIN_ROUTE)).json()) as { session: string };

    const answer = await post(base, AGE_STATE_ROUTE, { session: body.session });

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ state: 'locked' });
  });

  it('answers unlocked for a session whose proof passed', async () => {
    const { age } = wired();
    const base = await serve(age);
    const body = (await (await post(base, AGE_BEGIN_ROUTE)).json()) as { session: string };
    await post(base, AGE_FINISH_ROUTE, { session: body.session, presentation: {} });

    const answer = await post(base, AGE_STATE_ROUTE, { session: body.session });

    expect(await answer.json()).toEqual({ state: 'unlocked' });
  });

  it('answers a reference it never minted exactly as it answers an unjudged one', async () => {
    const { age } = wired();
    const base = await serve(age);
    const body = (await (await post(base, AGE_BEGIN_ROUTE)).json()) as { session: string };

    const minted = await post(base, AGE_STATE_ROUTE, { session: body.session });
    const invented = await post(base, AGE_STATE_ROUTE, { session: 'age-20261203-zzzzzzzzzz' });

    // Identical status and identical body. A caller must not be able to learn
    // which references exist by watching which ones answer differently.
    expect(invented.status).toBe(minted.status);
    expect(await invented.json()).toEqual(await minted.json());
  });

  it('answers locked when the server does not check ages at all', async () => {
    const base = await serve();

    // The true answer: a server that cannot check an age has nothing unlocked.
    const answer = await post(base, AGE_STATE_ROUTE, { session: 'anything' });

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ state: 'locked' });
  });

  it('refuses a body carrying anything but the session', async () => {
    const { age } = wired();
    const base = await serve(age);

    for (const body of [
      { session: 'a', state: 'unlocked' },
      { session: 'a', unlocked: true },
    ]) {
      expect((await post(base, AGE_STATE_ROUTE, body)).status).toBe(400);
    }
  });
});

describe('a session reference never travels in a URL', () => {
  it('is a POST on every one of the three routes', async () => {
    const { age } = wired();
    const base = await serve(age);

    // Reached by GET they are a 405, including the one that only reads. A
    // reference in a URL lands in access logs and in a referrer header.
    for (const route of [AGE_BEGIN_ROUTE, AGE_FINISH_ROUTE, AGE_STATE_ROUTE]) {
      const answer = await fetch(`${base}${route}`);
      expect(answer.status).toBe(405);
    }
  });

  it('is not accepted from a query string', async () => {
    const { age } = wired();
    const base = await serve(age);
    const body = (await (await post(base, AGE_BEGIN_ROUTE)).json()) as { session: string };

    const answer = await fetch(`${base}${AGE_STATE_ROUTE}?session=${body.session}`);

    expect(answer.status).toBe(405);
  });
});

describe('reading an age-check request body', () => {
  it('accepts exactly the session', () => {
    expect(readAgeSessionRequest('{"session":"age-1"}')).toEqual({ session: 'age-1' });
  });

  it('refuses a body that is not JSON, or not an object', () => {
    expect(readAgeSessionRequest('nonsense')).toHaveProperty('rejected');
    expect(readAgeSessionRequest('[]')).toHaveProperty('rejected');
    expect(readAgeSessionRequest('null')).toHaveProperty('rejected');
  });

  it('names the fields it refused, never their values', () => {
    const read = readAgeSessionRequest('{"session":"a","outcome":"passed","state":"unlocked"}');

    if (!('rejected' in read)) {
      throw new Error('that body should have been refused');
    }
    expect(read.rejected).toContain('outcome');
    expect(read.rejected).toContain('state');
    expect(read.rejected).not.toContain('passed');
    expect(read.rejected).not.toContain('unlocked');
  });

  it('refuses an empty or missing session', () => {
    expect(readAgeSessionRequest('{"session":""}')).toHaveProperty('rejected');
    expect(readAgeSessionRequest('{"session":"  "}')).toHaveProperty('rejected');
    expect(readAgeSessionRequest('{}')).toHaveProperty('rejected');
    expect(readAgeSessionRequest('{"session":7}')).toHaveProperty('rejected');
  });

  it('accepts a session and a presentation when finishing', () => {
    expect(readAgeFinishRequest('{"session":"age-1","presentation":{"a":1}}')).toEqual({
      session: 'age-1',
      presentation: { a: 1 },
    });
  });

  it('refuses an outcome smuggled alongside the presentation', () => {
    const read = readAgeFinishRequest(
      '{"session":"a","presentation":{},"outcome":"passed","recordHash":"x"}',
    );

    if (!('rejected' in read)) {
      throw new Error('that body should have been refused');
    }
    expect(read.rejected).toContain('outcome');
    expect(read.rejected).toContain('recordHash');
    expect(read.rejected).not.toContain('passed');
  });

  it('refuses a presentation that is not an object', () => {
    expect(readAgeFinishRequest('{"session":"a","presentation":"a proof"}')).toHaveProperty(
      'rejected',
    );
    expect(readAgeFinishRequest('{"session":"a","presentation":null}')).toHaveProperty('rejected');
    expect(readAgeFinishRequest('{"session":"a"}')).toHaveProperty('rejected');
  });
});
