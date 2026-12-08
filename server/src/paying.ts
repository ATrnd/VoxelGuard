/**
 * Assembling the paying side: the three parties, the ledger, and the guards.
 *
 * Kept out of `index.ts` so the entry point stays a page somebody can read,
 * and out of `payment.ts` so that module's decisions can be tested without a
 * socket, a node or a key.
 *
 * The facilitator and the merchant are started here as separate HTTP services
 * on loopback. They hold a key between them, which is why neither address is a
 * setting — the same reasoning as the main server's.
 *
 * See openspec/changes/eudemo-payment/design.md.
 */

import { buildBasicAccountSigner } from '@concordium/web-sdk';
import { CONCORDIUM_TESTNET_CAIP2, toConcordiumFacilitatorSigner } from '@x402/concordium';
import { fileURLToPath } from 'node:url';

import type { BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import type { Settings } from './config.js';
import { createFacilitatorServer, listenFacilitator } from './facilitator.js';
import { createSigningQueue, type SigningQueue } from './signing-queue.js';
import { createLedger } from './ledger.js';
import { createPayeeLookup } from './payee.js';
import { buy, createPayerClient } from './payer.js';
import { createPaymentService, type PaymentParts, type PaymentService } from './payment.js';
import { MARKET_DATA_REPORT_ATOMIC } from './price.js';
import { readReport } from './report.js';
import { createReportStore, type ReportStore } from './report-store.js';
import { deliveryKept, deliveryNotKept, type Recorder } from './recording.js';
import type { RegistryClient } from '@voxel-guard/concordium-registry';

/**
 * The path the agent sells its report at.
 *
 * The one piece of vocabulary the server and the agent must agree on that is
 * not a shared type: the server builds the URL it buys from, and the agent
 * decides what it serves. It cannot be a shared constant — `shared-types` ships
 * no JavaScript, and the agent may not import the server.
 *
 * A duplicated literal is tolerable because disagreement is loud: the agent
 * charges nothing for a path it does not sell, so a wrong path here is answered
 * `404` and refused as "no such resource" rather than paying for nothing.
 */
const AGENT_REPORT_PATH = '/report';

/**
 * The query parameter the agent reads the order from.
 *
 * Duplicated for the same reason as the path above, and loud in the same way:
 * the agent refuses a paid request that names no order, **before settling it**,
 * so getting this name wrong costs a refusal rather than money.
 */
const AGENT_ORDER_PARAM = 'order';

/**
 * Where to buy one report, for one order.
 *
 * Exported for its test: the agent refuses a paid request that names no order,
 * so this URL carrying the order is what keeps the two halves working together
 * — and it is cheaper to assert here than to discover by spending.
 */
export function reportUrlFor(agentUrl: string, order: string): string {
  const url = new URL(`${agentUrl}${AGENT_REPORT_PATH}`);
  // Through `URL` rather than string concatenation: an order reference is the
  // player's, and a stray `?` or `&` in one would otherwise rewrite the query.
  url.searchParams.set(AGENT_ORDER_PARAM, order);
  return url.toString();
}

/**
 * Where the payment ledger lives: beside the server, which owns it.
 *
 * **Absolute, and derived from this module's own location.** It was once
 * written as the relative `'server/.payments.jsonl'`, and the first live
 * payment landed it in `server/server/` because the test runner's working
 * directory was `server/`. A cwd-relative ledger is worse than no ledger: a
 * process started from a different directory reads an *empty* one and would
 * pay an already-paid order a second time, which is the single thing the
 * ledger exists to prevent.
 *
 * `../` from both `src/` and the built `dist/` is the `server/` directory, so
 * running from source and running the build agree on the file.
 */
export const LEDGER_PATH = fileURLToPath(new URL('../.payments.jsonl', import.meta.url));

/**
 * Keep what a purchase handed over, against the order that paid for it.
 *
 * Exported with its store as an argument so a test can drive it without a
 * filesystem: the mapping from "the agent answered this" to "the report is
 * held, or it is not" is the whole of the behaviour, and both of its failing
 * directions — an answer that cannot be read, and a store that cannot be
 * written — have to be answers rather than exceptions. The caller has just
 * moved real money and cannot be handed a throw.
 */
export function createKeepReport(
  reports: ReportStore,
  recorder?: Recorder,
): PaymentParts['keepReport'] {
  return async (order, answer) => {
    const read = readReport(order, answer);
    if (read.outcome === 'unusable') {
      recorder?.note(deliveryNotKept(order, read.reason));
      return { outcome: 'not-kept' };
    }

    // Caught as well as answered. The store promises not to throw, and this
    // runs *after* the money has moved — so an exception escaping here would
    // turn a payment that succeeded into a `500` for the browser. The guard is
    // cheap and the failure it covers is the expensive one.
    //
    // Recording follows the same rule and is why `note` returns `void`: this is
    // the last place in the server that may spend anything, and a record must
    // never be able to cost it.
    try {
      const kept = await reports.keep(order, read.report);
      if (kept.outcome === 'ok') {
        recorder?.note(deliveryKept(order));
        return { outcome: 'kept' };
      }
      recorder?.note(deliveryNotKept(order, kept.reason));
      return { outcome: 'not-kept' };
    } catch {
      recorder?.note(deliveryNotKept(order, 'the report store failed'));
      return { outcome: 'not-kept' };
    }
  };
}

/**
 * Build the paying side, and the two services it needs listening.
 *
 * Both get an ephemeral port: nothing outside this process addresses them, and
 * a fixed port would be one more thing to clash.
 */
export async function createPaying(
  settings: Settings,
  chain: ChainClient,
  badges: BadgeCheck,
  registry: RegistryClient,
  recorder?: Recorder,
): Promise<{
  readonly payments: PaymentService;
  /**
   * The store the bought reports go into.
   *
   * Handed back rather than kept private because the delivery side serves out
   * of the very same store this side writes into — **one instance, so there is
   * no chance of two directories disagreeing about what was bought.**
   */
  readonly reports: ReportStore;
  /**
   * The one queue in front of everything the fee-paying account signs.
   *
   * Handed back for the same reason the report store is: **one instance, so
   * there is no chance of two queues serialising nothing.** The facilitator
   * below already has it; the anchor writer needs the very same one, because
   * two transactions signed at once from this account would claim the same
   * nonce and a payment must never be the one that loses.
   */
  readonly signingQueue: SigningQueue;
  readonly close: () => Promise<void>;
}> {
  const reports = createReportStore();

  // Created here, beside the account whose signing it protects, and before the
  // facilitator that is its first caller.
  const signingQueue = createSigningQueue();

  // The library opens its own gRPC connection from this config, so the node is
  // described rather than handed over.
  const grpc = {
    host: settings.nodeAddress,
    port: settings.nodePort,
    useTls: true,
    network: CONCORDIUM_TESTNET_CAIP2,
  } as const;

  // The facilitator holds the fee-paying key. It never holds EUDemo.
  //
  // On a fixed port now, where it used to take an ephemeral one. The merchant
  // moved into its own process and asks a facilitator what it supports before
  // it will serve anything, so this address has to be one the agent can be
  // configured with. It is still started here, inside the server, because
  // splitting it out would put a Concordium signing key in a third process.
  const facilitator = await listenFacilitator(
    createFacilitatorServer(
      toConcordiumFacilitatorSigner(
        settings.facilitatorAccount,
        buildBasicAccountSigner(settings.facilitatorSigningKey),
        grpc,
      ),
      signingQueue,
    ),
    settings.facilitatorPort,
  );

  // The payer holds the player's key. The browser holds none, which is why
  // this lives here rather than there.
  const payer = createPayerClient(
    { account: settings.playerAccount, signingKey: settings.playerSigningKey },
    { capAtomic: settings.paymentCapAtomic },
    { grpcUrl: `${settings.nodeAddress}:${String(settings.nodePort)}` },
  );

  const payments = createPaymentService({
    badges,
    payees: createPayeeLookup(registry),
    chain,
    ledger: createLedger(LEDGER_PATH),
    buy: async (order) => {
      // The agent is a long-lived service this server does not start and does
      // not own. It states its own price in the `402`, so the payee and price
      // established here are no longer passed to a merchant, and this adapter
      // takes the order alone. Nothing re-checks them against the agent's
      // demand either: the guards that hold are the server-side ones in
      // `payment.ts`, which takes the payee from the registry and checks the
      // price against the catalogue, the cap and the balance before anything
      // is signed, plus the payer's own spend controls, which enforce the
      // network, the asset and a maximum amount per payment.
      const bought = await buy(payer, reportUrlFor(settings.agentUrl, order));

      switch (bought.outcome) {
        case 'paid':
          // The answer travels on rather than being dropped here, which is
          // what it used to be. The report has already been paid for by this
          // line; discarding it would mean buying it again to deliver it.
          return {
            outcome: 'submitted',
            transaction: bought.transaction,
            report: bought.body,
          } as const;
        case 'pending':
          // Signed and sent, and nothing settled. Passed through as pending
          // rather than flattened into a refusal: a refusal would let this
          // order be paid for a second time.
          return {
            outcome: 'pending',
            transaction: bought.transaction,
            reason: bought.reason,
          } as const;
        case 'refused':
          return { outcome: 'refused', reason: bought.reason } as const;
      }
    },
    keepReport: createKeepReport(reports, recorder),
    settings: {
      playerAccount: settings.playerAccount,
      paymentCapAtomic: settings.paymentCapAtomic,
    },
    priceAtomic: MARKET_DATA_REPORT_ATOMIC,
  });

  return {
    payments,
    reports,
    signingQueue,
    close: async () => {
      await facilitator.close();
    },
  };
}
