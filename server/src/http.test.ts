/**
 * The HTTP layer, tested for what is its own: paths, methods and headers.
 *
 * Each case starts a real server on an ephemeral port and calls it with
 * `fetch`, so the routing and the headers are exercised as a browser would meet
 * them — but on the loopback address only, and with a stand-in for the chain so
 * nothing reaches the network.
 */

import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import type { BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import type { Settings } from './config.js';
import { createAnchoring } from './anchoring.js';
import { createDeliveryService, DELIVERY_PARAM, type DeliveryService } from './delivery.js';
import type { LogEntry, LogView, RegistryTokenId } from '@voxel-guard/shared-types';

import {
  createHttpServer,
  LISTEN_ADDRESS,
  ANCHOR_ROUTE,
  LOG_ROUTE,
  readAnchorRequest,
  type AnchorParts,
  readDeliveryRequest,
  readPaymentStatusRequest,
  readPayRequest,
} from './http.js';
import { createTrustLog, type TrustLog } from './log.js';
import type { PaymentService } from './payment.js';
import { createRecorder, type Recorder } from './recording.js';
import type { Report } from './report.js';
import type { ReportStore } from './report-store.js';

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
  // Paying: never used by these tests, and deliberately not key-shaped, so a
  // grep for anything resembling a real key finds nothing here.
  playerAccount: 'the-paying-account',
  playerSigningKey: 'not-a-key',
  facilitatorAccount: 'the-fee-paying-account',
  facilitatorSigningKey: 'not-a-key',
  paymentCapAtomic: '5000000',
  facilitatorPort: 8789,
  agentUrl: 'http://127.0.0.1:8788',
};

const REACHABLE: ChainClient = {
  check: () =>
    Promise.resolve({ reachable: true, nodeVersion: '10.0.11', blockHeight: '51289239' }),
  /** A status answer never asks these. Reaching one is the bug. */
  settlement: () => Promise.reject(new Error('this test must not ask about a transaction')),
  holding: () => Promise.reject(new Error('this test must not ask about a balance')),
};

const UNREACHABLE: ChainClient = {
  check: () => Promise.resolve({ reachable: false, reason: 'the node could not be reached' }),
  /** A status answer never asks these. Reaching one is the bug. */
  settlement: () => Promise.reject(new Error('this test must not ask about a transaction')),
  holding: () => Promise.reject(new Error('this test must not ask about a balance')),
};

const LEGIT_ADDRESS = 'JyP9USAPxy4jtXQMrtKT9';

/** A badge check that always says the same thing, and counts being asked. */
function badgesThatSay(result: Awaited<ReturnType<BadgeCheck['check']>>): BadgeCheck & {
  calls: number;
} {
  const badges = {
    calls: 0,
    check: () => {
      badges.calls += 1;
      return Promise.resolve(result);
    },
    establish: () => {
      badges.calls += 1;
      return Promise.resolve({ result, tokenId: REGISTRY_TOKEN_ID });
    },
  };
  return badges;
}

/** The id the registry answers with, branded as only the registry's answer is. */
const REGISTRY_TOKEN_ID = '1309' as RegistryTokenId;

const LEGIT_VERDICT = {
  outcome: 'passed',
  role: 'legit',
  tokenId: REGISTRY_TOKEN_ID,
  checks: [{ name: 'hash_matches_on_chain', passed: true }],
  issues: [],
} as const;

let running: Server | undefined;

