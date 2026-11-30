/**
 * The `402` round trip, over a real socket.
 *
 * **Why not call the handler directly.** A handler called in-process passes
 * while a header never leaves the machine. This starts the merchant and the
 * facilitator on real ephemeral ports, and the payer reaches them with `fetch`,
 * so the headers are exercised rather than stood in for. The project has
 * already been bitten once by a stand-in and the real thing disagreeing about
 * what decides an answer.
 *
 * **No network and no node.** The facilitator's signer is a stand-in that
 * submits nothing — the chain is not what these cases are about. Signing on the
 * payer's side is local, so it is real.
 *
 * The cases that matter most are the negative ones: a withheld header must make
 * this fail, or it is not testing the transport.
 */

import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from '@x402/core/http';

import { afterEach, describe, expect, it } from 'vitest';

import {
  facilitatorFromLibrary,
  FIXTURE_PAYEE as PAYEE,
  FIXTURE_SPONSOR as SPONSOR,
  standInSigner,
} from './facilitator.fixture.js';
import { listen } from './http.js';
import type { Deliver } from './deliver.js';
import { createMerchantServer, RESOURCE_PATH } from './merchant.js';
import { MARKET_DATA_REPORT_PRICE } from './price.js';
import {
  PAYMENT_REQUIRED_HEADER,
  PAYMENT_RESPONSE_HEADER,
  PAYMENT_SIGNATURE_HEADER,
} from './protocol.js';

/**
 * A delivery that is never reached in this file.
 *
 * These cases stop at the `402` or at a payment that does not verify, so
 * nothing here ever settles. It refuses rather than handing back a stand-in
 * report, so a case that *did* get through would fail loudly instead of
 * quietly passing on something no chain ever confirmed.
 */
const neverDelivers: Deliver = () =>
  Promise.resolve({
    outcome: 'refused' as const,
    status: 503 as const,
    reason: 'no delivery is wired up in this test',
  });

const started: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const close of started.splice(0)) {
    await close();
  }
});

/** Start the facilitator and the merchant on ephemeral ports. */
async function twoParties(): Promise<{ readonly resourceUrl: string }> {
  const facilitator = await listen(facilitatorFromLibrary(standInSigner()), 0);
  started.push(facilitator.close);

  const merchant = await createMerchantServer({
    payTo: PAYEE,
    price: MARKET_DATA_REPORT_PRICE,
    facilitatorUrl: facilitator.url,
    deliver: neverDelivers,
  });
  const listening = await listen(merchant, 0);
  started.push(listening.close);

  return { resourceUrl: `${listening.url}${RESOURCE_PATH}` };
}

describe('the unpaid request', () => {
  it('is answered 402, over a real socket', async () => {
    const { resourceUrl } = await twoParties();

    const response = await fetch(resourceUrl);

    expect(response.status).toBe(402);
  });

  it('states what must be paid, in which asset, and to whom', async () => {
    const { resourceUrl } = await twoParties();

    // The requirements travel in a header; the body carries only a short
    // error. Measured, not assumed — reading the body finds nothing payable.
    const response = await fetch(resourceUrl);
    const demanded = response.headers.get(PAYMENT_REQUIRED_HEADER);
    expect(demanded).not.toBeNull();

    const demand = decodePaymentRequiredHeader(demanded ?? '');

    expect(demand.accepts).toHaveLength(1);
    expect(demand.accepts[0]).toMatchObject({
      asset: 'EUDemo',
      // Atomic units, as the price module built them. Not '$0.25'.
      amount: '250000',
      payTo: PAYEE,
      network: CONCORDIUM_TESTNET_CAIP2,
    });
  });

  it('names the facilitator as the fee payer, not the payee', async () => {
    const { resourceUrl } = await twoParties();
    const demanded = (await fetch(resourceUrl)).headers.get(PAYMENT_REQUIRED_HEADER);
    const demand = decodePaymentRequiredHeader(demanded ?? '');

    // The facilitator announces itself as the sponsor, so the payer knows who
    // covers the chain fee. The money still goes to the payee.
    expect(demand.accepts[0]?.extra).toMatchObject({ feePayer: SPONSOR });
    expect(demand.accepts[0]?.payTo).toBe(PAYEE);
  });

  it('does not hand over the resource', async () => {
    const { resourceUrl } = await twoParties();

    const body = await (await fetch(resourceUrl)).text();

    expect(body).not.toContain('market data report');
  });
});

describe('a request whose payment header never arrives', () => {
  it('is answered 402 again, not with the resource', async () => {
    const { resourceUrl } = await twoParties();

    // The case the whole file exists for. An in-process call could not tell
    // this apart from a paid request.
    const withheld = await fetch(resourceUrl, { headers: {} });

    expect(withheld.status).toBe(402);
    expect(await withheld.text()).not.toContain('market data report');
  });

  it('is answered with an error when the header is present but nonsense', async () => {
    const { resourceUrl } = await twoParties();

    const response = await fetch(resourceUrl, {
      headers: { [PAYMENT_SIGNATURE_HEADER]: 'not-base64-json' },
    });

    expect(response.ok).toBe(false);
    expect(await response.text()).not.toContain('market data report');
  });
});

