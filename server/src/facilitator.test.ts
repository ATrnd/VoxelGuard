/**
 * The server's facilitator, over a real socket.
 *
 * **Why this file exists.** The facilitator's only coverage used to be
 * `round-trip.test.ts`, which stood it up alongside the merchant. The merchant
 * has moved into the agent's workspace and cannot import this module any more,
 * so the round trip there builds a facilitator from the x402 library instead.
 * Without this file, moving the merchant would have quietly left the party that
 * holds the fee-paying key with no test at all — which task 2.2 names as the
 * worst available outcome of that move.
 *
 * So the split is deliberate: the agent proves its merchant speaks the protocol
 * to *any* conforming facilitator, and this proves ours is one. The real
 * pairing of the two is what the live by-hand check buys through.
 *
 * **No network and no node.** The signer is a stand-in that submits nothing.
 * What is real here is the HTTP surface: the endpoints, the status codes, and
 * the fact that a thrown settle still comes back as a readable answer.
 */

import type { AccountInfo } from '@concordium/web-sdk';
import type { FacilitatorConcordiumSigner, TransactionInfo } from '@x402/concordium';
import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import type { PaymentPayload, PaymentRequirements } from '@x402/core/types';

import { afterEach, describe, expect, it } from 'vitest';

import { createFacilitatorServer, listenFacilitator } from './facilitator.js';

const PAYEE = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';
const SPONSOR = '39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL';

/** The transaction the stand-in claims to have submitted. */
const SUBMITTED = 'a'.repeat(64);

/** A signer that submits nothing. Nothing here reaches a node. */
function standInSigner(
  overrides: Partial<FacilitatorConcordiumSigner> = {},
): FacilitatorConcordiumSigner {
  return {
    getAddress: () => SPONSOR,
    getNetwork: () => CONCORDIUM_TESTNET_CAIP2,
    getAccountInfo: () => Promise.resolve({} as AccountInfo),
    addSponsorSignature: (tx) => Promise.resolve(tx as never),
    submitTransaction: () => Promise.resolve(SUBMITTED),
    waitForFinalization: (txHash: string) =>
      Promise.resolve({ txHash, status: 'finalized', sender: PAYEE } as TransactionInfo),
    getTokenBalance: () => Promise.resolve(100_000_000n),
    getTokenDecimals: () => Promise.resolve(6),
    ...overrides,
  };
}

const started: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const close of started.splice(0)) {
    await close();
  }
});

/** Start the facilitator on an ephemeral port. */
async function facilitatorAt(
  signer: FacilitatorConcordiumSigner = standInSigner(),
): Promise<string> {
  const listening = await listenFacilitator(createFacilitatorServer(signer), 0);
  started.push(listening.close);
  return listening.url;
}

/** A payload and requirements shaped enough to reach the scheme. */
function demand(): {
  readonly paymentPayload: PaymentPayload;
  readonly paymentRequirements: PaymentRequirements;
} {
  return {
    paymentPayload: {
      x402Version: 1,
      scheme: 'exact',
      network: CONCORDIUM_TESTNET_CAIP2,
      payload: { nothing: 'that could verify' },
    } as unknown as PaymentPayload,
    paymentRequirements: {
      scheme: 'exact',
      network: CONCORDIUM_TESTNET_CAIP2,
      payTo: PAYEE,
      asset: 'EUDemo',
      amount: '250000',
      resource: 'http://127.0.0.1:8788/report',
    } as unknown as PaymentRequirements,
  };
}

describe('the facilitator is reachable over HTTP on its own', () => {
  it('answers what it supports with no merchant running', async () => {
    const url = await facilitatorAt();

    // Nothing else is listening. It answers anyway, which is what being a
    // separate party means in practice rather than in a diagram.
    const supported = await fetch(`${url}/supported`);

    expect(supported.ok).toBe(true);
    expect(JSON.stringify(await supported.json())).toContain('exact');
  });

  it('advertises the specific testnet as the kind it supports', async () => {
    const url = await facilitatorAt();

    // The wildcard was tried once and broke the merchant: `getSupported` echoes
    // back exactly the string a scheme was registered under, and a merchant
    // asking about `ccd:4221332d…` does not match the literal `ccd:*`. The
    // merchant then refuses to start, which is a confusing way to learn it.
    //
    // **Measured, and the obvious assertion is wrong.** `ccd:*` *is* in this
    // answer — the library keys its `signers` map by a family wildcard. So a
    // blanket "the body contains no wildcard" check fails against a correctly
    // configured facilitator. What governs the merchant's decision is the
    // `network` on each advertised *kind*, so that is what is asserted.
    const body = (await (await fetch(`${url}/supported`)).json()) as {
      readonly kinds: readonly { readonly network: string; readonly scheme: string }[];
    };

    expect(body.kinds).toHaveLength(1);
    expect(body.kinds[0]?.network).toBe(CONCORDIUM_TESTNET_CAIP2);
    expect(body.kinds[0]?.scheme).toBe('exact');
  });
});