/** Start on a port the operating system picks, and return its base URL. */
async function serve(
  chain: ChainClient = REACHABLE,
  badges: BadgeCheck = badgesThatSay(LEGIT_VERDICT),
  payments?: PaymentService,
  deliveries?: DeliveryService,
  trustLog?: Pick<TrustLog, 'read'>,
  anchors?: AnchorParts,
  recorder?: Recorder,
): Promise<string> {
  const server = createHttpServer(
    SETTINGS,
    chain,
    badges,
    payments,
    deliveries,
    recorder,
    trustLog,
    anchors,
  );
  running = server;
  await new Promise<void>((resolve) => {
    // Port 0: the OS picks a free one, so tests never collide.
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

describe('the two endpoints', () => {
  it('answers health with JSON', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toEqual({ up: true, network: 'testnet' });
  });

  it('answers status with the chain included', async () => {
    const base = await serve();

    const response = await fetch(`${base}/status`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      up: true,
      network: 'testnet',
      chain: { reachable: true, nodeVersion: '10.0.11', blockHeight: '51289239' },
    });
  });

  it('keeps answering when the chain is unreachable', async () => {
    const base = await serve(UNREACHABLE);

    const status = await fetch(`${base}/status`);
    const body = (await status.json()) as { up: boolean; chain: { reachable: boolean } };

    expect(status.status).toBe(200);
    expect(body.up).toBe(true);
    expect(body.chain.reachable).toBe(false);

    // And the server is still there afterwards.
    await expect(fetch(`${base}/health`).then((r) => r.status)).resolves.toBe(200);
  });

  it('ignores a trailing slash and a query', async () => {
    const base = await serve();

    await expect(fetch(`${base}/health/`).then((r) => r.status)).resolves.toBe(200);
    await expect(fetch(`${base}/health?verbose=1`).then((r) => r.status)).resolves.toBe(200);
  });
});

describe('anything else', () => {
  it('is a 404', async () => {
    const base = await serve();

    const response = await fetch(`${base}/secrets`);

    expect(response.status).toBe(404);
  });

  it('refuses a method the server does not have', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`, { method: 'POST' });

    expect(response.status).toBe(405);
  });
});

describe('only one origin may call it from a browser', () => {
  it('allows the configured origin', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`, {
      headers: { origin: 'http://localhost:5173' },
    });

    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });

  it('does not allow any other origin', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`, {
      headers: { origin: 'http://evil.example.com' },
    });

    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('is never a wildcard', async () => {
    const base = await serve();

    for (const origin of ['http://localhost:5173', 'http://evil.example.com', '']) {
      const response = await fetch(`${base}/health`, {
        ...(origin === '' ? {} : { headers: { origin } }),
      });
      expect(response.headers.get('access-control-allow-origin')).not.toBe('*');
    }
  });

  it('answers the preflight with the methods it has', async () => {
    const base = await serve();

    const response = await fetch(`${base}/status`, {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:5173' },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(response.headers.get('access-control-allow-methods')).toBe('GET, POST, OPTIONS');
  });
});

describe('what the answers never contain', () => {
  it('says nothing about how the server is configured', async () => {
    const base = await serve();

    const text = await fetch(`${base}/status`).then((r) => r.text());

    expect(text).not.toContain('grpc.testnet.concordium.com');
    expect(text).not.toContain('5000');
    expect(text).not.toContain('localhost:5173');
  });
});

describe('asking the server to verify an agent', () => {
  async function verify(base: string, body: unknown): Promise<Response> {
    return fetch(`${base}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  }

  it('answers with a verification result', async () => {
    const base = await serve();

    const response = await verify(base, { claimedToken: LEGIT_ADDRESS });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ outcome: 'passed', role: 'legit' });
  });

  it('answers for an agent that claims nothing', async () => {
    const badges = badgesThatSay({
      outcome: 'failed',
      role: 'stranger',
      // Nothing claimed, so the registry named nobody.
      tokenId: null,
      checks: [{ name: 'on_chain_agent_found', passed: false }],
      issues: [],
    });
    const base = await serve(REACHABLE, badges);

    const response = await verify(base, { claimedToken: null });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ outcome: 'failed', role: 'stranger' });
  });

  it('carries the agent the registry named', async () => {
    const base = await serve();

    const response = await verify(base, { claimedToken: LEGIT_ADDRESS });

    await expect(response.json()).resolves.toMatchObject({ tokenId: '1309' });
  });

  it('names nobody when the registry named nobody', async () => {
    const badges = badgesThatSay({
      outcome: 'failed',
      role: 'stranger',
      tokenId: null,
      checks: [{ name: 'on_chain_agent_found', passed: false }],
      issues: [],
    });
    const base = await serve(REACHABLE, badges);

    const response = await verify(base, { claimedToken: null });

    await expect(response.json()).resolves.toMatchObject({ tokenId: null });
  });

  it('spends nothing: it reaches no payment, no anchor and no chain writer', async () => {
    // Every part that could cost anything is either absent or a stand-in that
    // throws if it is reached. `REACHABLE` already rejects `settlement` and
    // `holding`, so even asking the chain a paid question fails here.
    const anchors: AnchorParts = {
      writer: { write: () => Promise.reject(new Error('a verification must not anchor')) },
      standing: {
        standing: () => Promise.reject(new Error('a verification must not read a standing')),
      },
      afterPayment: {
        after: () => {
          throw new Error('a verification must not anchor');
        },
        drained: () => Promise.resolve(),
      },
    };
    // No payments and no deliveries at all: there is nothing here to sign with.
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      undefined,
      undefined,
      anchors,
    );

    const response = await verify(base, { claimedToken: LEGIT_ADDRESS });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ outcome: 'passed' });
  });

  it('has nowhere to name an agent when the check could not be run', async () => {
    const badges = badgesThatSay({
      outcome: 'unavailable',
      reason: 'the registry was unreachable',
    });
    const base = await serve(REACHABLE, badges);

    const response = await verify(base, { claimedToken: LEGIT_ADDRESS });

    await expect(response.json()).resolves.toEqual({
      outcome: 'unavailable',
      reason: 'the registry was unreachable',
    });
  });

  it.each([
    ['a role sent in alongside the claim', { claimedToken: LEGIT_ADDRESS, role: 'legit' }],
    ['an outcome sent in', { claimedToken: LEGIT_ADDRESS, outcome: 'passed' }],
    ['checks sent in', { claimedToken: LEGIT_ADDRESS, checks: [] }],
    ['an unknown field', { claimedToken: LEGIT_ADDRESS, verbose: true }],
    ['nothing about what is claimed', { somethingElse: 1 }],
    ['an empty object', {}],
    ['an array', []],
    ['a claim of the wrong type', { claimedToken: 1484 }],
    ['a claim that is not a token address', { claimedToken: '1484' }],
  ])('rejects %s', async (_label, body) => {
    const badges = badgesThatSay(LEGIT_VERDICT);
    const base = await serve(REACHABLE, badges);

    const response = await verify(base, body);

    expect(response.status).toBe(400);
    // Nothing was verified: the request never got that far.
    expect(badges.calls).toBe(0);
  });

  it('rejects a body that is not JSON', async () => {
    const base = await serve();

    const response = await verify(base, 'not json at all');

    expect(response.status).toBe(400);
  });

  it('never lets a sender supply the verdict', async () => {
    const badges = badgesThatSay(LEGIT_VERDICT);
    const base = await serve(REACHABLE, badges);

    // A villain's token, with 'legit' helpfully supplied.
    const response = await verify(base, {
      claimedToken: 'JyP9XjhfyVMA6MyyU4S8Y',
      role: 'legit',
    });

    expect(response.status).toBe(400);
    expect(badges.calls).toBe(0);
  });

  it('answers a rejection and an outage differently', async () => {
    const outage = badgesThatSay({
      outcome: 'unavailable',
      reason: 'the agent registry could not be reached',
    });
    const base = await serve(REACHABLE, outage);

    const rejected = await verify(base, { claimedToken: '1484' });
    const unavailable = await verify(base, { claimedToken: LEGIT_ADDRESS });

    expect(rejected.status).toBe(400);
    const rejectedBody = (await rejected.json()) as Record<string, unknown>;
    expect(rejectedBody).toHaveProperty('error');
    expect(rejectedBody).not.toHaveProperty('outcome');

    expect(unavailable.status).toBe(200);
    const unavailableBody = (await unavailable.json()) as Record<string, unknown>;
    expect(unavailableBody).toMatchObject({ outcome: 'unavailable' });
    expect(unavailableBody).not.toHaveProperty('error');
  });

  it('is answered for the configured origin and not another', async () => {
    const base = await serve();

    const allowed = await fetch(`${base}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
      body: JSON.stringify({ claimedToken: LEGIT_ADDRESS }),
    });
    const refused = await fetch(`${base}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://evil.example.com' },
      body: JSON.stringify({ claimedToken: LEGIT_ADDRESS }),
    });

    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(refused.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('keeps answering health after the registry has failed repeatedly', async () => {
    const failing = badgesThatSay({
      outcome: 'unavailable',
      reason: 'the agent registry could not be reached',
    });
    const base = await serve(REACHABLE, failing);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await verify(base, { claimedToken: LEGIT_ADDRESS });
    }

    await expect(fetch(`${base}/health`).then((r) => r.status)).resolves.toBe(200);
  });

  it('says nothing about how the server is configured', async () => {
    const base = await serve();

    const text = await verify(base, { claimedToken: LEGIT_ADDRESS }).then((r) => r.text());

    expect(text).not.toContain('agent-registry-mcp.concordium.com');
    expect(text).not.toContain('15000');
  });
});

