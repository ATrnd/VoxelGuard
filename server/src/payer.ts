/**
 * The payer: the party that holds the player's key and signs.
 *
 * Its own module, reaching the merchant over HTTP. It asks for the resource,
 * is answered `402` with the requirements, signs against those requirements,
 * and asks again carrying the payment signature.
 *
 * **EUDemo is named in `spendControls.allowedAssets`, with a cap.** By default
 * `@x402/core` allows only assets `findDefaultAsset` recognises — USDR alone,
 * on Concordium — so an unnamed EUDemo demand is filtered out before anything
 * is signed. `spendControls: false` is never used here: it would disable asset
 * checking *and* every cap at once, which is the opposite of what moving real
 * money calls for.
 *
 * This is the client-side guard, against a merchant demanding too much. It is
 * not a substitute for the server-side cap in `payment.ts`, which guards
 * against our own code computing a wrong price — the same process states the
 * demand there, so spend controls cannot see it.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md.
 */

import { AccountAddress, buildBasicAccountSigner } from '@concordium/web-sdk';
import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/client';
import { x402Client } from '@x402/core/client';
import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from '@x402/core/http';
import type { PaymentPayload, PaymentRequired } from '@x402/core/types';
import type {
  PaymentRequiredHeader,
  PaymentResponseHeader,
  PaymentSignatureHeader,
} from '@voxel-guard/shared-types';

import { EUDEMO_ASSET } from './price.js';

/**
 * The three protocol headers, named once.
 *
 * `@x402/core` ships encoders for their *values* but exports no constant for
 * their *names*, so these are ours — and they are **measured against the
 * library's own resource server** in `agent/src/round-trip.test.ts`, not
 * guessed.
 *
 * That measurement already earned its keep: this file first said `X-PAYMENT`,
 * copied from the library's v1 compatibility path, and the real server reads
 * `payment-signature`. A wrong name here is indistinguishable from sending no
 * payment at all, so the merchant would have answered `402` forever instead of
 * failing — the silent loop a round-trip check exists to catch.
 *
 * The annotations are what keep that measurement honest now the merchant lives
 * in another process: the literal types come from the shared vocabulary, so the
 * payer here and the merchant there cannot drift apart without a type error.
 */
export const PAYMENT_SIGNATURE_HEADER: PaymentSignatureHeader = 'PAYMENT-SIGNATURE';
export const PAYMENT_REQUIRED_HEADER: PaymentRequiredHeader = 'PAYMENT-REQUIRED';
export const PAYMENT_RESPONSE_HEADER: PaymentResponseHeader = 'PAYMENT-RESPONSE';

/** What the payer needs in order to sign. */
export type PayerIdentity = {
  /** The account the EUDemo leaves. */
  readonly account: string;
  /** Its signing key, 64 hex characters. **Secret.** */
  readonly signingKey: string;
};

/** What the payer refuses to exceed, in EUDemo's smallest unit. */
export type PayerLimits = {
  readonly capAtomic: string;
};

/** What a payment attempt produced, as a value. */
export type PaidResponse =
  | {
      readonly outcome: 'paid';
      /** The transaction the merchant reported settling with. */
      readonly transaction: string;
      readonly body: unknown;
    }
  | { readonly outcome: 'refused'; readonly reason: string };

/** Short, written by us. Never a library message, which can carry an address. */
const REASONS = {
  noDemand: 'the merchant did not demand a payment',
  refusedDemand: 'the payment demand was refused before anything was signed',
  notSettled: 'the merchant did not report a settled payment',
  // Names the agent, because since the merchant moved out of this process this
  // is overwhelmingly "the agent is not running" — and that is something a
  // person can act on, where "the merchant could not be reached" left them
  // guessing which of three services to look at.
  unreachable: 'the merchant agent could not be reached — check that it is running',
} as const;

/**
 * A client that will pay EUDemo, up to a cap, and nothing else.
 *
 * `grpcUrl` is passed through to the scheme, which needs a node to read the
 * payer's nonce and build the transaction. Signing itself is local, which is
 * why a test can exercise the whole round trip without a node.
 */
export function createPayerClient(
  identity: PayerIdentity,
  limits: PayerLimits,
  node: { readonly grpcUrl: string; readonly useTls?: boolean },
): x402Client {
  const scheme = new ExactConcordiumScheme(
    {
      accountAddress: AccountAddress.fromBase58(identity.account),
      signer: buildBasicAccountSigner(identity.signingKey),
    },
    { grpcUrl: node.grpcUrl, useTls: node.useTls ?? true },
  );

  return x402Client.fromConfig({
    schemes: [{ network: CONCORDIUM_TESTNET_CAIP2, client: scheme }],
    spendControls: {
      allowedAssets: [
        {
          network: CONCORDIUM_TESTNET_CAIP2,
          asset: EUDEMO_ASSET,
          // Atomic units, not '$1'. The cap is the configured one, so a
          // merchant cannot talk the payer above what was allowed.
          maxAmountPerPayment: limits.capAtomic,
        },
      ],
    },
  });
}

/**
 * Buy a resource: ask, get `402`, sign, ask again.
 *
 * A real HTTP round trip both times. `fetch` is injectable so a test can run
 * it over a real socket against a real merchant, which is the only way a
 * header that never arrives gets caught.
 */
export async function buy(
  client: x402Client,
  resourceUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<PaidResponse> {
  let unpaid: Response;
  try {
    unpaid = await fetcher(resourceUrl);
  } catch {
    return { outcome: 'refused', reason: REASONS.unreachable };
  }

  // Anything other than a payment demand means there was nothing to pay for.
  if (unpaid.status !== 402) {
    return { outcome: 'refused', reason: REASONS.noDemand };
  }

  // The requirements travel in a header, not the body — the body carries only
  // a short error. Reading the body would have found nothing to pay against.
  const demanded = unpaid.headers.get(PAYMENT_REQUIRED_HEADER);
  if (demanded === null) {
    return { outcome: 'refused', reason: REASONS.noDemand };
  }

  let demand: PaymentRequired;
  try {
    demand = decodePaymentRequiredHeader(demanded);
  } catch {
    return { outcome: 'refused', reason: REASONS.noDemand };
  }

  let payload: PaymentPayload;
  try {
    // Where the spend controls apply. A demand naming an asset nobody allowed,
    // or exceeding the cap, is refused here — before a signature exists.
    payload = await client.createPaymentPayload(demand);
  } catch {
    return { outcome: 'refused', reason: REASONS.refusedDemand };
  }

  let paid: Response;
  try {
    paid = await fetcher(resourceUrl, {
      headers: { [PAYMENT_SIGNATURE_HEADER]: encodePaymentSignatureHeader(payload) },
    });
  } catch {
    return { outcome: 'refused', reason: REASONS.unreachable };
  }

  if (!paid.ok) {
    return { outcome: 'refused', reason: REASONS.notSettled };
  }

  const reported = paid.headers.get(PAYMENT_RESPONSE_HEADER);
  const transaction =
    reported === null ? '' : (decodePaymentResponseHeader(reported).transaction ?? '');
  if (transaction === '') {
    // Answered, but with no transaction to confirm against the chain. Not a
    // payment this server will call paid.
    return { outcome: 'refused', reason: REASONS.notSettled };
  }

  return { outcome: 'paid', transaction, body: await paid.json() };
}
