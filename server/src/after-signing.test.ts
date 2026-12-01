/**
 * Once the signature is out, every answer is pending — never refused.
 *
 * **Why this needs its own file, and why it is about money rather than types.**
 * `refused` means "never submitted at all" to the ledger, and `refused` is the
 * one stage `blocksAnotherAttempt` leaves out — so it is the one stage an order
 * may be paid for a second time from. The payer used to map *every* non-200 to
 * a refusal, including answers that arrived after the signature had been sent.
 *
 * That is not a bookkeeping error. The agent settles the payment **before** it
 * decides whether to hand the report over (`agent/src/merchant.ts`), and it
 * attaches the settlement headers to its own refusal. So an agent that takes
 * the money and then cannot deliver was recorded here as never having been
 * paid — and the next attempt would pay again. The one thing the ledger exists
 * to prevent.
 *
 * So the dividing line under test is not a status code, it is the signature
 * leaving. Every case below is the failing direction of that line.
 *
 * `fetch` is injected rather than served over a socket: what is being probed
 * is the mapping from an answer to an outcome, and a stub can produce answers
 * — no transaction, an undecodable header, no answer at all — that a real
 * agent has no way to be talked into giving. The socket is covered by the
 * agent's own round trip, and by the by-hand round in section 6.
 */

import { encodePaymentRequiredHeader, encodePaymentResponseHeader } from '@x402/core/http';
import type { x402Client } from '@x402/core/client';
import type { PaymentPayload, PaymentRequired, SettleResponse } from '@x402/core/types';

import { describe, expect, it } from 'vitest';

import {
  buy,
  PAYMENT_REQUIRED_HEADER,
  PAYMENT_RESPONSE_HEADER,
  type PaidResponse,
} from './payer.js';

const RESOURCE = 'http://127.0.0.1:8788/report?order=order-1';
const TRANSACTION = 'c'.repeat(64);
const NETWORK = 'concordium:testnet';

/** A demand the payer can get as far as signing against. */
function demandHeader(): string {
  const required: PaymentRequired = {
    x402Version: 1,
    resource: { url: RESOURCE, method: 'GET' },
    accepts: [],
  } as unknown as PaymentRequired;
  return encodePaymentRequiredHeader(required);
}

/** A settlement header, as the agent attaches to both its 200 and its refusal. */
function settlementHeader(transaction: string = TRANSACTION): string {
  const settled: SettleResponse = {
    success: true,
    transaction,
    network: NETWORK,
  } as unknown as SettleResponse;
  return encodePaymentResponseHeader(settled);
}

/** The `402` that starts every purchase below. */
function demanded(): Response {
  return new Response(JSON.stringify({ error: 'payment required' }), {
    status: 402,
    headers: { [PAYMENT_REQUIRED_HEADER]: demandHeader() },
  });
}

/**
 * A client that signs.
 *
 * The payload's contents do not matter — it is handed straight to the
 * library's encoder and the stub merchant never reads it. What matters is that
 * building it *succeeds*, because that is what puts the signature on the wire
 * and moves every later answer across the dividing line.
 */
function clientThatSigns(): x402Client {
  return {
    createPaymentPayload: (): Promise<PaymentPayload> =>
      Promise.resolve({
        x402Version: 1,
        accepted: {},
        payload: {},
      } as unknown as PaymentPayload),
  } as unknown as x402Client;
}

/** Buy, answering the unpaid request with a demand and the paid one with `answer`. */
async function buyAnswering(answer: Response | (() => never)): Promise<PaidResponse> {
  let asked = 0;
  const fetcher = ((): Promise<Response> => {
    asked += 1;
    if (asked === 1) {
      return Promise.resolve(demanded());
    }
    if (typeof answer === 'function') {
      return answer();
    }
    return Promise.resolve(answer);
  }) as unknown as typeof fetch;

  return buy(clientThatSigns(), RESOURCE, fetcher);
}

describe('the merchant settles the payment and then declines to deliver', () => {
  it('is pending, not refused — the money may have moved', async () => {
    const bought = await buyAnswering(
      new Response(JSON.stringify({ error: 'could not check the payment' }), {
        status: 503,
        headers: { [PAYMENT_RESPONSE_HEADER]: settlementHeader() },
      }),
    );

    expect(bought.outcome).toBe('pending');
  });

  it('carries the transaction the merchant reported, so the chain can settle it', async () => {
    const bought = await buyAnswering(
      new Response(JSON.stringify({ error: 'could not check the payment' }), {
        status: 503,
        headers: { [PAYMENT_RESPONSE_HEADER]: settlementHeader() },
      }),
    );
    if (bought.outcome !== 'pending') {
      throw new Error('expected pending after a settled-then-declined answer');
    }

    // The whole reason the header is read off a non-200: without it this
    // purchase is unresolvable and the order is stuck for good.
    expect(bought.transaction).toBe(TRANSACTION);
  });

  it('says what happened without claiming the payment failed', async () => {
    const bought = await buyAnswering(
      new Response('{}', {
        status: 503,
        headers: { [PAYMENT_RESPONSE_HEADER]: settlementHeader() },
      }),
    );
    if (bought.outcome !== 'pending') {
      throw new Error('expected pending');
    }

    expect(bought.reason).toContain('did not hand over');
    expect(bought.reason).not.toContain('refused');
  });

  it('is still pending when no transaction can be recovered', async () => {
    // A `503` with no settlement header. Nothing to resolve, so the order is
    // left stuck — which beats paying for it twice.
    const bought = await buyAnswering(new Response('{}', { status: 503 }));

    expect(bought).toMatchObject({ outcome: 'pending', transaction: null });
  });
});

