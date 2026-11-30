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
 * **`payTo` is the agent's own payment wallet**, established by asking the
 * registry about the agent's own token id. It is never read from a request and
 * never inferred from an owner account.
 *
 * **Settling is not delivering.** A settled payment gets a request as far as
 * `deliver`, which asks the chain whether that transaction really paid this
 * agent before any report leaves. This module does not know what a report is;
 * see `deliver.ts` for the second gate and the statuses it answers with.
 *
 * This module used to live in the server, which started one of these per
 * payment because `payTo` was whichever agent was being paid. Now there is one
 * agent, it is this process, and `payTo` is its own wallet — so the merchant is
 * built once, at startup, and the per-payment lifecycle is gone.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md and
 * openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/server';
import { x402HTTPResourceServer } from '@x402/core/http';
import { HTTPFacilitatorClient, x402ResourceServer } from '@x402/core/server';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import type { Price } from '@voxel-guard/shared-types';

import type { Deliver } from './deliver.js';
import { LISTEN_ADDRESS, RESOURCE_PATH } from './http.js';

export { RESOURCE_PATH };

/** What the merchant needs in order to charge for one delivery. */
export type MerchantTerms = {
  /** Where the money goes: the agent's registry wallet. */
  readonly payTo: string;
  /** What it costs, in EUDemo's smallest unit. */
  readonly price: Price;
  /** Where the facilitator listens. */
  readonly facilitatorUrl: string;
  /**
   * What to hand over once the money has moved — and the second gate.
   *
   * A settled x402 payment is not enough to get a report out of this agent:
   * `deliver` asks the chain whether that transaction really paid this agent.
   * It is injected rather than called directly so this module stays about
   * x402 and knows nothing about reports, the chain or the store.
   */
  readonly deliver: Deliver;
};

/** The query parameter the order arrives in. */
export const ORDER_PARAM = 'order';

/** What the merchant answers when a request names no order. */
export const NO_ORDER_REASON = 'this request names no order';

/** What the merchant hands over once a payment is settled. */
export type Delivered = { readonly order: string; readonly settled: true };

/**
 * What handles one request. `node:http`'s own shape, so nothing wraps it.
 */
export type RequestHandler = (request: IncomingMessage, response: ServerResponse) => void;

/**
 * A merchant handling one paid resource.
 *
 * **A handler rather than a server**, because the agent owns the listener: it
 * has to answer `/health` on the same port whether or not a merchant exists,
 * and a merchant that brought its own `Server` would need a second port nobody
 * asked for. {@link createMerchantServer} wraps this for the tests and for
 * anything that genuinely wants a server of its own.
 *
 * Built once, at startup. `initialize()` below asks the facilitator what it
 * supports, so this call is also the agent's readiness check — it is the thing
 * that rejects when no facilitator is listening, and `ready.ts` is what keeps
 * that from being fatal.
 */
export async function createMerchantHandler(terms: MerchantTerms): Promise<RequestHandler> {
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

  return (request, response) => {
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

      const order = (url.searchParams.get(ORDER_PARAM) ?? '').trim();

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

      // **Verified but not yet settled, which is the only safe moment to
      // refuse for a missing order.** Earlier would break price discovery: a
      // bare `GET` with no order must still be answered with the `402` and the
      // requirements, because that is how a payer learns what to pay. Later
      // would be worse — the money would already have moved for a report this
      // agent was never going to hand over.
      if (order === '') {
        send(400, {}, { error: NO_ORDER_REASON });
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

      // Paid and settled — and still not enough. The agent now asks the chain
      // whether that transaction really paid *it*, at least its price, finally.
      // The transaction comes from the settlement rather than the request, so
      // nobody can have one checked on their behalf.
      const delivered = await terms.deliver({ order, transaction: settled.transaction });

      if (delivered.outcome === 'refused') {
        send(delivered.status, settled.headers, { error: delivered.reason });
        return;
      }

      // Both forms, as the delivery port will want them: markdown for
      // `viewHandle`, the data form for `downloadHandle`. `json` travels as the
      // string it was stored as rather than re-parsed and re-serialised — the
      // bytes are the thing one-report-per-order pins, and a round trip through
      // an object is how they would quietly change.
      send(200, settled.headers, {
        order,
        transaction: settled.transaction,
        markdown: delivered.report.markdown,
        json: delivered.report.json,
      });
    })();
  };
}

/**
 * The same merchant, wrapped in a server of its own.
 *
 * For the round trip, which needs something to `listen` on, and for anyone who
 * wants the merchant alone on a port. The agent itself uses the handler.
 */
export async function createMerchantServer(terms: MerchantTerms): Promise<Server> {
  return createServer(await createMerchantHandler(terms));
}