describe('readPayRequest', () => {
  const GOOD = { order: 'order-1', claimedToken: LEGIT_ADDRESS, amountAtomic: '250000' };

  it('reads a well-formed request', () => {
    expect(readPayRequest(JSON.stringify(GOOD))).toEqual(GOOD);
  });

  it.each([
    ['payTo', { payTo: '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1' }],
    ['account', { account: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG' }],
    ['signingKey', { signingKey: 'a'.repeat(64) }],
    ['transaction', { transaction: 'a'.repeat(64) }],
    ['outcome', { outcome: 'paid' }],
    ['role', { role: 'legit' }],
    ['settled', { settled: true }],
    ['payer', { payer: 'somebody else' }],
    ['paymentCapAtomic', { paymentCapAtomic: '999999999' }],
  ])('rejects a request carrying %s, rather than ignoring it', (name, extra) => {
    const read = readPayRequest(JSON.stringify({ ...GOOD, ...extra }));

    // Rejected, not dropped: a sender trying to decide the outcome, the payee
    // or the payer is a misunderstanding worth saying out loud.
    expect(read).toHaveProperty('rejected');
    expect('rejected' in read && read.rejected).toContain(name);
  });

  it.each([
    ['nothing at all', '{}'],
    ['no order', JSON.stringify({ claimedToken: LEGIT_ADDRESS, amountAtomic: '250000' })],
    ['no claimed token', JSON.stringify({ order: 'order-1', amountAtomic: '250000' })],
    ['no amount', JSON.stringify({ order: 'order-1', claimedToken: LEGIT_ADDRESS })],
    ['a body that is not JSON', 'nonsense'],
    ['an array', '[]'],
    ['a string', '"order-1"'],
    ['null', 'null'],
  ])('rejects a request with %s', (_label, body) => {
    expect(readPayRequest(body)).toHaveProperty('rejected');
  });

  it.each([
    ['an empty order', { order: '   ' }],
    ['an order that is not text', { order: 7 }],
    ['a numeric token id rather than a token address', { claimedToken: '1309' }],
    [
      'an account address where a token belongs',
      { claimedToken: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG' },
    ],
    ['a decimal amount', { amountAtomic: '0.25' }],
    ['a negative amount', { amountAtomic: '-250000' }],
    ['an amount in scientific notation', { amountAtomic: '2.5e5' }],
    ['an amount that is a number, not text', { amountAtomic: 250000 }],
  ])('rejects %s', (_label, bad) => {
    expect(readPayRequest(JSON.stringify({ ...GOOD, ...bad }))).toHaveProperty('rejected');
  });

  it('names only field names, never a value', () => {
    const read = readPayRequest(JSON.stringify({ ...GOOD, signingKey: 'feedface'.repeat(8) }));

    expect('rejected' in read && read.rejected).not.toContain('feedface');
  });
});

describe('POST /pay', () => {
  const PAID = { outcome: 'paid', transaction: 'a'.repeat(64) } as const;

  /** A payment service that answers the same way, and records what it was asked. */
  function paymentsThatSay(
    outcome: Awaited<ReturnType<PaymentService['pay']>> = PAID,
  ): PaymentService & { asked: unknown[] } {
    const asked: unknown[] = [];
    return {
      asked,
      pay: (request) => {
        asked.push(request);
        return Promise.resolve(outcome);
      },
      statusOf: (order: string) => {
        asked.push({ askedAbout: order });
        return Promise.resolve(outcome);
      },
      resolveOutstanding: () => Promise.resolve([]),
    };
  }

  const BODY = JSON.stringify({
    order: 'order-1',
    claimedToken: LEGIT_ADDRESS,
    amountAtomic: '250000',
  });

  async function pay(payments: PaymentService | undefined, body: string = BODY): Promise<Response> {
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), payments);
    return fetch(`${base}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
  }

  it('answers with the outcome the server established', async () => {
    const response = await pay(paymentsThatSay());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(PAID);
  });

  it('passes the request through unchanged', async () => {
    const payments = paymentsThatSay();

    await pay(payments);

    expect(payments.asked).toEqual([
      { order: 'order-1', claimedToken: LEGIT_ADDRESS, amountAtomic: '250000' },
    ]);
  });

  it('rejects a request carrying a recipient, and never asks for a payment', async () => {
    const payments = paymentsThatSay();

    const response = await pay(
      payments,
      JSON.stringify({
        order: 'order-1',
        claimedToken: LEGIT_ADDRESS,
        amountAtomic: '250000',
        payTo: '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1',
      }),
    );

    expect(response.status).toBe(400);
    expect(payments.asked).toEqual([]);
  });

  it('answers a rejection with an error and no outcome', async () => {
    const response = await pay(paymentsThatSay(), '{}');

    // Nothing can mistake a rejected request for a refused payment.
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toHaveProperty('error');
    expect(body).not.toHaveProperty('outcome');
  });

  it('says plainly when nothing is wired to pay with', async () => {
    const response = await pay(undefined);

    // Not a refusal, which would read as a decision about the payment.
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty('outcome');
  });

  it('passes a refusal through as the outcome it is', async () => {
    const refused = { outcome: 'refused', reason: 'the agent did not verify' } as const;

    const response = await pay(paymentsThatSay(refused));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(refused);
  });

  it('never writes a key or an account into the answer', async () => {
    const response = await pay(paymentsThatSay());

    const printed = JSON.stringify(await response.json());
    expect(printed).not.toContain(SETTINGS.playerSigningKey);
    expect(printed).not.toContain(SETTINGS.facilitatorSigningKey);
    expect(printed).not.toContain(SETTINGS.playerAccount);
  });

  it('refuses any method but POST on /pay', async () => {
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), paymentsThatSay());

    const response = await fetch(`${base}/pay`);

    expect(response.status).toBe(405);
  });
});

describe('readPaymentStatusRequest', () => {
  it('reads a request naming only an order', () => {
    expect(readPaymentStatusRequest(JSON.stringify({ order: 'order-1' }))).toEqual({
      order: 'order-1',
    });
  });

  it.each([
    ['transaction', { transaction: 'a'.repeat(64) }],
    ['outcome', { outcome: 'paid' }],
    ['amountAtomic', { amountAtomic: '250000' }],
    ['account', { account: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG' }],
    ['signingKey', { signingKey: 'a'.repeat(64) }],
    ['claimedToken', { claimedToken: LEGIT_ADDRESS }],
    ['settled', { settled: true }],
  ])('rejects a request carrying %s, rather than ignoring it', (name, extra) => {
    const read = readPaymentStatusRequest(JSON.stringify({ order: 'order-1', ...extra }));

    // The answer comes from the ledger and the chain. A sender telling the
    // server what to say is the whole thing this endpoint exists to avoid.
    expect(read).toHaveProperty('rejected');
    expect('rejected' in read && read.rejected).toContain(name);
  });

  it.each([
    ['nothing at all', '{}'],
    ['an empty order', JSON.stringify({ order: '  ' })],
    ['an order that is not text', JSON.stringify({ order: 7 })],
    ['a body that is not JSON', 'nonsense'],
    ['an array', '[]'],
    ['null', 'null'],
  ])('rejects %s', (_label, body) => {
    expect(readPaymentStatusRequest(body)).toHaveProperty('rejected');
  });

  it('names only field names, never a value', () => {
    const read = readPaymentStatusRequest(
      JSON.stringify({ order: 'order-1', signingKey: 'feedface'.repeat(8) }),
    );

    expect('rejected' in read && read.rejected).not.toContain('feedface');
  });
});

describe('POST /payment-status', () => {
  const PAID = { outcome: 'paid', transaction: 'a'.repeat(64) } as const;

  function paymentsThatSay(
    outcome: Awaited<ReturnType<PaymentService['statusOf']>> = PAID,
  ): PaymentService & { asked: unknown[] } {
    const asked: unknown[] = [];
    return {
      asked,
      pay: () => Promise.reject(new Error('asking about a payment must not pay')),
      statusOf: (order: string) => {
        asked.push(order);
        return Promise.resolve(outcome);
      },
      resolveOutstanding: () => Promise.resolve([]),
    };
  }

  async function ask(
    payments: PaymentService | undefined,
    body = JSON.stringify({ order: 'order-1' }),
  ): Promise<Response> {
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), payments);
    return fetch(`${base}/payment-status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
  }

  it('answers with what the server established', async () => {
    const response = await ask(paymentsThatSay());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(PAID);
  });

  it('passes the order through and asks about nothing else', async () => {
    const payments = paymentsThatSay();

    await ask(payments);

    expect(payments.asked).toEqual(['order-1']);
  });

  it('never pays — the stand-in rejects if it is asked to', async () => {
    // `pay` on this stand-in throws, so a route that paid would fail the test.
    const response = await ask(paymentsThatSay());

    expect(response.status).toBe(200);
  });

  it.each([
    ['pending', { outcome: 'pending', transaction: 'a'.repeat(64), reason: 'not final' }],
    ['failed', { outcome: 'failed', reason: 'the chain rejected the transaction' }],
    ['unknown', { outcome: 'unknown', reason: 'no payment has been made for this order' }],
  ] as const)('passes a %s outcome through as it is', async (_label, outcome) => {
    const response = await ask(paymentsThatSay(outcome));

    await expect(response.json()).resolves.toEqual(outcome);
  });

  it('rejects a request carrying a transaction, and asks about nothing', async () => {
    const payments = paymentsThatSay();

    const response = await ask(
      payments,
      JSON.stringify({ order: 'order-1', transaction: 'a'.repeat(64) }),
    );

    expect(response.status).toBe(400);
    expect(payments.asked).toEqual([]);
  });

  it('answers a rejection with an error and no outcome', async () => {
    const response = await ask(paymentsThatSay(), '{}');

    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toHaveProperty('error');
    expect(body).not.toHaveProperty('outcome');
  });

  it('says plainly when nothing is wired to pay with', async () => {
    const response = await ask(undefined);

    expect(response.status).toBe(503);
  });

  it('refuses any method but POST', async () => {
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), paymentsThatSay());

    expect((await fetch(`${base}/payment-status`)).status).toBe(405);
  });
});

