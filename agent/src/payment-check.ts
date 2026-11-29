/**
 * Whether the agent was paid — established from the chain, not from the asker.
 *
 * Three things must hold, and all three are read rather than received: the
 * transaction is **final**, its EUDemo transfer went **to the agent's own
 * wallet**, and the amount was **at least the price**.
 *
 * **The request may carry no assertion about the outcome.** Same discipline as
 * the server's `/verify` and `/pay`, and for the same reason: an endpoint that
 * can be told its own answer has no value. What a caller may say is which order
 * and which transaction; everything that decides the answer comes from the
 * chain and from the registry. {@link checkPayment} has no parameter an
 * outcome, a price, an amount, an asset, an account or a key could arrive
 * through — which is what makes that structural rather than remembered.
 *
 * _Alternative considered:_ trusting the server's `/payment-status`. Rejected,
 * and not narrowly. The whole point of the agent being a separate party is that
 * it does not take the counterparty's word for whether it was paid — and it
 * would be circular, because the server is the payer.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import type { Price } from '@voxel-guard/shared-types';

import type { ChainReader } from './chain.js';
import type { OwnWalletLookup } from './own-wallet.js';
import { covers, isAtomicAmount } from './price.js';

/**
 * Whether the agent may part with a report.
 *
 * `paid` is the only outcome that releases anything. The other two are kept
 * apart on purpose: **`unpaid` asserts that the chain accounted for this
 * transaction and it did not pay us**, while `could-not-check` asserts
 * nothing at all. Collapsing them would mean a node outage reading as a
 * refusal to deliver something already paid for.
 */
export type Purchase = {
  /** The transaction that paid, as the caller named it and the chain confirmed. */
  readonly transaction: string;
  /** What actually arrived, in EUDemo's smallest unit, as text. */
  readonly amountAtomic: string;
  /** The block the chain finalized that transaction in. */
  readonly blockHash: string;
  /** The wallet it arrived at — the registry's answer, not a setting. */
  readonly wallet: string;
};

export type PaymentCheck =
  | {
      readonly outcome: 'paid';
      /**
       * What the agent established, for the report to state.
       *
       * Every field is a fact this module *read* — the amount from the chain's
       * transfer events, the block from the chain, the wallet from the
       * registry. None of it can be supplied by whoever asked, which is what
       * makes the report's "Your purchase" section trustworthy rather than a
       * restatement of the request.
       */
      readonly purchase: Purchase;
    }
  | { readonly outcome: 'unpaid'; readonly reason: string }
  | { readonly outcome: 'could-not-check'; readonly reason: string };

/** Short, written by us. None carries an address, an amount or a token. */
export const CHECK_REASONS = {
  notFound: 'the chain has no transfer to this agent for that transaction',
  wrongPayee: 'that payment went to another account',
  wrongAmount: 'that payment was for less than the price',
  wrongAsset: 'that payment was in another asset',
  noWallet: 'this agent has no payment wallet in the registry',
  walletUnknown: 'where this agent is paid could not be established',
  malformedAmount: 'the chain reported an amount that could not be read',
} as const;

/** What the check needs. Note what is absent: no outcome, and no account. */
export type PaymentCheckDeps = {
  /** Where the agent is paid, asked of the registry each time. */
  readonly wallet: OwnWalletLookup;
  /** The chain, behind a seam that never throws. */
  readonly chain: ChainReader;
  /** What the agent charges. Its own, never the caller's. */
  readonly price: Price;
};

/**
 * Establish that a transaction paid this agent at least its price.
 *
 * The only two things a caller supplies are the transaction to look at and
 * nothing else. Deliberately not an object: a parameter bag is where an
 * `outcome: 'paid'` field gets added one day and quietly believed.
 */
export async function checkPayment(
  deps: PaymentCheckDeps,
  transactionHash: string,
): Promise<PaymentCheck> {
  // Where we are paid comes first, and from the registry. A failure to
  // establish it blocks delivery rather than falling back to a guess — there is
  // no safe default for "which account counts as me".
  const wallet = await deps.wallet.find();
  if (wallet.outcome === 'no-wallet') {
    return { outcome: 'could-not-check', reason: CHECK_REASONS.noWallet };
  }
  if (wallet.outcome === 'unavailable') {
    // The registry's reason is not passed through: it describes the registry,
    // and what the caller needs to know is that the agent could not establish
    // its own wallet. The distinguishable part is the outcome.
    return { outcome: 'could-not-check', reason: CHECK_REASONS.walletUnknown };
  }

  const transfers = await deps.chain.transfers(transactionHash);
  if (transfers.outcome === 'could-not-read') {
    return { outcome: 'could-not-check', reason: transfers.reason };
  }
  if (transfers.outcome === 'not-final') {
    // Not final covers rejected, pending and absent. Only a chain-recorded
    // rejection truly means no value moved, and `chain.ts` has already named
    // which of the three this is — so the reason travels rather than being
    // flattened into "unpaid".
    return { outcome: 'unpaid', reason: transfers.reason };
  }

  const toUs = transfers.transfers.filter((transfer) => transfer.to === wallet.account);
  if (toUs.length === 0) {
    // Something was paid, but not to us — or nothing was paid at all. Both are
    // "this transaction did not pay this agent", which is the honest claim.
    return {
      outcome: 'unpaid',
      reason: transfers.transfers.length === 0 ? CHECK_REASONS.notFound : CHECK_REASONS.wrongPayee,
    };
  }

  const inOurAsset = toUs.filter((transfer) => transfer.tokenId === deps.price.asset);
  if (inOurAsset.length === 0) {
    return { outcome: 'unpaid', reason: CHECK_REASONS.wrongAsset };
  }

  // Checked before arithmetic: `BigInt` throws on anything it cannot parse, and
  // a throw while establishing a payment is how "could not check" becomes a
  // crash.
  if (!inOurAsset.every((transfer) => isAtomicAmount(transfer.amountAtomic))) {
    return { outcome: 'could-not-check', reason: CHECK_REASONS.malformedAmount };
  }

  // Summed, because one transaction may carry more than one transfer to the
  // same account, and the agent was paid the total. Compared as `bigint`.
  const total = inOurAsset.reduce(
    (running, transfer) => running + BigInt(transfer.amountAtomic),
    0n,
  );

  if (!covers(total.toString(), deps.price.amount)) {
    return { outcome: 'unpaid', reason: CHECK_REASONS.wrongAmount };
  }

  return {
    outcome: 'paid',
    purchase: {
      transaction: transactionHash,
      amountAtomic: total.toString(),
      blockHash: transfers.blockHash,
      wallet: wallet.account,
    },
  };
}