describe('the header names the protocol uses', () => {
  it('is the one the library’s own resource server reads', async () => {
    const { resourceUrl } = await twoParties();
    const bare = await fetch(resourceUrl);
    const demand = decodePaymentRequiredHeader(bare.headers.get(PAYMENT_REQUIRED_HEADER) ?? '');
    const unpaidError = await bare.text();

    // A payload the merchant will reject on its merits, sent under our name.
    const answered = await fetch(resourceUrl, {
      headers: {
        [PAYMENT_SIGNATURE_HEADER]: encodePaymentSignatureHeader({
          x402Version: demand.x402Version,
          accepted: demand.accepts[0] as never,
          payload: { nothing: 'that could verify' },
        }),
      },
    });

    // Still a 402 — a payment that fails to verify is answered by demanding
    // payment again. What proves the name was read is that the *reason*
    // changed: the merchant decoded a payment and objected to its contents,
    // rather than saying nothing was sent.
    expect(await answered.text()).not.toBe(unpaidError);
  });

  it('is indistinguishable from sending nothing when the name is wrong', async () => {
    const { resourceUrl } = await twoParties();
    const bare = await fetch(resourceUrl);
    const demand = decodePaymentRequiredHeader(bare.headers.get(PAYMENT_REQUIRED_HEADER) ?? '');
    const unpaidError = await bare.text();

    const underWrongName = await fetch(resourceUrl, {
      headers: {
        // `X-PAYMENT`: what this file first used, copied from the library's v1
        // compatibility path.
        'X-PAYMENT': encodePaymentSignatureHeader({
          x402Version: demand.x402Version,
          accepted: demand.accepts[0] as never,
          payload: { nothing: 'that could verify' },
        }),
      },
    });

    // Byte for byte what an unpaid request gets. This is why a wrong header
    // name loops on 402 forever instead of failing, and why the name is
    // measured here rather than trusted.
    expect(await underWrongName.text()).toBe(unpaidError);
  });

  it('is a header the unpaid answer actually carries', async () => {
    const { resourceUrl } = await twoParties();

    // Guards the other two names from drift by observing them on the wire
    // rather than asserting the string against itself.
    expect((await fetch(resourceUrl)).headers.get(PAYMENT_REQUIRED_HEADER)).not.toBeNull();
    expect(PAYMENT_RESPONSE_HEADER).toBe('PAYMENT-RESPONSE');
  });
});

describe('the three parties are separately addressable', () => {
  it('reaches the facilitator over HTTP, independently of the merchant', async () => {
    const facilitator = await listen(facilitatorFromLibrary(standInSigner()), 0);
    started.push(facilitator.close);

    // The merchant is not running. The facilitator answers anyway, which is
    // what "separate parties" means in practice.
    const supported = await fetch(`${facilitator.url}/supported`);

    expect(supported.ok).toBe(true);
    expect(JSON.stringify(await supported.json())).toContain('exact');
  });

  it('leaves the merchant unable to start without a facilitator answering', async () => {
    // The merchant asks the facilitator what it supports before it will serve
    // anything, so nothing bypasses the protocol.
    await expect(
      createMerchantServer({
        payTo: PAYEE,
        price: MARKET_DATA_REPORT_PRICE,
        facilitatorUrl: 'http://127.0.0.1:1/nothing-here',
        deliver: neverDelivers,
      }),
    ).rejects.toBeDefined();
  });
});

describe('the order the report belongs to', () => {
  it('is not needed to learn the price', async () => {
    // Price discovery must work before a payer knows anything else. If the
    // order gate ever moved ahead of the `402`, a payer could not find out
    // what to pay without already knowing the order — and this would be a
    // `400` instead of a demand.
    const { resourceUrl } = await twoParties();

    const response = await fetch(resourceUrl);

    expect(response.status).toBe(402);
    expect(response.status).not.toBe(400);
    expect(response.headers.get(PAYMENT_REQUIRED_HEADER)).not.toBeNull();
  });

  it('does not change the demand when it is named', async () => {
    const { resourceUrl } = await twoParties();

    const bare = decodePaymentRequiredHeader(
      (await fetch(resourceUrl)).headers.get(PAYMENT_REQUIRED_HEADER) ?? '',
    );
    const withOrder = decodePaymentRequiredHeader(
      (await fetch(`${resourceUrl}?order=ord_7Q2XK9`)).headers.get(PAYMENT_REQUIRED_HEADER) ?? '',
    );

    // The price, the asset and the payee are the agent's own and cannot be
    // moved by anything in the request — including the one thing a caller is
    // allowed to name.
    expect(withOrder.accepts[0]).toMatchObject({
      asset: bare.accepts[0]?.asset,
      amount: bare.accepts[0]?.amount,
      payTo: bare.accepts[0]?.payTo,
    });
  });

  it('is still charged for, so an order cannot buy a free report', async () => {
    const { resourceUrl } = await twoParties();

    const response = await fetch(`${resourceUrl}?order=ord_7Q2XK9`);

    expect(response.status).toBe(402);
    expect(await response.text()).not.toContain('Market data report');
  });
});
