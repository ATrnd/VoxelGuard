/**
 * A facilitator for the agent's tests, built straight from the x402 library.
 *
 * **Never shipped.** `tsconfig.build.json` excludes `*.fixture.ts` alongside
 * the tests, so this cannot reach `dist`. It is a stand-in, and the project's
 * rule is that stand-ins never run in production.
 *
 * **Why the agent cannot use the real one.** The facilitator belongs to the
 * server, and the agent shares no code with it — that is the boundary this
 * whole change exists to draw. Building one from the library instead is also
 * the better test: it proves the merchant speaks the protocol to *any*
 * conforming facilitator rather than only to ours.
 *
 * What that gives up is the real pairing of our facilitator with our merchant.
 * That is covered elsewhere on purpose: `server/src/facilitator.test.ts` holds
 * ours to the same endpoints over HTTP, and the live by-hand check buys through
 * it for real. Written down because a stand-in and the real thing disagreeing
 * about what decides an answer is a mistake this project has already made once.
 */

import type { AccountInfo } from '@concordium/web-sdk';
import type { FacilitatorConcordiumSigner, TransactionInfo } from '@x402/concordium';
import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/facilitator';
import { x402Facilitator } from '@x402/core/facilitator';
import type { PaymentPayload, PaymentRequirements } from '@x402/core/types';
import { createServer, type Server } from 'node:http';

/** An account that only has to look like one. */
export const FIXTURE_PAYEE = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';

/** The account that would sponsor the fee, if anything were submitted. */
export const FIXTURE_SPONSOR = '39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL';

/** The transaction the stand-in claims to have submitted. */
export const FIXTURE_SUBMITTED = 'a'.repeat(64);

/**
 * A facilitator signer that submits nothing.
 *
 * Only the sponsor's identity and the transaction it reports matter; everything
 * that would touch a node answers plausibly and locally.
 */
export function standInSigner(): FacilitatorConcordiumSigner {
  return {
    getAddress: () => FIXTURE_SPONSOR,
    getNetwork: () => CONCORDIUM_TESTNET_CAIP2,
    getAccountInfo: () => Promise.resolve({} as AccountInfo),
    addSponsorSignature: (tx) => Promise.resolve(tx as never),
    submitTransaction: () => Promise.resolve(FIXTURE_SUBMITTED),
    waitForFinalization: (txHash: string) =>
      Promise.resolve({ txHash, status: 'finalized', sender: FIXTURE_PAYEE } as TransactionInfo),
    getTokenBalance: () => Promise.resolve(100_000_000n),
    getTokenDecimals: () => Promise.resolve(6),
  };
}

/** The three endpoints a merchant needs, over HTTP. */
export function facilitatorFromLibrary(
  signer: FacilitatorConcordiumSigner = standInSigner(),
): Server {
  const facilitator = new x402Facilitator().register(
    CONCORDIUM_TESTNET_CAIP2,
    new ExactConcordiumScheme({ signer, requireFinalization: false }),
  );

  return createServer((request, response) => {
    const send = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };

    if (request.method === 'GET' && request.url === '/supported') {
      send(200, facilitator.getSupported());
      return;
    }

    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) {
        chunks.push(chunk as Buffer);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
        readonly paymentPayload: PaymentPayload;
        readonly paymentRequirements: PaymentRequirements;
      };

      if (request.url === '/verify') {
        send(200, await facilitator.verify(body.paymentPayload, body.paymentRequirements));
        return;
      }
      if (request.url === '/settle') {
        send(200, await facilitator.settle(body.paymentPayload, body.paymentRequirements));
        return;
      }
      send(404, { error: 'no such endpoint' });
    })();
  });
}
