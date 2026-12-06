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

describe('a pending payment is carried through, never flattened', () => {
  const PENDING: PaymentOutcome = {
    outcome: 'pending',
    transaction: TRANSACTION,
    reason: 'the payment was submitted but not confirmed in time',
  };

  it('reaches the game as pending, with its reference', async () => {
    const port = portWith(answering(PENDING));

    const result = await port.pay(ORDER, AGENT, AMOUNT);

    // This is the change. It used to be a failure, which lost the order along
    // with it, and a player could pay and get nothing.
    expect(result.outcome).toBe('pending');
    expect(result.outcome === 'pending' && result.transactionRef).toBe(TRANSACTION);
  });

  it('is not a failure', async () => {
    const port = portWith(answering(PENDING));

    expect((await port.pay(ORDER, AGENT, AMOUNT)).outcome).not.toBe('failed');
  });

  it('keeps the server’s reason, so a person can see why', () => {
    const result = asPaymentResult(PENDING);

    expect(result.outcome === 'pending' && result.reason).toContain('not confirmed');
  });

  it('is distinct from every other outcome through the whole mapping', () => {
    const outcomes: readonly PaymentOutcome[] = [
      { outcome: 'paid', transaction: TRANSACTION },
      PENDING,
      { outcome: 'failed', reason: 'the chain rejected the transaction' },
      { outcome: 'refused', reason: 'the cap was exceeded' },
      { outcome: 'unknown', reason: 'no payment has been made for this order' },
    ];

    const mapped = outcomes.map((outcome) => JSON.stringify(asPaymentResult(outcome)));

    expect(new Set(mapped).size).toBe(5);
  });

  it('never gives a refusal or a rejection a reference', () => {
    const refused = asPaymentResult({ outcome: 'refused', reason: 'the cap was exceeded' });
    const rejected = asPaymentResult({ outcome: 'failed', reason: 'the chain rejected it' });

    // Neither moved money, so neither has anything to look up.
    expect(refused).not.toHaveProperty('transactionRef');
    expect(rejected).not.toHaveProperty('transactionRef');
  });

  it('is unsure, not failed, when nothing is known', () => {
    // `unknown` has no reference, so the core cannot hold it as pending — and
    // it must not read as money that stayed put either, because a failure
    // asserts exactly that. So it is its own outcome.
    const result = asPaymentResult({
      outcome: 'unknown',
      reason: 'the payment was recorded but never confirmed submitted',
    });

    expect(result.outcome).toBe('unsure');
  });

  it('appends nothing to an unsure reason, so no rule rests on a substring', () => {
    // This used to be a `failed` carrying "; it may still have moved value",
    // which made "may we offer Retry?" a question about a sentence. The card
    // says what unsure means, in its own words, from its own module.
    const reason = 'the payment was recorded but never confirmed submitted';
    const result = asPaymentResult({ outcome: 'unknown', reason });

    expect(result.outcome === 'unsure' && result.reason).toBe(reason);
    expect(JSON.stringify(result)).not.toContain('may still have moved value');
  });

  it('survives the log’s round trip, like every other outcome', () => {
    // `PaymentResultIsRecordable` proves this at compile time; this proves the
    // proof is about the right thing, by actually doing the round trip.
    const result = asPaymentResult({ outcome: 'unknown', reason: 'nothing is known' });

    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('gives an unsure outcome no reference, because it carries none', () => {
    const result = asPaymentResult({ outcome: 'unknown', reason: 'nothing is known' });

    expect(result).not.toHaveProperty('transactionRef');
  });

  it('is the only outcome that neither confirms nor denies that value moved', () => {
    // The four, read as the one question a player cares about. Exactly one
    // outcome answers "I cannot tell you", and exactly one asserts "it stayed".
    const assertsNothingMoved = (outcome: PaymentOutcome): boolean =>
      asPaymentResult(outcome).outcome === 'failed';
    const cannotTell = (outcome: PaymentOutcome): boolean =>
      asPaymentResult(outcome).outcome === 'unsure';

    expect(assertsNothingMoved({ outcome: 'refused', reason: 'the cap was exceeded' })).toBe(true);
    expect(assertsNothingMoved({ outcome: 'failed', reason: 'the chain rejected it' })).toBe(true);
    expect(assertsNothingMoved({ outcome: 'unknown', reason: 'nothing is known' })).toBe(false);
    expect(cannotTell({ outcome: 'unknown', reason: 'nothing is known' })).toBe(true);
    expect(cannotTell(PENDING)).toBe(false);
  });
});

describe('asking again about a payment', () => {
  it('sends only the order', async () => {
    const fetcher = answering({ outcome: 'paid', transaction: TRANSACTION });
    const port = portWith(fetcher);

    await port.status(ORDER);

    expect(Object.keys(sentBody(fetcher))).toEqual(['order']);
  });

  it('reports a settled payment as paid', async () => {
    const port = portWith(answering({ outcome: 'paid', transaction: TRANSACTION }));

    await expect(port.status(ORDER)).resolves.toEqual({
      outcome: 'paid',
      transactionRef: TRANSACTION,
    });
  });

  it('reports a still-pending payment as pending', async () => {
    const port = portWith(
      answering({ outcome: 'pending', transaction: TRANSACTION, reason: 'not final' }),
    );

    expect((await port.status(ORDER)).outcome).toBe('pending');
  });

  it('reports a rejected payment as failed', async () => {
    const port = portWith(answering({ outcome: 'failed', reason: 'the chain rejected it' }));

    expect((await port.status(ORDER)).outcome).toBe('failed');
  });

  it.each([
    ['nothing listening', new TypeError('fetch failed')],
    ['a timeout', Object.assign(new Error('x'), { name: 'TimeoutError' })],
  ])('reports %s as a failure, never as a throw', async (_label, error: Error) => {
    const port = portWith(vi.fn(() => Promise.reject(error)));

    expect((await port.status(ORDER)).outcome).toBe('failed');
  });

  it('reports a rejected request as a failure, and says so on the console', async () => {
    const complained = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const port = portWith(answering({ error: 'the request may contain only order' }, 400));

    expect((await port.status(ORDER)).outcome).toBe('failed');
    expect(complained).toHaveBeenCalled();
    complained.mockRestore();
  });

  it('never reports an unreadable answer as paid', async () => {
    for (const body of [{ outcome: 'paid' }, { outcome: 'pending', reason: 'no reference' }, {}]) {
      const port = portWith(answering(body));

      expect((await port.status(ORDER)).outcome).toBe('failed');
    }
  });
});