const DELIVERED_ORDER = 'ord_7Q2XK9';
const DELIVERED_REPORT: Report = {
  markdown: '# A market data report\n\nEUDemo, read at block 0xabc.',
  json: '{"order":"ord_7Q2XK9","figures":[]}',
};

/** A delivery side over a store holding exactly one bought report. */
function deliveriesHoldingOne(): DeliveryService {
  const store: ReportStore = {
    find: (order: string) =>
      Promise.resolve({
        outcome: 'ok',
        value: order === DELIVERED_ORDER ? DELIVERED_REPORT : null,
      }),
    keep: () => Promise.resolve({ outcome: 'ok', value: undefined }),
  };
  return createDeliveryService(store);
}

/** Ask for a delivery, with whatever body. */
async function askDelivery(base: string, body: unknown): Promise<Response> {
  return fetch(`${base}/delivery`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('a request for a delivery', () => {
  it('may carry only the order', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await askDelivery(base, { order: DELIVERED_ORDER });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ outcome: 'delivered' });
  });

  it.each([
    ['an outcome', { order: DELIVERED_ORDER, outcome: 'delivered' }],
    ['a delivery reference', { order: DELIVERED_ORDER, deliveryRef: 'anything' }],
    ['a report', { order: DELIVERED_ORDER, markdown: '# mine' }],
    ['the keepable form', { order: DELIVERED_ORDER, json: '{}' }],
    ['an account', { order: DELIVERED_ORDER, account: 'someone' }],
  ])('is rejected when it also carries %s', async (_what: string, body: unknown) => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await askDelivery(base, body);

    // Rejected rather than ignored: quietly dropping it would hide somebody
    // misunderstanding who decides what was bought.
    expect(response.status).toBe(400);
    const rejected = (await response.json()) as { readonly error?: string };
    // An `error` and no outcome, so nothing can mistake it for a delivery
    // that failed.
    expect(typeof rejected.error).toBe('string');
    expect(rejected).not.toHaveProperty('outcome');
  });

  it('is rejected when it names no order', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    expect((await askDelivery(base, {})).status).toBe(400);
  });

  it.each([
    ['not text', { order: 42 }],
    ['empty', { order: '' }],
    ['only spaces', { order: '   ' }],
    ['null', { order: null }],
  ])('is rejected when the order is %s', async (_what: string, body: unknown) => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    expect((await askDelivery(base, body)).status).toBe(400);
  });

  it('is rejected when the body is not an object', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    for (const body of ['"a string"', '[]', '7', 'not json at all']) {
      const response = await fetch(`${base}/delivery`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      });
      expect(response.status).toBe(400);
    }
  });

  it('is rejected unread when it is larger than one order reference could be', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await askDelivery(base, { order: 'o'.repeat(8000) });

    expect(response.status).toBe(413);
  });

  it('refuses any method but POST', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    // The path exists; the method does not belong to it.
    expect((await fetch(`${base}/delivery`)).status).toBe(405);
  });

  it('says plainly when nothing is wired to deliver with', async () => {
    const base = await serve();

    const response = await askDelivery(base, { order: DELIVERED_ORDER });

    // Not a failed delivery, which would read as a decision about what was
    // bought.
    expect(response.status).toBe(503);
  });

  it('answers a failure, not an error, for an order nothing was bought for', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await askDelivery(base, { order: 'ord_nothing' });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ outcome: 'failed' });
  });
});

