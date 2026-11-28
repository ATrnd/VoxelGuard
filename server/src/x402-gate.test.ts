/**
 * The stop-gate: what `@x402/*@2.32.0` actually does with EUDemo.
 *
 * Two behaviours the whole payment design rests on, pinned against the
 * installed packages rather than their documentation:
 *
 * 1. An explicit `{amount, asset}` price is passed through untouched, so EUDemo
 *    needs **no** custom asset registration.
 * 2. A payer accepts EUDemo only when `spendControls.allowedAssets` names it.
 *
 * And one thing that turned out worse than the plan assumed: a bare money
 * string does not fail, it silently resolves to USDR. Pinned here so the
 * reason the price type forbids money strings is on record.
 *
 * If a version bump breaks either one, these fail and the design has to be
 * revisited — which is the point of them. No network: every call here is local.
 *
 * See openspec/changes/eudemo-payment/design.md.
 */

import { CONCORDIUM_TESTNET_CAIP2, DEFAULT_ASSETS, USDR_TOKEN_ID } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/server';
import { x402Client } from '@x402/core/client';
import type {
  PaymentPayloadResult,
  PaymentRequired,
  PaymentRequirements,
  SchemeNetworkClient,
} from '@x402/core/types';
import { describe, expect, it } from 'vitest';

/** EUDemo's token id on Concordium, as the registry and the chain spell it. */
const EUDEMO = 'EUDemo';

/** EUDemo has 6 decimals, so one whole unit is this many atomic units. */
const ONE_EUDEMO = '1000000';

const RESOURCE = { url: 'https://example.invalid/report' };

/** A demand for EUDemo, as a merchant would state it. */
function demandFor(asset: string, amount: string): PaymentRequirements {
  return {
    scheme: 'exact',
    network: CONCORDIUM_TESTNET_CAIP2,
    asset,
    amount,
    payTo: '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1',
    maxTimeoutSeconds: 60,
    extra: {},
  };
}

function required(...accepts: PaymentRequirements[]): PaymentRequired {
  return { x402Version: 2, resource: RESOURCE, accepts };
}

/**
 * A scheme client that signs nothing and only records that selection reached
 * it.
 *
 * The question these tests ask is whether the spend controls let a demand
 * through, not whether a signature is valid — so the observable is "the scheme
 * was asked", which needs no key.
 */
function recordingScheme(): {
  readonly client: SchemeNetworkClient;
  readonly asked: () => readonly PaymentRequirements[];
} {
  const seen: PaymentRequirements[] = [];
  return {
    client: {
      scheme: 'exact',
      createPaymentPayload: (
        x402Version: number,
        paymentRequirements: PaymentRequirements,
      ): Promise<PaymentPayloadResult> => {
        seen.push(paymentRequirements);
        return Promise.resolve({
          x402Version,
          payload: { gate: 'no signature needed' },
        });
      },
    },
    asked: () => [...seen],
  };
}

describe('gate: an explicit price needs no asset registration', () => {
  it('passes an explicit EUDemo amount and asset straight through', async () => {
    const scheme = new ExactConcordiumScheme();

    const parsed = await scheme.parsePrice(
      { amount: ONE_EUDEMO, asset: EUDEMO },
      CONCORDIUM_TESTNET_CAIP2,
    );

    // Untouched: no decimal conversion, no asset substitution. This is what
    // makes registration unnecessary.
    expect(parsed.amount).toBe(ONE_EUDEMO);
    expect(parsed.asset).toBe(EUDEMO);
  });

  it('does not know EUDemo as a default asset, and does not need to', () => {
    const assets = DEFAULT_ASSETS[CONCORDIUM_TESTNET_CAIP2] ?? [];

    // The gate's whole point: the explicit path above worked while EUDemo is
    // absent from here. If a later version adds it, the design still holds but
    // this assertion should be revisited deliberately.
    expect(assets.map((entry) => entry.asset)).not.toContain(EUDEMO);
    expect(assets.map((entry) => entry.asset)).toContain(USDR_TOKEN_ID);
  });

  it('refuses an explicit price with no asset named', async () => {
    const scheme = new ExactConcordiumScheme();

    await expect(
      scheme.parsePrice({ amount: ONE_EUDEMO } as never, CONCORDIUM_TESTNET_CAIP2),
    ).rejects.toThrow();
  });
});

describe('gate: a money string silently pays the wrong asset', () => {
  it('resolves a bare money string to USDR, without any error', async () => {
    const scheme = new ExactConcordiumScheme();

    // Measured, not assumed: a bare money string does NOT throw. It takes the
    // other branch into getDefaultAsset(network, undefined), which returns
    // index 0 of the default table — USDR. Nothing says EUDemo was not used.
    //
    // This is worse than a refusal, and it is why the price type must make a
    // money string unexpressible rather than merely discouraged. There is no
    // loud failure here to rely on.
    const parsed = await scheme.parsePrice('$1.00', CONCORDIUM_TESTNET_CAIP2);

    expect(parsed.asset).toBe(USDR_TOKEN_ID);
    expect(parsed.asset).not.toBe(EUDEMO);
  });

  it('throws only when a money string names a ticker the network lacks', async () => {
    const scheme = new ExactConcordiumScheme();

    // The throw exists, but reaching it needs an explicit ticker. Asking for
    // EUDemo by ticker fails because EUDemo is not in the default table — the
    // one money-string path that does fail loudly.
    await expect(scheme.parsePrice(`$1.00 ${EUDEMO}`, CONCORDIUM_TESTNET_CAIP2)).rejects.toThrow(
      /default asset/i,
    );
  });
});

describe('gate: EUDemo must be named in spendControls.allowedAssets', () => {
  it('filters out an EUDemo demand when allowedAssets does not name it', async () => {
    const scheme = recordingScheme();
    const client = x402Client.fromConfig({
      schemes: [{ network: CONCORDIUM_TESTNET_CAIP2, client: scheme.client }],
    });

    await expect(
      client.createPaymentPayload(required(demandFor(EUDEMO, ONE_EUDEMO))),
    ).rejects.toThrow();

    // Not merely refused at the end — the scheme was never asked, so nothing
    // could have been signed.
    expect(scheme.asked()).toHaveLength(0);
  });

  it('accepts an EUDemo demand when allowedAssets names it, under a cap', async () => {
    const scheme = recordingScheme();
    const client = x402Client.fromConfig({
      schemes: [{ network: CONCORDIUM_TESTNET_CAIP2, client: scheme.client }],
      spendControls: {
        allowedAssets: [
          { network: CONCORDIUM_TESTNET_CAIP2, asset: EUDEMO, maxAmountPerPayment: '5000000' },
        ],
      },
    });

    await client.createPaymentPayload(required(demandFor(EUDEMO, ONE_EUDEMO)));

    expect(scheme.asked()).toHaveLength(1);
    expect(scheme.asked()[0]?.asset).toBe(EUDEMO);
  });

  it('still refuses an EUDemo demand above the named cap', async () => {
    const scheme = recordingScheme();
    const client = x402Client.fromConfig({
      schemes: [{ network: CONCORDIUM_TESTNET_CAIP2, client: scheme.client }],
      spendControls: {
        allowedAssets: [
          { network: CONCORDIUM_TESTNET_CAIP2, asset: EUDEMO, maxAmountPerPayment: ONE_EUDEMO },
        ],
      },
    });

    await expect(
      client.createPaymentPayload(required(demandFor(EUDEMO, '2000000'))),
    ).rejects.toThrow();
    expect(scheme.asked()).toHaveLength(0);
  });
});