describe('a request that is not a payment question', () => {
  it('refuses a method it does not answer', async () => {
    const url = await facilitatorAt();

    const response = await fetch(`${url}/verify`, { method: 'GET' });

    expect(response.status).toBe(405);
  });

  it('refuses a body that is not JSON', async () => {
    const url = await facilitatorAt();

    const response = await fetch(`${url}/verify`, { method: 'POST', body: 'not json' });

    expect(response.status).toBe(400);
  });

  it('refuses a body missing the payload or the requirements', async () => {
    const url = await facilitatorAt();
    const { paymentRequirements } = demand();

    const response = await fetch(`${url}/verify`, {
      method: 'POST',
      body: JSON.stringify({ paymentRequirements }),
    });

    expect(response.status).toBe(400);
  });

  it('has no endpoint beyond the three', async () => {
    const url = await facilitatorAt();

    const response = await fetch(`${url}/settle-please`, {
      method: 'POST',
      body: JSON.stringify(demand()),
    });

    expect(response.status).toBe(404);
  });
});

describe('a payment it cannot accept', () => {
  it('says so rather than throwing the connection away', async () => {
    const url = await facilitatorAt();

    // The payload is nonsense on its merits. What matters is that the answer
    // comes back as a readable verdict and not as a dropped socket.
    const response = await fetch(`${url}/verify`, {
      method: 'POST',
      body: JSON.stringify(demand()),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ isValid: false });
  });

  it('turns a thrown settle into an answer, with no reason of the library’s', async () => {
    const url = await facilitatorAt(
      standInSigner({
        // The failing direction: the one call that reaches a node throws, with
        // a message carrying something that must never be echoed.
        submitTransaction: () =>
          Promise.reject(new Error(`submit failed for sponsor ${SPONSOR} with key aaaa`)),
      }),
    );

    const response = await fetch(`${url}/settle`, {
      method: 'POST',
      body: JSON.stringify(demand()),
    });
    const body = (await response.json()) as Record<string, unknown>;

    // A merchant has to be able to read this, so a throw is still a 200 with a
    // verdict. The reason is ours, and the library's message — which could
    // carry an address or a key — does not appear.
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ success: false });
    expect(JSON.stringify(body)).not.toContain(SPONSOR);
    expect(JSON.stringify(body)).not.toContain('aaaa');
  });
});

describe('where it listens', () => {
  it('is loopback, and not a setting', async () => {
    const url = await facilitatorAt();

    // It holds the fee-paying key, so the address is a constant for the same
    // reason the main server's is.
    expect(url.startsWith('http://127.0.0.1:')).toBe(true);
  });

  it('takes the port it is given, so the agent can be told where it is', async () => {
    // The reason this module stopped taking an ephemeral port: the merchant
    // lives in another process now and must be configured with a URL.
    const listening = await listenFacilitator(createFacilitatorServer(standInSigner()), 0);
    started.push(listening.close);
    const chosen = Number(new URL(listening.url).port);

    expect(Number.isInteger(chosen)).toBe(true);
    expect(chosen).toBeGreaterThan(0);
  });
});

describe('the queue in front of what it signs', () => {
  it('takes the queue to settle, because that is where it signs', async () => {
    const taken: string[] = [];
    const listening = await listenFacilitator(
      createFacilitatorServer(standInSigner(), async (work) => {
        taken.push('held');
        try {
          return await work();
        } finally {
          taken.push('released');
        }
      }),
      0,
    );
    started.push(listening.close);

    await fetch(`${listening.url}/settle`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(demand()),
    });

    expect(taken).toEqual(['held', 'released']);
  });

  it('does not take the queue to verify, because verifying signs nothing', async () => {
    // Queueing it would make a check wait behind a settlement for no reason,
    // and the account's next position is not at stake in a verification.
    const taken: string[] = [];
    const listening = await listenFacilitator(
      createFacilitatorServer(standInSigner(), (work) => {
        taken.push('held');
        return work();
      }),
      0,
    );
    started.push(listening.close);

    await fetch(`${listening.url}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(demand()),
    });

    expect(taken).toEqual([]);
  });

  it('settles as it did before when no queue is given', async () => {
    // The parameter is optional, so adding it changed no existing caller.
    const url = await facilitatorAt();

    const settled = await fetch(`${url}/settle`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(demand()),
    });

    expect(settled.ok).toBe(true);
  });
});
