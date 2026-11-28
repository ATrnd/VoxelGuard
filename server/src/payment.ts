/**
 * Paying for an order: the decisions, in order, and what each one refuses.
 *
 * This is where the guards live, and the order is the rule rather than an
 * implementation detail:
 *
 * 1. **Already attempted?** The ledger decides. An order with a live record is
 *    refused without anything being submitted.
 * 2. **Is the agent legit, *now*?** The registry is asked again. A verdict the
 *    browser reached earlier never moves money, and `/pay` is reachable without
 *    the browser, so the `LegitAgent` type in `web` constrains nothing here.
 * 3. **Where does it want to be paid?** The registry again, for the agent's own
 *    payment wallet. Never the request, never the owner account.
 * 4. **Is the amount right, within the cap, and covered?** The server's price
 *    is authoritative; a disagreeing browser is refused loudly. The cap and the
 *    balance are checked *before anything is signed*, so a refusal costs no
 *    fee.
 * 5. **Write it down.** Before submitting, never after.
 * 6. **Pay**, over HTTP, through the payer and the merchant.
 * 7. **Confirm against the chain**, ignoring what the facilitator claims.
 *
 * Every step answers with a value. Nothing here throws for an expected
 * condition, and "could not confirm" is never reported as a failure.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md.
 */

import type { PaymentOutcome, PaymentRequest } from '@voxel-guard/shared-types';

import type { BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import { blocksAnotherAttempt, type Ledger, type PaymentRecord } from './ledger.js';
import type { PayeeLookup } from './payee.js';
import { covers, EUDEMO_ASSET, eudemoAtomic, exceeds, type Price } from './price.js';

/** What paying needs in order to decide. Each one is a seam a test can fill. */
export type PaymentParts = {
  readonly badges: BadgeCheck;
  readonly payees: PayeeLookup;
  readonly chain: ChainClient;
  readonly ledger: Ledger;
  /** Hand the money over; answers with the transaction or a reason. */
  readonly buy: (
    payee: string,
    price: Price,
  ) => Promise<
    | { readonly outcome: 'submitted'; readonly transaction: string }
    | { readonly outcome: 'refused'; readonly reason: string }
  >;
  readonly settings: {
    /** The account the EUDemo leaves. Read for its balance, never printed. */
    readonly playerAccount: string;
    /** The most one payment may move, in the smallest unit. */
    readonly paymentCapAtomic: string;
  };
  /** What the server charges for the one service, in the smallest unit. */
  readonly priceAtomic: string;
};

/** How many times the chain is asked before a payment is left pending. */
export const CONFIRMATION_ATTEMPTS = 5;

/**
 * Short, written by us.
 *
 * None is built from a setting's value, a library message or an address. The
 * cap's reason names the cap without saying what it is, matching `config.ts`.
 */
const REASONS = {
  alreadyAttempted: 'this order has already been paid for, or a payment for it is in flight',
  ledgerUnreadable: 'the payment record could not be read, so paying again is not safe',
  ledgerUnwritable: 'the payment could not be recorded, so nothing was submitted',
  notLegit: 'the agent did not verify as legit at the time of paying',
  cannotVerify: 'the agent could not be verified at the time of paying',
  noPayee: 'the agent has no payment wallet, so there is nowhere to pay it',
  payeeUnknown: 'where to pay the agent could not be established',
  wrongAmount: "the amount asked for does not match this server's price",
  malformedAmount: 'the amount asked for is not a whole number of the smallest unit',
  overCap: 'the amount asked for is above the limit for one payment',
  tooPoor: 'the paying account does not hold enough EUDemo',
  balanceUnknown: 'the paying account’s balance could not be read',
  rejected: 'the chain rejected the transaction',
  unconfirmed: 'the payment was submitted but not confirmed in time',
} as const;

/** A refusal: nothing was signed, nothing was submitted. */
function refuse(reason: string): PaymentOutcome {
  return { outcome: 'refused', reason };
}

/**
 * Confirm a submitted transaction against the chain.
 *
 * Bounded: a fixed number of looks, each under the chain client's own
 * deadline. No loop that can repeat without a bound, so this returns in finite
 * time even when every answer is inconclusive.
 */
export async function confirm(
  chain: ChainClient,
  transaction: string,
  attempts: number = CONFIRMATION_ATTEMPTS,
): Promise<PaymentOutcome> {
  let last: string = REASONS.unconfirmed;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const settlement = await chain.settlement(transaction);

    if (settlement.outcome === 'settled') {
      return { outcome: 'paid', transaction };
    }
    if (settlement.outcome === 'not-settled') {
      // The chain's own rejection. This is the only kind of failure a
      // submitted payment can be.
      return { outcome: 'failed', reason: REASONS.rejected };
    }
    last = settlement.reason;
  }

  // Submitted, not confirmed. Pending and unknown — never failed, because the
  // money may well have moved.
  return { outcome: 'pending', transaction, reason: last };
}