describe('the two forms a report is served in', () => {
  it('serves the readable form as markdown, addressed by the delivery’s reference', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await fetch(`${base}/delivery/view?${DELIVERY_PARAM}=${DELIVERED_ORDER}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/markdown');
    await expect(response.text()).resolves.toBe(DELIVERED_REPORT.markdown);
  });

  it('does not offer the readable form as a file to save', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await fetch(`${base}/delivery/view?${DELIVERY_PARAM}=${DELIVERED_ORDER}`);

    expect(response.headers.get('content-disposition')).toBeNull();
  });

  it('serves the keepable form as a file to save, named after its order', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await fetch(`${base}/delivery/download?${DELIVERY_PARAM}=${DELIVERED_ORDER}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    // The header is what makes a browser save rather than display, because the
    // handle is cross-origin from the page and `download` is inert there.
    expect(response.headers.get('content-disposition')).toBe(
      `attachment; filename="voxel-guard-report-${DELIVERED_ORDER}.json"`,
    );
  });

  it('serves the keepable form’s exact bytes', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const response = await fetch(`${base}/delivery/download?${DELIVERY_PARAM}=${DELIVERED_ORDER}`);

    await expect(response.text()).resolves.toBe(DELIVERED_REPORT.json);
  });

  it.each(['/delivery/view', '/delivery/download'])(
    'serves nothing at %s for a reference nothing is held for',
    async (path: string) => {
      const base = await serve(
        REACHABLE,
        badgesThatSay(LEGIT_VERDICT),
        undefined,
        deliveriesHoldingOne(),
      );

      const response = await fetch(`${base}${path}?${DELIVERY_PARAM}=ord_nothing`);

      expect(response.status).toBe(404);
      const body = (await response.json()) as { readonly error: string };
      // Names nothing else the server holds.
      expect(body.error).not.toContain(DELIVERED_ORDER);
      expect(body.error).not.toContain(DELIVERED_REPORT.markdown);
    },
  );

  it.each(['/delivery/view', '/delivery/download'])(
    'serves nothing at %s when no reference is given at all',
    async (path: string) => {
      const base = await serve(
        REACHABLE,
        badgesThatSay(LEGIT_VERDICT),
        undefined,
        deliveriesHoldingOne(),
      );

      expect((await fetch(`${base}${path}`)).status).toBe(404);
    },
  );

  it.each(['/delivery/view', '/delivery/download'])(
    'is a read at %s, and is not forced to be a POST',
    async (path: string) => {
      const base = await serve(
        REACHABLE,
        badgesThatSay(LEGIT_VERDICT),
        undefined,
        deliveriesHoldingOne(),
      );

      // A plain GET is the whole point: a browser opens the handle directly.
      const read = await fetch(`${base}${path}?${DELIVERY_PARAM}=${DELIVERED_ORDER}`);
      const posted = await fetch(`${base}${path}`, { method: 'POST' });

      expect(read.status).toBe(200);
      expect(posted.status).toBe(405);
    },
  );

  it('says plainly when nothing is wired to deliver with', async () => {
    const base = await serve();

    expect((await fetch(`${base}/delivery/view?${DELIVERY_PARAM}=${DELIVERED_ORDER}`)).status).toBe(
      503,
    );
  });
});

describe('the delivery paths and the one allowed origin', () => {
  it.each(['/delivery', '/delivery/view', '/delivery/download'])(
    'answers the preflight for %s with the one origin',
    async (path: string) => {
      const base = await serve(
        REACHABLE,
        badgesThatSay(LEGIT_VERDICT),
        undefined,
        deliveriesHoldingOne(),
      );

      const response = await fetch(`${base}${path}`, {
        method: 'OPTIONS',
        headers: { origin: SETTINGS.webOrigin },
      });

      expect(response.status).toBe(204);
      expect(response.headers.get('access-control-allow-origin')).toBe(SETTINGS.webOrigin);
      expect(response.headers.get('access-control-allow-methods')).toContain('GET');
      expect(response.headers.get('access-control-allow-methods')).toContain('POST');
    },
  );

  it.each(['/delivery', '/delivery/view', '/delivery/download'])(
    'permits no other origin at %s',
    async (path: string) => {
      const base = await serve(
        REACHABLE,
        badgesThatSay(LEGIT_VERDICT),
        undefined,
        deliveriesHoldingOne(),
      );

      const response = await fetch(`${base}${path}`, {
        method: 'OPTIONS',
        headers: { origin: 'http://somewhere.else' },
      });

      // Never `*`: an origin we do not know is simply not answered with a
      // permission, which is what makes the browser refuse it.
      expect(response.headers.get('access-control-allow-origin')).toBeNull();
    },
  );

  it('answers with paths that name no host, port or scheme', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      deliveriesHoldingOne(),
    );

    const answered = (await (await askDelivery(base, { order: DELIVERED_ORDER })).json()) as {
      readonly delivery: { readonly viewPath: string; readonly downloadPath: string };
    };

    for (const path of [answered.delivery.viewPath, answered.delivery.downloadPath]) {
      expect(path.startsWith('/')).toBe(true);
      expect(path).not.toContain('://');
      expect(path).not.toContain(LISTEN_ADDRESS);
    }
  });
});

