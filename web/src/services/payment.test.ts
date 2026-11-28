/**
 * The browser's payment port, and the one thing it must never say.
 *
 * A pending payment may have moved real money. The game core's result type has
 * only paid and failed, so a pending payment has to be surfaced as a failure —
 * but it must never be surfaced as money that *did not move*. The mapping group
 * at the bottom is where that is held.
 *
 * `fetch` is replaced rather than a server started: these are about what the
 * port does with an answer, and the real socket work is the server's
 * round-trip check.
 */

import type { PaymentOutcome } from '@voxel-guard/shared-types';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { toAgentTokenId, toAmount, toOrderRef, type LegitAgent } from '../game/index';

import { asPaymentOutcome, asPaymentResult, createPaymentPort } from './payment';

const SETTINGS = { serverUrl: 'http://127.0.0.1:8787', timeoutMs: 5000 };
const TRANSACTION = 'a'.repeat(64);

const AGENT = {
  id: 'agent-1',
  name: 'Legit',
  role: 'legit',
  claimedTokenId: toAgentTokenId('JyP9USAPxy4jtXQMrtKT9'),
} as unknown as LegitAgent;

const ORDER = toOrderRef('order-1');
const AMOUNT = toAmount('250000');

function answering(body: unknown, status = 200): typeof fetch {
  return vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

/** The body of the one request that was made, as the object that was sent. */
function sentBody(fetcher: typeof fetch): Record<string, unknown> {
  const init = vi.mocked(fetcher).mock.calls[0]?.[1];
  const body = init?.body;
  return JSON.parse(typeof body === 'string' ? body : '{}') as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function portWith(fetcher: typeof fetch) {
  vi.stubGlobal('fetch', fetcher);
  return createPaymentPort(SETTINGS);
}

describe('a payment that goes through', () => {
  it('is paid, carrying the transaction as an opaque reference', async () => {
    const port = portWith(answering({ outcome: 'paid', transaction: TRANSACTION }));

    await expect(port.pay(ORDER, AGENT, AMOUNT)).resolves.toEqual({
      outcome: 'paid',
      transactionRef: TRANSACTION,
    });
  });

  it('sends only the order, the claimed token and the amount', async () => {
    const fetcher = answering({ outcome: 'paid', transaction: TRANSACTION });
    const port = portWith(fetcher);

    await port.pay(ORDER, AGENT, AMOUNT);

    const body = sentBody(fetcher);

    // No payee, no account, no key, no verdict: the server decides all of
    // those, and the endpoint rejects a request that tries to.
    expect(Object.keys(body).sort()).toEqual(['amountAtomic', 'claimedToken', 'order']);
  });
});

describe('a payment that does not go through', () => {
  it.each([
    ['refused', { outcome: 'refused', reason: 'the agent did not verify' }],
    ['failed', { outcome: 'failed', reason: 'the chain rejected the transaction' }],
  ])('reports a %s payment as failed, in the server’s words', async (_label, body) => {
    const port = portWith(answering(body));

    const result = await port.pay(ORDER, AGENT, AMOUNT);

    expect(result).toEqual({ outcome: 'failed', reason: body.reason });
  });

  it.each([
    ['nothing listening', new TypeError('fetch failed')],
    ['a timeout', Object.assign(new Error('timed out'), { name: 'TimeoutError' })],
  ])('reports %s as a failure, never as a throw', async (_label, error: Error) => {
    const port = portWith(vi.fn(() => Promise.reject(error)));

    const result = await port.pay(ORDER, AGENT, AMOUNT);

    expect(result.outcome).toBe('failed');
  });

  it('tells the difference between a timeout and an unreachable server', async () => {
    const rejecting = (error: Error): typeof fetch => vi.fn(() => Promise.reject(error));

    const timedOut = await portWith(
      rejecting(Object.assign(new Error('x'), { name: 'TimeoutError' })),
    ).pay(ORDER, AGENT, AMOUNT);
    const unreachable = await portWith(rejecting(new TypeError('fetch failed'))).pay(
      ORDER,
      AGENT,
      AMOUNT,
    );

    expect(timedOut).not.toEqual(unreachable);
  });

  it('reports a rejected request as a failure, and says so on the console', async () => {
    const complained = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const port = portWith(answering({ error: 'the request may contain only order, …' }, 400));

    const result = await port.pay(ORDER, AGENT, AMOUNT);

    expect(result.outcome).toBe('failed');
    // A silent 400 would look like flaky payment forever.
    expect(complained).toHaveBeenCalled();
    complained.mockRestore();
  });

  it('reports a server problem as a failure', async () => {
    const port = portWith(answering({ error: 'this server cannot pay' }, 503));

    expect((await port.pay(ORDER, AGENT, AMOUNT)).outcome).toBe('failed');
  });
});

describe('an answer that is not an outcome', () => {
  it.each([
    ['nothing', null],
    ['prose', 'paid'],
    ['an empty object', {}],
    ['an unknown outcome', { outcome: 'maybe' }],
    ['paid with no transaction', { outcome: 'paid' }],
    ['paid with an empty transaction', { outcome: 'paid', transaction: '' }],
    ['pending with no transaction', { outcome: 'pending', reason: 'not confirmed' }],
    ['failed with no reason', { outcome: 'failed' }],
    ['an array', []],
  ])('refuses %s rather than repairing it', (_label, body) => {
    expect(asPaymentOutcome(body)).toBeNull();
  });

  it('reports an unreadable answer as a failure, never as paid', async () => {
    const port = portWith(answering({ outcome: 'paid' }));

    const result = await port.pay(ORDER, AGENT, AMOUNT);

    // A paid with no transaction cannot be confirmed later, so it is not paid.
    expect(result.outcome).toBe('failed');
  });

  it('ignores extra fields a newer server might add', () => {
    expect(
      asPaymentOutcome({ outcome: 'paid', transaction: TRANSACTION, somethingNew: true }),
    ).toEqual({ outcome: 'paid', transaction: TRANSACTION });
  });
});

describe('a pending payment is never reported as money that did not move', () => {
  const PENDING: PaymentOutcome = {
    outcome: 'pending',
    transaction: TRANSACTION,
    reason: 'the payment was submitted but not confirmed in time',
  };

  it('is a failure of confirmation, and says so', async () => {
    const port = portWith(answering(PENDING));

    const result = await port.pay(ORDER, AGENT, AMOUNT);

    expect(result.outcome).toBe('failed');
    expect(result.outcome === 'failed' && result.reason).toContain('may still have gone through');
  });

  it('carries the transaction, so a person can look it up', () => {
    const result = asPaymentResult(PENDING);

    expect(result.outcome === 'failed' && result.reason).toContain(TRANSACTION);
  });

  it('does not read like a refusal or a rejection', () => {
    const pending = asPaymentResult(PENDING);
    const refused = asPaymentResult({ outcome: 'refused', reason: 'the cap was exceeded' });
    const rejected = asPaymentResult({ outcome: 'failed', reason: 'the chain rejected it' });

    expect(pending).not.toEqual(refused);
    expect(pending).not.toEqual(rejected);
    // Neither of those carries a transaction, because neither moved money.
    expect(refused.outcome === 'failed' && refused.reason).not.toContain(TRANSACTION);
    expect(rejected.outcome === 'failed' && rejected.reason).not.toContain(TRANSACTION);
  });

  it('is kept distinct through the whole mapping', () => {
    const outcomes: readonly PaymentOutcome[] = [
      { outcome: 'paid', transaction: TRANSACTION },
      PENDING,
      { outcome: 'failed', reason: 'the chain rejected the transaction' },
      { outcome: 'refused', reason: 'the cap was exceeded' },
    ];

    const mapped = outcomes.map((outcome) => JSON.stringify(asPaymentResult(outcome)));

    expect(new Set(mapped).size).toBe(4);
  });
});