/** The record to write for an outcome that has been reached. */
function recordFor(
  order: string,
  amount: string,
  payee: string,
  outcome: PaymentOutcome,
): PaymentRecord {
  switch (outcome.outcome) {
    case 'paid':
      return { order, stage: 'settled', amount, payee, transaction: outcome.transaction };
    case 'pending':
      return {
        order,
        stage: 'pending-unknown',
        amount,
        payee,
        transaction: outcome.transaction,
        reason: outcome.reason,
      };
    case 'failed':
      return { order, stage: 'rejected', amount, payee, reason: outcome.reason };
    case 'refused':
      return { order, stage: 'refused', amount, payee, reason: outcome.reason };
  }
}

export type PaymentService = {
  readonly pay: (request: PaymentRequest) => Promise<PaymentOutcome>;
  /** Settle what a previous run left unresolved, by reading the chain. */
  readonly resolveOutstanding: () => Promise<readonly PaymentOutcome[]>;
};

export function createPaymentService(parts: PaymentParts): PaymentService {
  const { badges, chain, ledger, settings } = parts;

  return {
    pay: async (request: PaymentRequest): Promise<PaymentOutcome> => {
      // 1. Has this order been attempted already?
      const existing = await ledger.find(request.order);
      if (existing.outcome !== 'ok') {
        // Unreadable is not "no record". Paying again could pay twice.
        return refuse(REASONS.ledgerUnreadable);
      }
      if (existing.value !== null && blocksAnotherAttempt(existing.value)) {
        return refuse(REASONS.alreadyAttempted);
      }

      // 2. Is the agent legit now? Asked again, whatever anyone decided before.
      const established = await badges.establish(request.claimedToken);
      if (established.result.outcome === 'unavailable') {
        // Distinguishable from an agent that was asked about and found wanting.
        return refuse(REASONS.cannotVerify);
      }
      if (established.result.outcome !== 'passed' || established.tokenId === null) {
        return refuse(REASONS.notLegit);
      }

      // 3. Where does the agent want to be paid?
      const payee = await parts.payees.find(established.tokenId);
      if (payee.outcome === 'unavailable') {
        return refuse(REASONS.payeeUnknown);
      }
      if (payee.outcome === 'no-wallet') {
        return refuse(REASONS.noPayee);
      }

      // 4. The amount: ours, matching theirs, within the cap, and covered.
      const asked = eudemoAtomic(request.amountAtomic);
      if (asked.outcome !== 'ok') {
        return refuse(REASONS.malformedAmount);
      }
      if (asked.price.amount !== parts.priceAtomic) {
        // The server is the merchant, so its price wins — and a browser
        // showing a different one is a fault worth saying out loud.
        return refuse(REASONS.wrongAmount);
      }
      if (exceeds(asked.price.amount, settings.paymentCapAtomic)) {
        return refuse(REASONS.overCap);
      }

      const held = await chain.holding(settings.playerAccount, EUDEMO_ASSET);
      if (held.outcome !== 'holds') {
        return refuse(REASONS.balanceUnknown);
      }
      if (!covers(held.atomic, asked.price.amount)) {
        return refuse(REASONS.tooPoor);
      }

      // 5. Write it down, before anything is submitted.
      const recorded = await ledger.write({
        order: request.order,
        stage: 'recorded',
        amount: asked.price.amount,
        payee: payee.account,
      });
      if (recorded.outcome !== 'ok') {
        // Nothing may be submitted that cannot be recorded: a payment nobody
        // wrote down is one nothing can resolve.
        return refuse(REASONS.ledgerUnwritable);
      }

      // 6. Pay.
      const bought = await parts.buy(payee.account, asked.price);
      if (bought.outcome === 'refused') {
        await ledger.write(
          recordFor(request.order, asked.price.amount, payee.account, refuse(bought.reason)),
        );
        return refuse(bought.reason);
      }

      await ledger.write({
        order: request.order,
        stage: 'submitted',
        amount: asked.price.amount,
        payee: payee.account,
        transaction: bought.transaction,
      });

      // 7. Ask the chain, not the facilitator.
      const outcome = await confirm(chain, bought.transaction);
      await ledger.write(recordFor(request.order, asked.price.amount, payee.account, outcome));
      return outcome;
    },

    resolveOutstanding: async (): Promise<readonly PaymentOutcome[]> => {
      const outstanding = await ledger.unresolved();
      if (outstanding.outcome !== 'ok') {
        return [];
      }

      const resolved: PaymentOutcome[] = [];
      for (const record of outstanding.value) {
        const transaction = record.transaction ?? '';
        if (transaction === '') {
          // Recorded but never submitted, or submitted without a hash being
          // written. Nothing to ask the chain about, and nothing is submitted
          // to find out — that would risk paying twice.
          continue;
        }
        // One look each: this runs at startup, and a payment that is still
        // pending stays pending rather than holding the server up.
        const outcome = await confirm(chain, transaction, 1);
        await ledger.write(recordFor(record.order, record.amount, record.payee, outcome));
        resolved.push(outcome);
      }
      return resolved;
    },
  };
}