describe('the answer never arrives after the signature was sent', () => {
  it('is pending, not the refusal an unreachable merchant gets before signing', async () => {
    const bought = await buyAnswering((): never => {
      throw new TypeError('fetch failed');
    });

    expect(bought.outcome).toBe('pending');
  });

  it('leaves whether the value moved to the chain, and says so', async () => {
    const bought = await buyAnswering((): never => {
      throw new TypeError('fetch failed');
    });
    if (bought.outcome !== 'pending') {
      throw new Error('expected pending when no answer came back');
    }

    expect(bought.transaction).toBeNull();
    expect(bought.reason).toContain('not known');
  });
});

describe('the merchant answers, but settles nothing', () => {
  it('is pending when a 200 reports no transaction', async () => {
    const bought = await buyAnswering(new Response(JSON.stringify({ markdown: '#' })));

    expect(bought).toMatchObject({ outcome: 'pending', transaction: null });
  });

  it('is pending when the settlement header cannot be decoded', async () => {
    const bought = await buyAnswering(
      new Response('{}', { headers: { [PAYMENT_RESPONSE_HEADER]: 'not base64 json' } }),
    );

    expect(bought.outcome).toBe('pending');
  });

  it('is pending when a second 402 comes back', async () => {
    // The signature did not verify, so provably nothing settled — and this is
    // still not a refusal. Reading intent out of a status code is the thing
    // being given up here, deliberately: being wrong costs real money twice.
    const bought = await buyAnswering(demanded());

    expect(bought.outcome).toBe('pending');
  });

  it('is pending when a 200 carries a transaction but not the resource', async () => {
    const bought = await buyAnswering(
      new Response('not json at all', {
        headers: { [PAYMENT_RESPONSE_HEADER]: settlementHeader() },
      }),
    );

    expect(bought).toMatchObject({ outcome: 'pending', transaction: TRANSACTION });
  });
});

describe('a purchase that goes through is untouched by all of this', () => {
  it('is paid, and hands on what was bought', async () => {
    const answer = { order: 'order-1', transaction: TRANSACTION, markdown: '# r', json: '{}' };
    const bought = await buyAnswering(
      new Response(JSON.stringify(answer), {
        headers: { [PAYMENT_RESPONSE_HEADER]: settlementHeader() },
      }),
    );

    expect(bought).toEqual({ outcome: 'paid', transaction: TRANSACTION, body: answer });
  });
});

describe('before anything is signed, a refusal is still a refusal', () => {
  it('refuses a merchant that demands no payment', async () => {
    const fetcher = ((): Promise<Response> =>
      Promise.resolve(new Response('{}', { status: 404 }))) as unknown as typeof fetch;

    await expect(buy(clientThatSigns(), RESOURCE, fetcher)).resolves.toMatchObject({
      outcome: 'refused',
    });
  });

  it('refuses a 402 carrying no requirements', async () => {
    const fetcher = ((): Promise<Response> =>
      Promise.resolve(new Response('{}', { status: 402 }))) as unknown as typeof fetch;

    await expect(buy(clientThatSigns(), RESOURCE, fetcher)).resolves.toMatchObject({
      outcome: 'refused',
    });
  });

  it('refuses a demand whose requirements cannot be decoded', async () => {
    const fetcher = ((): Promise<Response> =>
      Promise.resolve(
        new Response('{}', {
          status: 402,
          headers: { [PAYMENT_REQUIRED_HEADER]: 'not base64 json' },
        }),
      )) as unknown as typeof fetch;

    await expect(buy(clientThatSigns(), RESOURCE, fetcher)).resolves.toMatchObject({
      outcome: 'refused',
    });
  });

  it('refuses a demand the payer’s own limits will not sign for', async () => {
    const clientThatWillNotSign = {
      createPaymentPayload: (): Promise<PaymentPayload> =>
        Promise.reject(new Error('over the cap')),
    } as unknown as x402Client;
    const fetcher = ((): Promise<Response> =>
      Promise.resolve(demanded())) as unknown as typeof fetch;

    const bought = await buy(clientThatWillNotSign, RESOURCE, fetcher);
    if (bought.outcome !== 'refused') {
      throw new Error('expected a refusal when the demand is not signed for');
    }

    // Says so explicitly: this is the one reason that promises no signature
    // exists, which is what makes another attempt safe.
    expect(bought.reason).toContain('before anything was signed');
  });
});