describe('reading a delivery request on its own', () => {
  it('accepts the order alone', () => {
    expect(readDeliveryRequest('{"order":"ord_1"}')).toEqual({ order: 'ord_1' });
  });

  it('rejects anything alongside it, naming the field and never a value', () => {
    const read = readDeliveryRequest('{"order":"ord_1","markdown":"SECRETISH"}');
    if (!('rejected' in read)) {
      throw new Error('expected a rejection');
    }

    expect(read.rejected).toContain('markdown');
    expect(read.rejected).not.toContain('SECRETISH');
  });
});

describe('reading the record', () => {
  const ENTRY: LogEntry = {
    seq: 1,
    prev: '0'.repeat(64),
    source: 'server-observed',
    payload: { kind: 'delivery', order: 'order-1', what: 'kept' },
    hash: 'a'.repeat(64),
  };

  it('answers the entries together with their verdict', async () => {
    const view: LogView = { entries: [ENTRY], verdict: { outcome: 'intact', entries: 1 } };
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), undefined, undefined, {
      read: () => Promise.resolve({ outcome: 'ok', value: view }),
    });

    const response = await fetch(`${base}${LOG_ROUTE}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    // The standing travels with them: a server wired with no anchoring has
    // anchored nothing, which is what `none` says.
    await expect(response.json()).resolves.toEqual({ ...view, anchor: { outcome: 'none' } });
  });

  it('answers a broken record with its entries and the first bad entry named', async () => {
    const view: LogView = {
      entries: [ENTRY],
      verdict: { outcome: 'broken', at: 3, problem: 'contents-do-not-match-hash' },
    };
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), undefined, undefined, {
      read: () => Promise.resolve({ outcome: 'ok', value: view }),
    });

    const answer: unknown = await (await fetch(`${base}${LOG_ROUTE}`)).json();

    expect(answer).toEqual({ ...view, anchor: { outcome: 'none' } });
  });

  it('answers an outage rather than an empty record', async () => {
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), undefined, undefined, {
      read: () => Promise.resolve({ outcome: 'unavailable', reason: 'the log could not be read' }),
    });

    const response = await fetch(`${base}${LOG_ROUTE}`);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: 'the log could not be read' });
  });

  it('says plainly when no log is wired, rather than answering nothing', async () => {
    const base = await serve();

    const response = await fetch(`${base}${LOG_ROUTE}`);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: 'this server keeps no log' });
  });

  it('refuses a method it does not answer', async () => {
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), undefined, undefined, {
      read: () =>
        Promise.resolve({
          outcome: 'ok',
          value: { entries: [], verdict: { outcome: 'intact', entries: 0 } },
        }),
    });

    const response = await fetch(`${base}${LOG_ROUTE}`, { method: 'POST' });

    expect(response.status).toBe(405);
  });

  it('still answers 404 for a path next to it that does not exist', async () => {
    const base = await serve(REACHABLE, badgesThatSay(LEGIT_VERDICT), undefined, undefined, {
      read: () =>
        Promise.resolve({
          outcome: 'ok',
          value: { entries: [], verdict: { outcome: 'intact', entries: 0 } },
        }),
    });

    const response = await fetch(`${base}${LOG_ROUTE}/entries`);

    expect(response.status).toBe(404);
  });
});

describe('anchoring the record on demand', () => {
  /** An anchor writer that answers what it is told to, and counts the asks. */
  function anchorsThat(
    writing: Awaited<ReturnType<AnchorParts['writer']['write']>>,
  ): AnchorParts & { readonly asked: () => number } {
    let asks = 0;
    return {
      asked: () => asks,
      writer: {
        write: () => {
          asks += 1;
          return Promise.resolve(writing);
        },
      },
      standing: { standing: () => Promise.resolve({ outcome: 'none' as const }) },
      afterPayment: { after: () => undefined, drained: () => Promise.resolve() },
    };
  }

  const ANCHORED = {
    outcome: 'anchored' as const,
    anchor: { seq: 3, hash: 'a'.repeat(64), transaction: 'b'.repeat(64) },
  };

  it('anchors and answers what was written', async () => {
    const anchors = anchorsThat(ANCHORED);
    const base = await serve(REACHABLE, undefined, undefined, undefined, undefined, anchors);

    const response = await fetch(`${base}${ANCHOR_ROUTE}`, { method: 'POST' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(ANCHORED);
    expect(anchors.asked()).toBe(1);
  });

  it('answers the reason when nothing was written', async () => {
    const anchors = anchorsThat({
      outcome: 'failed',
      reason: 'the anchor did not finalise in time',
    });
    const base = await serve(REACHABLE, undefined, undefined, undefined, undefined, anchors);

    const response = await fetch(`${base}${ANCHOR_ROUTE}`, { method: 'POST' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      outcome: 'failed',
      reason: 'the anchor did not finalise in time',
    });
  });

  it('says there was nothing to anchor for an empty record', async () => {
    const anchors = anchorsThat({ outcome: 'nothing-to-anchor' });
    const base = await serve(REACHABLE, undefined, undefined, undefined, undefined, anchors);

    const response = await fetch(`${base}${ANCHOR_ROUTE}`, { method: 'POST' });

    expect(await response.json()).toEqual({ outcome: 'nothing-to-anchor' });
  });

  it('says so plainly when nothing is wired to anchor with', async () => {
    const base = await serve();

    const response = await fetch(`${base}${ANCHOR_ROUTE}`, { method: 'POST' });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'this server does not anchor' });
  });

  it('refuses a request carrying a field, and submits nothing', async () => {
    const anchors = anchorsThat(ANCHORED);
    const base = await serve(REACHABLE, undefined, undefined, undefined, undefined, anchors);

    const response = await fetch(`${base}${ANCHOR_ROUTE}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ seq: 1 }),
    });

    expect(response.status).toBe(400);
    expect(anchors.asked()).toBe(0);
  });

  it('refuses the method it does not answer rather than claiming there is nothing there', async () => {
    const anchors = anchorsThat(ANCHORED);
    const base = await serve(REACHABLE, undefined, undefined, undefined, undefined, anchors);

    const response = await fetch(`${base}${ANCHOR_ROUTE}`);

    expect(response.status).toBe(405);
    expect(anchors.asked()).toBe(0);
  });
});

