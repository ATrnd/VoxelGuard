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

/**
 * What a payment attempt produced, as a value.
 *
 * **Three outcomes, and the signature is what divides them.** `refused` is
 * reserved for answers received before anything was signed; every outcome
 * after the signature went out is either `paid` or `pending`. See `buy`.
 */
export type PaidResponse =
  | {
      readonly outcome: 'paid';
      /** The transaction the merchant reported settling with. */
      readonly transaction: string;
      readonly body: unknown;
    }
  | {
      readonly outcome: 'pending';
      /**
       * The transaction, when the merchant reported one, and `null` when it
       * did not.
       *
       * Recoverable more often than it looks: the agent attaches the
       * settlement headers to its own refusal, so a purchase that was paid for
       * and then declined still names the transaction it was paid with — which
       * is what lets the chain settle the question later.
       */
      readonly transaction: string | null;
      readonly reason: string;
    }
  | { readonly outcome: 'refused'; readonly reason: string };

/** Short, written by us. Never a library message, which can carry an address. */
const REASONS = {
  noDemand: 'the merchant did not demand a payment',
  refusedDemand: 'the payment demand was refused before anything was signed',
  // Names the agent, because since the merchant moved out of this process this
  // is overwhelmingly "the agent is not running" — and that is something a
  // person can act on, where "the merchant could not be reached" left them
  // guessing which of three services to look at.
  unreachable: 'the merchant agent could not be reached — check that it is running',

  // Below here the signature has been sent, so none of these may be a refusal:
  // the value may have moved, and only the chain can say.
  noAnswer: 'the payment was sent and no answer came back, so whether it moved is not known',
  notHandedOver: 'the payment was sent and the merchant did not hand over what was paid for',
  noTransaction: 'the payment was sent and the merchant reported no transaction to confirm it',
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
 * Read the transaction out of a settlement header, or `null` if there is none.
 *
 * Read from any answer, not only a successful one, because the agent attaches
 * the settlement headers to its own refusal — so this is what turns "paid and
 * then declined" into a pending the chain can resolve rather than a dead end.
 */
function transactionReported(answer: Response): string | null {
  const reported = answer.headers.get(PAYMENT_RESPONSE_HEADER);
  if (reported === null) {
    return null;
  }

  let transaction: string | undefined;
  try {
    transaction = decodePaymentResponseHeader(reported).transaction;
  } catch {
    // An undecodable header is no transaction. It is never an error here: the
    // caller is deciding what to do about money, not parsing.
    return null;
  }

  return transaction === undefined || transaction === '' ? null : transaction;
}

/**
 * Buy a resource: ask, get `402`, sign, ask again.
 *
 * A real HTTP round trip both times. `fetch` is injectable so a test can run
 * it over a real socket against a real merchant, which is the only way a
 * header that never arrives gets caught.
 *
 * **The second `fetcher` call is the dividing line.** Everything before it can
 * be refused, because no signature exists yet and another attempt is safe.
 * Everything from it onwards is pending at worst, never refused: `refused`
 * means "never submitted at all" to the ledger, which is the one stage an
 * order may be attempted again from, so refusing an answer that arrived after
 * the signature went out is how an order gets paid for twice. The agent
 * settles *before* it delivers, so that answer really can be a `503` for money
 * that has already moved.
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
    // The signature went out and nothing came back. The merchant may have
    // received it, settled it, and failed on the way to answering — so this is
    // the one unreachable that is not a refusal.
    return { outcome: 'pending', transaction: null, reason: REASONS.noAnswer };
  }

  const transaction = transactionReported(paid);

  if (!paid.ok) {
    // Settled and then declined is exactly this: the agent checks the chain
    // after the money has moved and answers `503` with the settlement headers
    // still attached, so the transaction usually survives to be resolved.
    return { outcome: 'pending', transaction, reason: REASONS.notHandedOver };
  }

  if (transaction === null) {
    // Answered, with nothing to confirm against the chain. Not paid — and not
    // refused either, because the signature is already out.
    return { outcome: 'pending', transaction: null, reason: REASONS.noTransaction };
  }

  let body: unknown;
  try {
    body = await paid.json();
  } catch {
    // Answered `200` with a settled transaction and a body that is not the
    // resource. The money moved, so the chain decides; what is certain is that
    // nothing was handed over.
    return { outcome: 'pending', transaction, reason: REASONS.notHandedOver };
  }

  return { outcome: 'paid', transaction, body };
}
