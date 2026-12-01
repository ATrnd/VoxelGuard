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
 * 6. **Pay**, over HTTP, through the payer and the merchant. A refusal from
 *    here means nothing was signed; anything that goes wrong after the
 *    signature went out is pending, never refused.
 * 7. **Keep what was bought.** Failing to keep it cannot turn a payment that
 *    moved money into a failure.
 * 8. **Confirm against the chain**, ignoring what the facilitator claims.
 *
 * Every step answers with a value. Nothing here throws for an expected
 * condition, and "could not confirm" is never reported as a failure.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md.
 */

import type { PaymentOutcome, PaymentRequest } from '@voxel-guard/shared-types';

import type { BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import {
  awaitsResolution,
  blocksAnotherAttempt,
  type Ledger,
  type PaymentRecord,
} from './ledger.js';
import type { PayeeLookup } from './payee.js';
import { covers, EUDEMO_ASSET, eudemoAtomic, exceeds, type Price } from './price.js';

/** What paying needs in order to decide. Each one is a seam a test can fill. */
export type PaymentParts = {
  readonly badges: BadgeCheck;
  readonly payees: PayeeLookup;
  readonly chain: ChainClient;
  readonly ledger: Ledger;
  /**
   * Hand the money over; answers with the transaction or a reason.
   *
   * **The order travels with it.** The agent sells a report *for an order* and
   * refuses a paid request that names none — so the order is not bookkeeping
   * here, it is part of what is being bought. It is passed rather than being
   * derived on the far side because this server is the only party that knows
   * what the player's order is called.
   *
   * **A refusal here means nothing was signed.** Anything that goes wrong
   * after the signature has been sent arrives as `pending` instead, because
   * `refused` is the one stage an order may be attempted again from and the
   * value may already have moved. The `report` on a successful purchase is
   * what the merchant handed over for the money — kept, because buying it
   * again costs money.
   */
  readonly buy: (
    order: string,
    payee: string,
    price: Price,
  ) => Promise<
    | {
        readonly outcome: 'submitted';
        readonly transaction: string;
        readonly report: unknown;
      }
    | {
        readonly outcome: 'pending';
        readonly transaction: string | null;
        readonly reason: string;
      }
    | { readonly outcome: 'refused'; readonly reason: string }
  >;
  /**
   * Keep what a purchase handed over, against the order that paid for it.
   *
   * Answers whether it was kept. A purchase that cannot be kept is still a
   * purchase — see `pay`.
   */
  readonly keepReport: (
    order: string,
    answer: unknown,
  ) => Promise<{ readonly outcome: 'kept' } | { readonly outcome: 'not-kept' }>;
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
  nothingRecorded: 'no payment has been made for this order',
  recordUnreadable: 'what was recorded about this payment could not be read',
  /**
   * Written down, never confirmed submitted.
   *
   * The conservative reading, and the reason `unknown` exists: the process may
   * have died after submitting, so this must not claim either that the money
   * moved or that it did not.
   */
  neverSubmitted:
    'the payment was recorded but never confirmed submitted, so whether it moved is not known',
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

/**
 * What one record says, asking the chain only when the record is not final.
 *
 * Exported for its own tests: the mapping from a record to an answer is the
 * whole of this behaviour, and it is worth exercising without a ledger or a
 * chain behind it.
 */
export async function outcomeForRecord(
  chain: ChainClient,
  record: PaymentRecord,
): Promise<PaymentOutcome> {
  switch (record.stage) {
    case 'settled':
      // Final. Answered from the record, so repeated asking is free and the
      // chain is not troubled for something it already told us.
      return { outcome: 'paid', transaction: record.transaction ?? '' };
    case 'rejected':
      return { outcome: 'failed', reason: record.reason ?? REASONS.rejected };
    case 'refused':
      return { outcome: 'refused', reason: record.reason ?? REASONS.alreadyAttempted };
    case 'submitted':
    case 'pending-unknown': {
      const transaction = record.transaction ?? '';
      if (transaction === '') {
        // Submitted according to the record, but with no transaction to ask
        // about. Nothing can be said, and nothing is submitted to find out.
        return { outcome: 'unknown', reason: REASONS.neverSubmitted };
      }
      // One look, not five: a person is waiting on a control, and an honest
      // "still pending" beats a long pause.
      return confirm(chain, transaction, 1);
    }
    case 'recorded':
      return { outcome: 'unknown', reason: REASONS.neverSubmitted };
  }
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
    case 'unknown':
      // Nothing was established, so nothing is written: the record stays as it
      // was rather than being overwritten with "we do not know", which would
      // lose the stage that said how far the payment got.
      return { order, stage: 'recorded', amount, payee, reason: outcome.reason };
  }
}

/** Whether an outcome settled the question, and so is worth recording. */
function resolvesIt(outcome: PaymentOutcome): boolean {
  return outcome.outcome === 'paid' || outcome.outcome === 'failed';
}

export type PaymentService = {
  readonly pay: (request: PaymentRequest) => Promise<PaymentOutcome>;
  /**
   * What is known about an order's payment, without paying for it.
   *
   * Answers from the record when the record is final, and from the chain when
   * it is not — writing back whatever the chain settled, so the next ask needs
   * no second look. **It never submits anything**, which is what makes it safe
   * to call as often as somebody presses a control.
   */
  readonly statusOf: (order: string) => Promise<PaymentOutcome>;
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
      const bought = await parts.buy(request.order, payee.account, asked.price);
      if (bought.outcome === 'refused') {
        await ledger.write(
          recordFor(request.order, asked.price.amount, payee.account, refuse(bought.reason)),
        );
        return refuse(bought.reason);
      }

      // Signed and sent, and the answer settled nothing. Never a refusal: the
      // value may have moved, so this is recorded as pending and left for the
      // chain to resolve. A pending with no transaction cannot be resolved and
      // so leaves the order stuck, which is the point — a stuck order beats
      // paying for it twice.
      if (bought.outcome === 'pending') {
        const unresolved: PaymentOutcome = {
          outcome: 'pending',
          transaction: bought.transaction ?? '',
          reason: bought.reason,
        };
        await ledger.write(recordFor(request.order, asked.price.amount, payee.account, unresolved));
        return unresolved;
      }

      await ledger.write({
        order: request.order,
        stage: 'submitted',
        amount: asked.price.amount,
        payee: payee.account,
        transaction: bought.transaction,
      });

      // 7. Keep what was bought, before the browser is answered.
      //
      // **Its failure cannot change the payment's outcome.** The money has
      // already moved, so reporting a failure because a file would not open
      // would be a claim about money made on the strength of a disk — the same
      // mistake the ledger refuses to make in the other direction. The loss
      // surfaces where it belongs: the delivery for this order fails, saying
      // the report was not kept rather than that nothing was bought.
      await parts.keepReport(request.order, bought.report);

      // 8. Ask the chain, not the facilitator.
      const outcome = await confirm(chain, bought.transaction);
      await ledger.write(recordFor(request.order, asked.price.amount, payee.account, outcome));
      return outcome;
    },

    statusOf: async (order: string): Promise<PaymentOutcome> => {
      const existing = await ledger.find(order);
      if (existing.outcome !== 'ok') {
        // Unreadable is not "nobody paid for it": that would be a claim about
        // money, made because a file would not open.
        return { outcome: 'unknown', reason: REASONS.recordUnreadable };
      }
      if (existing.value === null) {
        return { outcome: 'unknown', reason: REASONS.nothingRecorded };
      }

      const outcome = await outcomeForRecord(chain, existing.value);

      // Write back only when this ask actually settled something: the record
      // was waiting on the chain, and the chain answered either way.
      //
      // A request named "status" having an effect is surprising enough to
      // defend: without the write, every ask would read the chain again
      // forever. And both halves of the condition matter — gating on the
      // outcome alone rewrites an already-settled record on every ask, which
      // is how this first behaved.
      if (awaitsResolution(existing.value) && resolvesIt(outcome)) {
        const was = existing.value;
        await ledger.write(recordFor(was.order, was.amount, was.payee, outcome));
      }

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