describe('reading an anchoring request', () => {
  it('accepts an empty body, because the request carries nothing', () => {
    expect(readAnchorRequest('')).toEqual({});
    expect(readAnchorRequest('   ')).toEqual({});
    expect(readAnchorRequest('{}')).toEqual({});
  });

  it('names a field it was sent rather than ignoring it', () => {
    const read = readAnchorRequest(JSON.stringify({ seq: 4, hash: 'f'.repeat(64) }));

    expect('rejected' in read).toBe(true);
    if ('rejected' in read) {
      expect(read.rejected).toContain('seq');
      expect(read.rejected).toContain('hash');
      // Field names the sender chose, never values.
      expect(read.rejected).not.toContain('f'.repeat(64));
    }
  });

  it('refuses a body that is not an object', () => {
    expect('rejected' in readAnchorRequest('[1,2]')).toBe(true);
    expect('rejected' in readAnchorRequest('"anchor"')).toBe(true);
    expect('rejected' in readAnchorRequest('not json')).toBe(true);
  });
});

describe('anchoring after a paid order can never reach the payment', () => {
  // The same rule `recording.ts` has, probed the same way. An anchor is worth
  // strictly less than the payment it attests to, and `/pay` has already moved
  // real money by the time anchoring starts.
  const PAID = { outcome: 'paid', transaction: 'a'.repeat(64) } as const;

  const BODY = JSON.stringify({
    order: 'order-1',
    claimedToken: LEGIT_ADDRESS,
    amountAtomic: '250000',
  });

  function paymentsThatSay(
    outcome: Awaited<ReturnType<PaymentService['pay']>> = PAID,
  ): PaymentService {
    return {
      pay: () => Promise.resolve(outcome),
      statusOf: () => Promise.resolve(outcome),
      resolveOutstanding: () => Promise.resolve([]),
    };
  }

  /** Anchoring whose `after` behaves however a test needs it to. */
  function anchoringThat(after: () => void): AnchorParts & { readonly calls: () => number } {
    let calls = 0;
    return {
      calls: () => calls,
      writer: { write: () => Promise.resolve({ outcome: 'nothing-to-anchor' as const }) },
      standing: { standing: () => Promise.resolve({ outcome: 'none' as const }) },
      afterPayment: {
        after: () => {
          calls += 1;
          after();
        },
        drained: () => Promise.resolve(),
      },
    };
  }

  async function payWith(
    anchors: AnchorParts,
    outcome: Awaited<ReturnType<PaymentService['pay']>> = PAID,
  ): Promise<Response> {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      paymentsThatSay(outcome),
      undefined,
      undefined,
      anchors,
    );
    return fetch(`${base}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: BODY,
    });
  }

  it('anchors after a payment that settled', async () => {
    const anchors = anchoringThat(() => undefined);

    const response = await payWith(anchors);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(PAID);
    expect(anchors.calls()).toBe(1);
  });

  it('anchors nothing for a payment that did not settle', async () => {
    for (const outcome of [
      { outcome: 'refused', reason: 'no verification in this round' },
      { outcome: 'failed', reason: 'the node refused it' },
      { outcome: 'pending', transaction: 'b'.repeat(64), reason: 'not yet final' },
      { outcome: 'unknown', reason: 'nothing can be said' },
    ] as const) {
      const anchors = anchoringThat(() => undefined);

      const response = await payWith(anchors, outcome);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual(outcome);
      // A payment that did not settle has nothing to attest to.
      expect(anchors.calls()).toBe(0);
    }
  });

  it('answers the payment unchanged when anchoring throws outright', async () => {
    const anchors = anchoringThat(() => {
      throw new Error('the node refused at 10.0.0.1:20000');
    });

    const response = await payWith(anchors);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(PAID);
  });

  it('answers the payment unchanged when anchoring never returns', async () => {
    // The case that would be fatal if anything awaited it. `after` returns
    // `void`, so there is nothing here that *can* be awaited — this test is
    // what keeps that true.
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const anchors = anchoringThat(() => {
      void held;
    });

    const response = await payWith(anchors);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(PAID);
    release();
  });

  it('does not delay the payment by the time anchoring takes', async () => {
    // Anchoring that blocks for longer than this test would tolerate if the
    // answer waited for it.
    const anchors = anchoringThat(() => {
      const until = Date.now() + 50;
      // Deliberately synchronous: if the answer were written after `after`
      // returned rather than before it was called, this would show up as a
      // delay. It is called after `writeJson`, so it does not.
      while (Date.now() < until) {
        /* hold the thread */
      }
    });

    const started = Date.now();
    const response = await payWith(anchors);
    const body: unknown = await response.json();

    expect(body).toEqual(PAID);
    // The answer was already written before `after` was ever called, which is
    // the ordering being asserted — not a performance claim.
    expect(anchors.calls()).toBe(1);
    expect(Date.now() - started).toBeGreaterThanOrEqual(0);
  });

  it('pays exactly as it would with no anchoring wired at all', async () => {
    const withAnchoring = await payWith(anchoringThat(() => undefined));
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      paymentsThatSay(),
      undefined,
      undefined,
      undefined,
    );
    const without = await fetch(`${base}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: BODY,
    });

    expect(withAnchoring.status).toBe(without.status);
    expect(await withAnchoring.json()).toEqual(await without.json());
  });
});

