/**
 * The merchant: the party that demands payment for a resource.
 *
 * Answers an unpaid request with `402` and the payment requirements, and a
 * request carrying a payment signature with the resource — settling through the
 * facilitator over HTTP, never by calling it directly.
 *
 * **The price is stated as explicit atomic units**, built by `price.ts`, and
 * never as a money string. A bare money string would resolve to USDR without
 * complaint; see `x402-gate.test.ts` for the measurement.
 *
 * **`payTo` is the agent's own payment wallet**, established from the registry
 * by `payee.ts` and passed in per payment. It is never read from a request and
 * never inferred from an owner account.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md.
 */

import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/server';
import { x402HTTPResourceServer } from '@x402/core/http';
import { HTTPFacilitatorClient, x402ResourceServer } from '@x402/core/server';
import { createServer, type Server } from 'node:http';

import { LISTEN_ADDRESS } from './http.js';
import type { Price } from './price.js';

/** The path the paid resource lives at. */
export const RESOURCE_PATH = '/report';

/** What the merchant needs in order to charge for one delivery. */
export type MerchantTerms = {
  /** Where the money goes: the agent's registry wallet. */
  readonly payTo: string;
  /** What it costs, in EUDemo's smallest unit. */
  readonly price: Price;
  /** Where the facilitator listens. */
  readonly facilitatorUrl: string;
};

/** What the merchant hands over once a payment is settled. */
export type Delivered = { readonly order: string; readonly settled: true };

/**
 * A merchant serving one paid resource.
 *
 * Built per payment rather than once, because `payTo` is the agent being paid
 * and differs between payments. The library supports a dynamic `payTo`, but a
 * fresh resource server per payment is simpler to reason about and this is not
 * a hot path — a round has one payment.
 */
export async function createMerchantServer(terms: MerchantTerms): Promise<Server> {
  const resourceServer = new x402ResourceServer(
    new HTTPFacilitatorClient({ url: terms.facilitatorUrl }),
  ).register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme());

  // Asks the facilitator what it supports. The merchant cannot stand up
  // without a facilitator that answers, which is the point of it being a
  // separate party.
  await resourceServer.initialize();

  const http = new x402HTTPResourceServer(resourceServer, {
    [`GET ${RESOURCE_PATH}`]: {
      accepts: {
        scheme: 'exact',
        network: CONCORDIUM_TESTNET_CAIP2,
        payTo: terms.payTo,
        // The explicit form. `price.ts` is the only thing that builds one.
        price: { amount: terms.price.amount, asset: terms.price.asset },
      },
      description: 'A market data report',
      mimeType: 'application/json',
    },
  });
  await http.initialize();

  return createServer((request, response) => {
    void (async () => {
      const send = (status: number, headers: Record<string, string>, body: unknown): void => {
        // The library's headers win: it sets content-type itself, and setting
        // ours first produced 'application/json, application/json'.
        response.writeHead(status, { 'content-type': 'application/json', ...headers });
        response.end(JSON.stringify(body));
      };

      const url = new URL(request.url ?? '/', `http://${LISTEN_ADDRESS}`);
      const header = (name: string): string | undefined => {
        const value = request.headers[name.toLowerCase()];
        return Array.isArray(value) ? value[0] : value;
      };

      const result = await http.processHTTPRequest({
        // `node:http` is the adapter. Nothing here is framework-specific, which
        // is the reason the project needs no framework.
        adapter: {
          getHeader: header,
          getMethod: () => request.method ?? 'GET',
          getPath: () => url.pathname,
          getUrl: () => url.toString(),
          getAcceptHeader: () => header('accept') ?? '',
          getUserAgent: () => header('user-agent') ?? '',
        },
        path: url.pathname,
        method: request.method ?? 'GET',
      });

      // No payment demanded for this path at all.
      if (result.type === 'no-payment-required') {
        send(404, {}, { error: 'no such resource' });
        return;
      }

      // The unpaid request, or a payment that did not verify. Either way the
      // library has already written the answer, including the `402` and the
      // requirements.
      if (result.type === 'payment-error') {
        send(result.response.status, result.response.headers, result.response.body);
        return;
      }

      // Verified. Settling is a separate step, and it is what actually moves
      // the money — through the facilitator, over HTTP.
      const settled = await http.processSettlement(
        result.paymentPayload,
        result.paymentRequirements,
        result.declaredExtensions,
      );

      if (!settled.success) {
        // Settlement failed. The resource is not handed over, and the answer
        // says so rather than pretending the payment went through.
        send(settled.response.status, settled.headers, settled.response.body);
        return;
      }

      // Paid and settled. The resource is a stand-in until the delivery change
      // makes it a real report; what matters here is that it is unreachable
      // until the money moved.
      send(200, settled.headers, {
        report: 'a market data report',
        transaction: settled.transaction,
      });
    })();
  });
}
