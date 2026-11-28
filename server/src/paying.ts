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
import { createLedger } from './ledger.js';
import { createMerchantServer, RESOURCE_PATH } from './merchant.js';
import { createPayeeLookup } from './payee.js';
import { buy, createPayerClient } from './payer.js';
import { createPaymentService, type PaymentService } from './payment.js';
import { MARKET_DATA_REPORT_ATOMIC, type Price } from './price.js';
import type { RegistryClient } from './registry.js';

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
): Promise<{ readonly payments: PaymentService; readonly close: () => Promise<void> }> {
  // The library opens its own gRPC connection from this config, so the node is
  // described rather than handed over.
  const grpc = {
    host: settings.nodeAddress,
    port: settings.nodePort,
    useTls: true,
    network: CONCORDIUM_TESTNET_CAIP2,
  } as const;

  // The facilitator holds the fee-paying key. It never holds EUDemo.
  const facilitator = await listenFacilitator(
    createFacilitatorServer(
      toConcordiumFacilitatorSigner(
        settings.facilitatorAccount,
        buildBasicAccountSigner(settings.facilitatorSigningKey),
        grpc,
      ),
    ),
    0,
  );

  // The payer holds the player's key. The browser holds none, which is why
  // this lives here rather than there.
  const payer = createPayerClient(
    { account: settings.playerAccount, signingKey: settings.playerSigningKey },
    { capAtomic: settings.paymentCapAtomic },
    { grpcUrl: `${settings.nodeAddress}:${String(settings.nodePort)}` },
  );

  const merchants: Array<() => Promise<void>> = [];

  const payments = createPaymentService({
    badges,
    payees: createPayeeLookup(registry),
    chain,
    ledger: createLedger(LEDGER_PATH),
    buy: async (payee: string, price: Price) => {
      // A merchant per payment, because `payTo` is the agent being paid.
      const merchant = await listenFacilitator(
        await createMerchantServer({ payTo: payee, price, facilitatorUrl: facilitator.url }),
        0,
      );
      merchants.push(merchant.close);

      const bought = await buy(payer, `${merchant.url}${RESOURCE_PATH}`);
      await merchant.close();

      return bought.outcome === 'paid'
        ? ({ outcome: 'submitted', transaction: bought.transaction } as const)
        : ({ outcome: 'refused', reason: bought.reason } as const);
    },
    settings: {
      playerAccount: settings.playerAccount,
      paymentCapAtomic: settings.paymentCapAtomic,
    },
    priceAtomic: MARKET_DATA_REPORT_ATOMIC,
  });

  return {
    payments,
    close: async () => {
      for (const close of merchants.splice(0)) {
        await close();
      }
      await facilitator.close();
    },
  };
}