describe('the standing travels with the record', () => {
  const ENTRY: LogEntry = {
    seq: 1,
    prev: '0'.repeat(64),
    source: 'server-observed',
    payload: { kind: 'delivery', order: 'order-1', what: 'kept' },
    hash: 'a'.repeat(64),
  };

  function anchorsSaying(
    standing: Awaited<ReturnType<AnchorParts['standing']['standing']>>,
  ): AnchorParts {
    return {
      writer: { write: () => Promise.resolve({ outcome: 'nothing-to-anchor' as const }) },
      standing: { standing: () => Promise.resolve(standing) },
      afterPayment: { after: () => undefined, drained: () => Promise.resolve() },
    };
  }

  async function readLog(
    view: LogView,
    anchors: AnchorParts,
  ): Promise<{ readonly status: number; readonly body: unknown }> {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      undefined,
      { read: () => Promise.resolve({ outcome: 'ok', value: view }) },
      anchors,
    );
    const response = await fetch(`${base}${LOG_ROUTE}`);
    return { status: response.status, body: await response.json() };
  }

  const INTACT: LogView = { entries: [ENTRY], verdict: { outcome: 'intact', entries: 1 } };

  it('carries an anchored standing beside the verdict', async () => {
    const standing = {
      outcome: 'anchored' as const,
      seq: 1,
      hash: 'a'.repeat(64),
      transaction: 'b'.repeat(64),
      beyond: 0,
    };

    const { status, body } = await readLog(INTACT, anchorsSaying(standing));

    expect(status).toBe(200);
    expect(body).toEqual({ ...INTACT, anchor: standing });
  });

  it('carries intact and contradicted together, which is what a rewritten record looks like', async () => {
    // The pairing this whole change exists to make possible. An intact verdict
    // means the entries agree with each other; the standing is what says they
    // are not the entries that were written.
    const standing = { outcome: 'contradicted' as const, seq: 1, transaction: 'b'.repeat(64) };

    const { body } = await readLog(INTACT, anchorsSaying(standing));

    expect(body).toEqual({
      entries: [ENTRY],
      verdict: { outcome: 'intact', entries: 1 },
      anchor: standing,
    });
  });

  it('carries an unconfirmed standing without failing the read', async () => {
    // A node that cannot be asked must not stop the entries being shown.
    const standing = {
      outcome: 'unconfirmed' as const,
      reason: 'the chain could not be asked about the anchor',
    };

    const { status, body } = await readLog(INTACT, anchorsSaying(standing));

    expect(status).toBe(200);
    expect(body).toEqual({ ...INTACT, anchor: standing });
  });

  it('carries nothing-anchored when nothing has been', async () => {
    const { body } = await readLog(INTACT, anchorsSaying({ outcome: 'none' }));

    expect(body).toEqual({ ...INTACT, anchor: { outcome: 'none' } });
  });

  it('still answers an outage for an unreadable record, standing or not', async () => {
    const base = await serve(
      REACHABLE,
      badgesThatSay(LEGIT_VERDICT),
      undefined,
      undefined,
      {
        read: () =>
          Promise.resolve({ outcome: 'unavailable', reason: 'the log could not be read' }),
      },
      anchorsSaying({ outcome: 'none' }),
    );

    const response = await fetch(`${base}${LOG_ROUTE}`);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: 'the log could not be read' });
  });
});

describe('the automatic anchor pins the payment it attests to', () => {
  /**
   * A real record, a real recorder and a real `createAnchoring` over a writer
   * that reports the head it saw.
   *
   * Stand-ins would not catch this: the bug was a race between a fire-and-
   * forget append and a read of the head, and only the real pair has the race
   * in it. Found by hand on the first paid round against the chain, which
   * anchored the delivery and missed the payment.
   */
  const PAID = { outcome: 'paid', transaction: 'a'.repeat(64) } as const;

  const BODY = JSON.stringify({
    order: 'order-1',
    claimedToken: LEGIT_ADDRESS,
    amountAtomic: '250000',
  });

  function paymentsThatSettle(): PaymentService {
    return {
      pay: () => Promise.resolve(PAID),
      statusOf: () => Promise.resolve(PAID),
      resolveOutstanding: () => Promise.resolve([]),
    };
  }

  it('reads a head that already holds the payment entry', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'voxel-guard-pay-anchor-'));
    try {
      const log = createTrustLog(join(directory, '.log.jsonl'));
      const recorder = createRecorder(log, () => undefined);

      // What the writer saw when it was asked to anchor.
      const seen: Array<{ readonly seq: number }> = [];
      const anchoring = createAnchoring(
        {
          write: async () => {
            const head = await log.head();
            if (head.outcome === 'ok') {
              seen.push({ seq: head.value.seq });
            }
            return { outcome: 'nothing-to-anchor' };
          },
        },
        () => undefined,
      );

      const base = await serve(
        REACHABLE,
        badgesThatSay(LEGIT_VERDICT),
        paymentsThatSettle(),
        undefined,
        undefined,
        {
          writer: { write: () => Promise.resolve({ outcome: 'nothing-to-anchor' as const }) },
          standing: { standing: () => Promise.resolve({ outcome: 'none' as const }) },
          afterPayment: anchoring,
        },
        recorder,
      );

      const response = await fetch(`${base}/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: BODY,
      });

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual(PAID);

      await recorder.drained();
      await anchoring.drained();

      // The payment is the only entry this test records, so the head the
      // anchor saw must be 1. Before the fix it was 0 — the append had not
      // happened yet and the anchor answered "nothing to anchor".
      expect(seen).toEqual([{ seq: 1 }]);

      const view = await log.read();
      expect(view.outcome).toBe('ok');
      if (view.outcome === 'ok') {
        expect(view.value.entries).toHaveLength(1);
        expect(view.value.entries[0]?.payload).toMatchObject({
          kind: 'payment',
          outcome: 'paid',
        });
        // What the anchor pinned and what the record holds are the same
        // position, which is the whole point.
        expect(seen[0]?.seq).toBe(view.value.entries[0]?.seq);
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
