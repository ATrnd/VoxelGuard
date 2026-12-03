/**
 * The facilitator: the party that signs the fee and submits to the chain.
 *
 * Its own module with its own HTTP endpoint, because the three x402 parties
 * must be able to reach each other over the protocol rather than by internal
 * call. Collapsing them would make the `402` round trip a function call and
 * the protocol-level checks meaningless.
 *
 * **It holds the fee-paying key and never holds EUDemo.** It sponsors the
 * transaction fee and adds its signature; the EUDemo moves between the payer
 * and the payee only, which is why this account needs no entry on EUDemo's
 * allow list.
 *
 * `@x402/concordium` has an export per role, so this split follows the
 * library's own seams rather than inventing one.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md.
 */

import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import type { FacilitatorConcordiumSigner } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/facilitator';
import { x402Facilitator } from '@x402/core/facilitator';
import type { PaymentPayload, PaymentRequirements } from '@x402/core/types';
import { createServer, type Server } from 'node:http';

import { LISTEN_ADDRESS } from './http.js';
import type { SigningQueue } from './signing-queue.js';

/**
 * The one network this facilitator answers for.
 *
 * Deliberately the specific testnet CAIP-2 id rather than the `ccd:*` family
 * wildcard: `getSupported` advertises back exactly the string a scheme was
 * registered under, and a merchant asking about `ccd:4221332d…` does not match
 * the literal `ccd:*`. Registering the wildcard made the merchant refuse to
 * start with "facilitator does not support scheme exact on network ccd:4221…",
 * which is a confusing way to learn it.
 *
 * Testnet-only also matches `config.ts`, which refuses any other network.
 */
const CONCORDIUM_NETWORKS = CONCORDIUM_TESTNET_CAIP2;

/**
 * How long the facilitator waits for finalisation.
 *
 * The library's own default is 60 s. It is set explicitly rather than left
 * implicit, because the deadline that governs a payment is ours and a reader
 * should be able to see both numbers in one place.
 */
export const FACILITATOR_FINALIZATION_TIMEOUT_MS = 60_000;

/** A facilitator over any signer, so a test can supply one that submits nothing. */
export function facilitatorOver(signer: FacilitatorConcordiumSigner): x402Facilitator {
  return new x402Facilitator().register(
    CONCORDIUM_NETWORKS,
    new ExactConcordiumScheme({
      signer,
      // The chain's final word, not a committed-but-reversible one. A payment
      // is real money; faster and less safe is the wrong trade here.
      requireFinalization: true,
      finalizationTimeoutMs: FACILITATOR_FINALIZATION_TIMEOUT_MS,
    }),
  );
}

type Body = {
  readonly paymentPayload?: PaymentPayload;
  readonly paymentRequirements?: PaymentRequirements;
};

/** Read a JSON body, or `null` when it is not JSON. */
async function readBody(request: {
  [Symbol.asyncIterator]: () => AsyncIterableIterator<Buffer>;
}): Promise<Body | null> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Body;
  } catch {
    return null;
  }
}

/**
 * The facilitator's HTTP endpoint: `/verify`, `/settle` and `/supported`.
 *
 * Loopback only, like the rest of this server. It holds a key, so where it
 * listens is not a setting for the same reason the main server's is not.
 *
 * **`queue`** is the one queue in front of everything the fee-paying account
 * signs, shared with the anchor writer. `/settle` goes through it because that
 * is where this module signs; `/verify` does not, because it signs nothing.
 * Settling holds the queue for its whole duration, finalisation included — the
 * library signs, submits and waits inside one call and the server cannot divide
 * it. See `signing-queue.ts` for why that asymmetry is the right way round.
 *
 * Optional so that a test can exercise the endpoint without one, and so that
 * adding it changed no existing caller's meaning.
 */
export function createFacilitatorServer(
  signer: FacilitatorConcordiumSigner,
  queue?: SigningQueue,
): Server {
  const facilitator = facilitatorOver(signer);
  const whenFree: SigningQueue = queue ?? ((work) => work());

  return createServer((request, response) => {
    const send = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };

    // What it supports is known locally, with nothing to await.
    if (request.method === 'GET' && request.url === '/supported') {
      send(200, facilitator.getSupported());
      return;
    }

    void (async () => {
      if (request.method !== 'POST') {
        send(405, { error: 'method not allowed' });
        return;
      }

      const body = await readBody(request);
      if (body?.paymentPayload === undefined || body.paymentRequirements === undefined) {
        send(400, { error: 'a payment payload and payment requirements are required' });
        return;
      }

      // Pulled out as constants rather than read off `body` below: the
      // narrowing above does not survive into a closure, and two casts to get
      // it back would be two places asserting what the guard already proved.
      const { paymentPayload, paymentRequirements } = body;

      try {
        if (request.url === '/verify') {
          send(200, await facilitator.verify(paymentPayload, paymentRequirements));
          return;
        }
        if (request.url === '/settle') {
          // Signing happens inside this call, so the queue is taken around the
          // whole of it.
          send(200, await whenFree(() => facilitator.settle(paymentPayload, paymentRequirements)));
          return;
        }
        send(404, { error: 'no such endpoint' });
      } catch (error) {
        // A thrown settle is still an answer the merchant has to be able to read,
        // and the reason is ours rather than the library's message — which could
        // carry an address or a key.
        send(200, {
          success: false,
          isValid: false,
          errorReason: 'unexpected_settle_error',
          invalidReason: 'unexpected_verify_error',
          transaction: '',
          network: paymentRequirements.network,
        });
        void error;
      }
    })();
  });
}

/** Start the facilitator on a port, and report the one it got. */
export async function listenFacilitator(
  server: Server,
  port: number,
): Promise<{ readonly url: string; readonly close: () => Promise<void> }> {
  await new Promise<void>((resolve) => {
    server.listen(port, LISTEN_ADDRESS, resolve);
  });
  const address = server.address();
  const actual = typeof address === 'object' && address !== null ? address.port : port;

  return {
    url: `http://${LISTEN_ADDRESS}:${String(actual)}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}
