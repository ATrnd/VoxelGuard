/**
 * Paying, and every way it must refuse.
 *
 * Each guard is driven in the failing direction, because a guard only tested
 * in the passing direction has not been tested. Two cases matter more than the
 * rest and are easy to get wrong:
 *
 * - **the write happens before the submission**, asserted by recording the
 *   order of the calls rather than only the end state;
 * - **"could not confirm" is not a failure**, so a payment that may have gone
 *   through is never reported as one.
 */

import type { PaymentOutcome, PaymentRequest } from '@voxel-guard/shared-types';
import type { RegistryTokenId, VerificationResult } from '@voxel-guard/shared-types';

import { describe, expect, it } from 'vitest';

import type { BadgeCheck, EstablishedBadge } from './badge-check.js';
import type { ChainClient, Holding, Settlement } from './chain.js';
import {
  awaitsResolution,
  type Ledger,
  type LedgerOutcome,
  type PaymentRecord,
  type PaymentStage,
} from './ledger.js';
import type { Payee, PayeeLookup } from './payee.js';
import { confirm, createPaymentService, outcomeForRecord, type PaymentParts } from './payment.js';
import { MARKET_DATA_REPORT_ATOMIC } from './price.js';

const PAYEE = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';
const PLAYER = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';
const TRANSACTION = 'a'.repeat(64);

const LEGIT_TOKEN_ID = '1309' as RegistryTokenId;
const VILLAIN_TOKEN_ID = '1484' as RegistryTokenId;

const LEGIT: VerificationResult = {
  outcome: 'passed',
  role: 'legit',
  tokenId: LEGIT_TOKEN_ID,
  checks: [],
  issues: [],
};

const REQUEST: PaymentRequest = {
  order: 'order-1',
  claimedToken: 'JyP9USAPxy4jtXQMrtKT9',
  amountAtomic: MARKET_DATA_REPORT_ATOMIC,
};

/** What the agent hands over for the money. Opaque to this module. */
const REPORT_ANSWER = {
  order: REQUEST.order,
  transaction: TRANSACTION,
  markdown: '# A market data report',
  json: '{"order":"order-1"}',
};

/** Everything that happened, in order, so write-before-submit is checkable. */
type Journal = string[];

function parts(
  overrides: Partial<PaymentParts> = {},
  journal: Journal = [],
): PaymentParts & { readonly journal: Journal; readonly records: PaymentRecord[] } {
  const records: PaymentRecord[] = [];

  const badges: BadgeCheck = {
    check: () => Promise.resolve(LEGIT),
    establish: (): Promise<EstablishedBadge> =>
      Promise.resolve({ result: LEGIT, tokenId: LEGIT_TOKEN_ID }),
  };

  const payees: PayeeLookup = {
    find: (): Promise<Payee> => Promise.resolve({ outcome: 'wallet', account: PAYEE }),
  };

  const chain: ChainClient = {
    check: () => Promise.resolve({ reachable: false, reason: 'not asked here' }),
    settlement: (): Promise<Settlement> => Promise.resolve({ outcome: 'settled' }),
    holding: (): Promise<Holding> => Promise.resolve({ outcome: 'holds', atomic: '100000000' }),
  };

  const ledger: Ledger = {
    find: (order: string): Promise<LedgerOutcome<PaymentRecord | null>> => {
      const latest = [...records].reverse().find((record) => record.order === order) ?? null;
      return Promise.resolve({ outcome: 'ok', value: latest });
    },
    write: (record: PaymentRecord): Promise<LedgerOutcome<void>> => {
      journal.push(`write:${record.stage}`);
      records.push(record);
      return Promise.resolve({ outcome: 'ok', value: undefined });
    },
    unresolved: () => Promise.resolve({ outcome: 'ok', value: records.filter(awaitsResolution) }),
  };

  return {
    badges,
    payees,
    chain,
    ledger,
    buy: () => {
      journal.push('submit');
      return Promise.resolve({
        outcome: 'submitted',
        transaction: TRANSACTION,
        report: REPORT_ANSWER,
      } as const);
    },
    keepReport: () => {
      journal.push('keep');
      return Promise.resolve({ outcome: 'kept' } as const);
    },
    settings: { playerAccount: PLAYER, paymentCapAtomic: '1000000' },
    priceAtomic: MARKET_DATA_REPORT_ATOMIC,
    journal,
    records,
    ...overrides,
  };
}

async function payWith(overrides: Partial<PaymentParts> = {}): Promise<PaymentOutcome> {
  return createPaymentService(parts(overrides)).pay(REQUEST);
}

describe('a payment that goes through', () => {
  it('is reported paid, carrying the transaction', async () => {
    await expect(payWith()).resolves.toEqual<PaymentOutcome>({
      outcome: 'paid',
      transaction: TRANSACTION,
    });
  });

  it('records the payment before submitting it', async () => {
    const journal: Journal = [];
    const built = parts({}, journal);

    await createPaymentService(built).pay(REQUEST);

    // The order is the assertion. Written after, a crash between submitting
    // and recording loses the payment entirely.
    expect(journal.indexOf('write:recorded')).toBeLessThan(journal.indexOf('submit'));
    expect(journal[0]).toBe('write:recorded');
  });

  it('leaves the ledger saying settled', async () => {
    const built = parts();

    await createPaymentService(built).pay(REQUEST);

    expect(built.records.at(-1)).toMatchObject({ stage: 'settled', transaction: TRANSACTION });
  });

  it('pays the wallet the registry gave, never the request', async () => {
    const built = parts();

    await createPaymentService(built).pay(REQUEST);

    expect(built.records.every((record) => record.payee === PAYEE)).toBe(true);
  });
});

describe('an order that was already attempted', () => {
  it.each(['recorded', 'submitted', 'settled', 'pending-unknown'] as const)(
    'is refused when a %s record exists, and submits nothing',
    async (stage: PaymentStage) => {
      const journal: Journal = [];
      const built = parts({}, journal);
      built.records.push({ order: REQUEST.order, stage, amount: '250000', payee: PAYEE });

      const outcome = await createPaymentService(built).pay(REQUEST);

      expect(outcome.outcome).toBe('refused');
      expect(journal).not.toContain('submit');
    },
  );

  it.each(['rejected', 'refused'] as const)(
    'is allowed again after a %s record',
    async (stage: PaymentStage) => {
      const built = parts();
      built.records.push({ order: REQUEST.order, stage, amount: '250000', payee: PAYEE });

      const outcome = await createPaymentService(built).pay(REQUEST);

      expect(outcome.outcome).toBe('paid');
    },
  );

  it('is refused when the ledger cannot be read at all', async () => {
    const journal: Journal = [];
    const built = parts({}, journal);
    const outcome = await createPaymentService({
      ...built,
      ledger: {
        ...built.ledger,
        find: () => Promise.resolve({ outcome: 'unavailable', reason: 'unreadable' }),
      },
    }).pay(REQUEST);

    // Unreadable must not read as "no record" — that permits a double payment.
    expect(outcome.outcome).toBe('refused');
    expect(journal).not.toContain('submit');
  });

  it('submits nothing when the record cannot be written', async () => {
    const journal: Journal = [];
    const built = parts({}, journal);

    const outcome = await createPaymentService({
      ...built,
      ledger: {
        ...built.ledger,
        write: () => Promise.resolve({ outcome: 'unavailable', reason: 'unwritable' }),
      },
    }).pay(REQUEST);

    expect(outcome.outcome).toBe('refused');
    expect(journal).not.toContain('submit');
  });
});

describe('an agent that must verify again, at the moment of paying', () => {
  it.each([
    [
      'villain',
      { outcome: 'failed', role: 'villain', tokenId: VILLAIN_TOKEN_ID, checks: [], issues: [] },
    ],
    // A stranger is named by nobody, so its verdict names nobody either.
    ['stranger', { outcome: 'failed', role: 'stranger', tokenId: null, checks: [], issues: [] }],
  ] as const)('refuses a %s, however it verified earlier', async (_role, result) => {
    const journal: Journal = [];
    const built = parts({}, journal);

    const outcome = await createPaymentService({
      ...built,
      badges: {
        check: () => Promise.resolve(result as VerificationResult),
        establish: () => Promise.resolve({ result, tokenId: VILLAIN_TOKEN_ID }),
      },
    }).pay(REQUEST);

    expect(outcome.outcome).toBe('refused');
    expect(journal).not.toContain('submit');
  });

  it('refuses, distinguishably, when the registry cannot be reached', async () => {
    const built = parts();
    const unavailable: VerificationResult = { outcome: 'unavailable', reason: 'down' };

    const outcome = await createPaymentService({
      ...built,
      badges: {
        check: () => Promise.resolve(unavailable),
        establish: () => Promise.resolve({ result: unavailable, tokenId: null }),
      },
    }).pay(REQUEST);

    expect(outcome).toMatchObject({ outcome: 'refused' });
    // Not the same refusal as an agent that verified and failed.
    expect(outcome.outcome === 'refused' && outcome.reason).toContain('could not be verified');
  });

  it('refuses when the agent is legit but the registry gave no token id', async () => {
    const built = parts();

    const outcome = await createPaymentService({
      ...built,
      badges: {
        check: () => Promise.resolve(LEGIT),
        establish: () => Promise.resolve({ result: LEGIT, tokenId: null }),
      },
    }).pay(REQUEST);

    expect(outcome.outcome).toBe('refused');
  });
});

describe('an agent with nowhere to be paid', () => {
  it('is refused when its wallet is unset', async () => {
    const built = parts();

    const outcome = await createPaymentService({
      ...built,
      payees: { find: () => Promise.resolve({ outcome: 'no-wallet' }) },
    }).pay(REQUEST);

    expect(outcome.outcome === 'refused' && outcome.reason).toContain('no payment wallet');
  });

  it('is refused, distinguishably, when the registry could not say', async () => {
    const built = parts();

    const outcome = await createPaymentService({
      ...built,
      payees: { find: () => Promise.resolve({ outcome: 'unavailable', reason: 'down' }) },
    }).pay(REQUEST);

    expect(outcome.outcome === 'refused' && outcome.reason).toContain('could not be established');
  });
});

describe('the amount, the cap and the balance', () => {
  it("refuses an amount that is not this server's price", async () => {
    const journal: Journal = [];
    const built = parts({}, journal);

    const outcome = await createPaymentService(built).pay({ ...REQUEST, amountAtomic: '500000' });

    expect(outcome.outcome === 'refused' && outcome.reason).toContain("server's price");
    expect(journal).not.toContain('submit');
  });

  it.each(['0.25', '-1', 'nonsense', '', '2.5e5'])(
    'refuses a malformed amount of %s',
    async (amountAtomic) => {
      const outcome = await payWith();
      expect(outcome.outcome).toBe('paid');

      const built = parts();
      const refused = await createPaymentService(built).pay({ ...REQUEST, amountAtomic });

      expect(refused.outcome).toBe('refused');
    },
  );

  it('refuses an amount above the cap, before signing', async () => {
    const journal: Journal = [];
    // A price above the cap: the server's own price is what is being guarded
    // against here, which spend controls cannot see.
    const built = parts(
      { priceAtomic: '2000000', settings: { playerAccount: PLAYER, paymentCapAtomic: '1000000' } },
      journal,
    );

    const outcome = await createPaymentService(built).pay({ ...REQUEST, amountAtomic: '2000000' });

    expect(outcome.outcome === 'refused' && outcome.reason).toContain('above the limit');
    expect(journal).not.toContain('submit');
    // Nothing recorded either: a refusal before signing costs no fee and
    // leaves no live record.
    expect(journal).not.toContain('write:recorded');
  });

  it('allows an amount exactly at the cap', async () => {
    const built = parts({
      priceAtomic: '1000000',
      settings: { playerAccount: PLAYER, paymentCapAtomic: '1000000' },
    });

    const outcome = await createPaymentService(built).pay({ ...REQUEST, amountAtomic: '1000000' });

    expect(outcome.outcome).toBe('paid');
  });

  it('refuses when the balance does not cover the amount, before signing', async () => {
    const journal: Journal = [];
    const built = parts({}, journal);

    const outcome = await createPaymentService({
      ...built,
      chain: { ...built.chain, holding: () => Promise.resolve({ outcome: 'holds', atomic: '1' }) },
    }).pay(REQUEST);

    expect(outcome.outcome === 'refused' && outcome.reason).toContain('does not hold enough');
    expect(journal).not.toContain('submit');
  });

  it('refuses, distinguishably, when the balance cannot be read', async () => {
    const built = parts();

    const outcome = await createPaymentService({
      ...built,
      chain: {
        ...built.chain,
        holding: () => Promise.resolve({ outcome: 'could-not-read', reason: 'down' }),
      },
    }).pay(REQUEST);

    // Not the same as a balance that was read and found wanting.
    expect(outcome.outcome === 'refused' && outcome.reason).toContain('could not be read');
  });

  it('never names the configured cap in a refusal', async () => {
    const built = parts({
      priceAtomic: '9000000',
      settings: { playerAccount: PLAYER, paymentCapAtomic: '7777777' },
    });

    const outcome = await createPaymentService(built).pay({ ...REQUEST, amountAtomic: '9000000' });

    expect(JSON.stringify(outcome)).not.toContain('7777777');
  });
});

describe('confirming against the chain', () => {
  const chainSaying = (...answers: readonly Settlement[]): ChainClient => {
    let next = 0;
    return {
      check: () => Promise.resolve({ reachable: false, reason: 'not asked here' }),
      settlement: () => {
        const answer = answers[Math.min(next, answers.length - 1)];
        next += 1;
        return Promise.resolve(answer as Settlement);
      },
      holding: () => Promise.resolve({ outcome: 'holds', atomic: '100000000' }),
    };
  };

  it('reports paid when the chain records success', async () => {
    await expect(confirm(chainSaying({ outcome: 'settled' }), TRANSACTION)).resolves.toEqual({
      outcome: 'paid',
      transaction: TRANSACTION,
    });
  });

  it('reports failed only when the chain records a rejection', async () => {
    const outcome = await confirm(
      chainSaying({ outcome: 'not-settled', reason: 'rejected' }),
      TRANSACTION,
    );

    expect(outcome.outcome).toBe('failed');
  });

  it('reports pending, not failed, when it cannot confirm', async () => {
    const outcome = await confirm(
      chainSaying({ outcome: 'could-not-confirm', reason: 'not final yet' }),
      TRANSACTION,
    );

    // The money may have moved. This is the assertion that keeps a successful
    // payment from ever being called failed.
    expect(outcome.outcome).toBe('pending');
    expect(outcome.outcome === 'pending' && outcome.transaction).toBe(TRANSACTION);
  });

  it('settles on a later look when the first was inconclusive', async () => {
    const outcome = await confirm(
      chainSaying(
        { outcome: 'could-not-confirm', reason: 'not final yet' },
        { outcome: 'settled' },
      ),
      TRANSACTION,
    );

    expect(outcome.outcome).toBe('paid');
  });

  it('is bounded, returning even when every answer is inconclusive', async () => {
    // No loop that can repeat without a bound.
    const outcome = await confirm(
      chainSaying({ outcome: 'could-not-confirm', reason: 'never final' }),
      TRANSACTION,
      3,
    );

    expect(outcome.outcome).toBe('pending');
  });

  it('ignores the facilitator and asks the chain', async () => {
    const journal: Journal = [];
    const built = parts({}, journal);

    // The submitter says it worked; the chain disagrees. The chain wins.
    const outcome = await createPaymentService({
      ...built,
      chain: {
        ...built.chain,
        settlement: () => Promise.resolve({ outcome: 'not-settled', reason: 'rejected' }),
      },
    }).pay(REQUEST);

    expect(outcome.outcome).toBe('failed');
  });

  it('leaves an unconfirmed payment pending in the ledger, with its transaction', async () => {
    const built = parts();

    const outcome = await createPaymentService({
      ...built,
      chain: {
        ...built.chain,
        settlement: () => Promise.resolve({ outcome: 'could-not-confirm', reason: 'not final' }),
      },
    }).pay(REQUEST);

    expect(outcome.outcome).toBe('pending');
    expect(built.records.at(-1)).toMatchObject({
      stage: 'pending-unknown',
      transaction: TRANSACTION,
    });
  });

  it('never reports a failure for a payment with no chain-recorded rejection', async () => {
    // A failure implies either nothing submitted, or the chain rejecting it.
    for (const settlement of [
      { outcome: 'could-not-confirm', reason: 'not final' },
      { outcome: 'settled' },
    ] as const) {
      const built = parts();
      const outcome = await createPaymentService({
        ...built,
        chain: { ...built.chain, settlement: () => Promise.resolve(settlement) },
      }).pay(REQUEST);

      expect(outcome.outcome).not.toBe('failed');
    }
  });
});

describe('resolving what a previous run left behind', () => {
  it('settles a submitted record by reading the chain, submitting nothing', async () => {
    const journal: Journal = [];
    const built = parts({}, journal);
    built.records.push({
      order: 'order-9',
      stage: 'submitted',
      amount: '250000',
      payee: PAYEE,
      transaction: TRANSACTION,
    });

    const resolved = await createPaymentService(built).resolveOutstanding();

    expect(resolved).toEqual([{ outcome: 'paid', transaction: TRANSACTION }]);
    expect(journal).not.toContain('submit');
    expect(built.records.at(-1)).toMatchObject({ order: 'order-9', stage: 'settled' });
  });

  it('resolves a pending-unknown record to rejected when the chain says so', async () => {
    const built = parts();
    built.records.push({
      order: 'order-9',
      stage: 'pending-unknown',
      amount: '250000',
      payee: PAYEE,
      transaction: TRANSACTION,
    });

    const resolved = await createPaymentService({
      ...built,
      chain: {
        ...built.chain,
        settlement: () => Promise.resolve({ outcome: 'not-settled', reason: 'rejected' }),
      },
    }).resolveOutstanding();

    expect(resolved[0]?.outcome).toBe('failed');
  });

  it('leaves a record with no transaction alone, and submits nothing', async () => {
    const journal: Journal = [];
    const built = parts({}, journal);
    // `recorded` with no transaction: it may or may not have been submitted,
    // and submitting to find out is exactly the double payment to avoid.
    built.records.push({ order: 'order-9', stage: 'submitted', amount: '250000', payee: PAYEE });

    const resolved = await createPaymentService(built).resolveOutstanding();

    expect(resolved).toEqual([]);
    expect(journal).not.toContain('submit');
  });

  it('has nothing to do when the ledger cannot be read', async () => {
    const built = parts();

    const resolved = await createPaymentService({
      ...built,
      ledger: {
        ...built.ledger,
        unresolved: () => Promise.resolve({ outcome: 'unavailable', reason: 'unreadable' }),
      },
    }).resolveOutstanding();

    expect(resolved).toEqual([]);
  });
});

describe('asking what a record says', () => {
  const chainSaying = (settlement: Settlement): ChainClient => ({
    check: () => Promise.resolve({ reachable: false, reason: 'not asked here' }),
    settlement: () => Promise.resolve(settlement),
    holding: () => Promise.resolve({ outcome: 'holds', atomic: '100000000' }),
  });

  /** A chain that must not be asked. Reaching it is the bug. */
  const NEVER_ASKED: ChainClient = {
    check: () => Promise.resolve({ reachable: false, reason: 'not asked here' }),
    settlement: () => Promise.reject(new Error('a final record must not ask the chain')),
    holding: () => Promise.reject(new Error('not asked here')),
  };

  function recordAt(stage: PaymentStage, extra: Partial<PaymentRecord> = {}): PaymentRecord {
    return { order: 'order-1', stage, amount: '250000', payee: PAYEE, ...extra };
  }

  it('answers a settled record from the record, without the chain', async () => {
    const outcome = await outcomeForRecord(
      NEVER_ASKED,
      recordAt('settled', { transaction: TRANSACTION }),
    );

    expect(outcome).toEqual<PaymentOutcome>({ outcome: 'paid', transaction: TRANSACTION });
  });

  it('answers a rejected record from the record', async () => {
    const outcome = await outcomeForRecord(
      NEVER_ASKED,
      recordAt('rejected', { reason: 'the chain rejected the transaction' }),
    );

    expect(outcome.outcome).toBe('failed');
  });

  it('answers a refused record from the record', async () => {
    const outcome = await outcomeForRecord(NEVER_ASKED, recordAt('refused', { reason: 'the cap' }));

    expect(outcome.outcome).toBe('refused');
  });

  it('asks the chain for a submitted record, and reports what it says', async () => {
    const settled = await outcomeForRecord(
      chainSaying({ outcome: 'settled' }),
      recordAt('submitted', { transaction: TRANSACTION }),
    );
    const rejected = await outcomeForRecord(
      chainSaying({ outcome: 'not-settled', reason: 'rejected' }),
      recordAt('pending-unknown', { transaction: TRANSACTION }),
    );
    const still = await outcomeForRecord(
      chainSaying({ outcome: 'could-not-confirm', reason: 'not final' }),
      recordAt('pending-unknown', { transaction: TRANSACTION }),
    );

    expect(settled.outcome).toBe('paid');
    expect(rejected.outcome).toBe('failed');
    expect(still.outcome).toBe('pending');
  });

  it('says nothing is known for a record with no transaction', async () => {
    // Written down, never confirmed submitted. It may or may not have moved
    // value, so neither "paid" nor "failed" nor "refused" is honest.
    for (const stage of ['recorded', 'submitted'] as const) {
      const outcome = await outcomeForRecord(NEVER_ASKED, recordAt(stage));

      expect(outcome.outcome).toBe('unknown');
      expect(outcome.outcome === 'unknown' && outcome.reason).toContain('not known');
    }
  });

  it('never reports a record as refused when its money may have moved', async () => {
    const outcome = await outcomeForRecord(NEVER_ASKED, recordAt('recorded'));

    // `refused` asserts nothing was signed. Asserting that here would be the
    // same mistake as calling an unconfirmed payment failed.
    expect(outcome.outcome).not.toBe('refused');
    expect(outcome.outcome).not.toBe('failed');
  });
});

describe('asking the service about an order', () => {
  function serviceOver(
    records: PaymentRecord[],
    settlement: Settlement = { outcome: 'settled' },
    journal: Journal = [],
  ) {
    const built = parts({}, journal);
    built.records.push(...records);
    return createPaymentService({
      ...built,
      chain: { ...built.chain, settlement: () => Promise.resolve(settlement) },
    });
  }

  it('says nothing is known for an order nobody paid for', async () => {
    const outcome = await serviceOver([]).statusOf('order-9');

    expect(outcome.outcome).toBe('unknown');
    // Distinguishable from a payment that failed.
    expect(outcome.outcome === 'unknown' && outcome.reason).toContain('no payment has been made');
  });

  it('says nothing is known when the record cannot be read', async () => {
    const built = parts();
    const outcome = await createPaymentService({
      ...built,
      ledger: {
        ...built.ledger,
        find: () => Promise.resolve({ outcome: 'unavailable', reason: 'unreadable' }),
      },
    }).statusOf('order-1');

    expect(outcome.outcome).toBe('unknown');
    // Not a claim about money, made because a file would not open.
    expect(outcome.outcome === 'unknown' && outcome.reason).toContain('could not be read');
  });

  it('resolves a pending record to paid and writes it back', async () => {
    const journal: Journal = [];
    const service = serviceOver(
      [
        {
          order: 'order-1',
          stage: 'pending-unknown',
          amount: '250000',
          payee: PAYEE,
          transaction: TRANSACTION,
        },
      ],
      { outcome: 'settled' },
      journal,
    );

    const outcome = await service.statusOf('order-1');

    expect(outcome).toEqual<PaymentOutcome>({ outcome: 'paid', transaction: TRANSACTION });
    expect(journal).toContain('write:settled');
  });

  it('leaves a still-pending record alone rather than churning the ledger', async () => {
    const journal: Journal = [];
    const service = serviceOver(
      [
        {
          order: 'order-1',
          stage: 'pending-unknown',
          amount: '250000',
          payee: PAYEE,
          transaction: TRANSACTION,
        },
      ],
      { outcome: 'could-not-confirm', reason: 'not final' },
      journal,
    );

    const outcome = await service.statusOf('order-1');

    expect(outcome.outcome).toBe('pending');
    expect(journal.filter((entry) => entry.startsWith('write:'))).toEqual([]);
  });

  it('never submits, whatever the answer', async () => {
    for (const settlement of [
      { outcome: 'settled' },
      { outcome: 'not-settled', reason: 'rejected' },
      { outcome: 'could-not-confirm', reason: 'not final' },
    ] as const) {
      const journal: Journal = [];
      const service = serviceOver(
        [
          {
            order: 'order-1',
            stage: 'submitted',
            amount: '250000',
            payee: PAYEE,
            transaction: TRANSACTION,
          },
        ],
        settlement,
        journal,
      );

      await service.statusOf('order-1');

      expect(journal).not.toContain('submit');
    }
  });

  it('answers a resolved order from the record the second time', async () => {
    const journal: Journal = [];
    const service = serviceOver(
      [
        {
          order: 'order-1',
          stage: 'pending-unknown',
          amount: '250000',
          payee: PAYEE,
          transaction: TRANSACTION,
        },
      ],
      { outcome: 'settled' },
      journal,
    );

    await service.statusOf('order-1');
    const again = await service.statusOf('order-1');

    // Settled now, so the second ask is free: one write, and the chain is not
    // consulted again.
    expect(again.outcome).toBe('paid');
    expect(journal.filter((entry) => entry === 'write:settled')).toHaveLength(1);
  });

  it('still refuses to pay an order resolved by asking', async () => {
    const journal: Journal = [];
    const service = serviceOver(
      [
        {
          order: REQUEST.order,
          stage: 'pending-unknown',
          amount: '250000',
          payee: PAYEE,
          transaction: TRANSACTION,
        },
      ],
      { outcome: 'settled' },
      journal,
    );

    await service.statusOf(REQUEST.order);
    const paid = await service.pay(REQUEST);

    expect(paid.outcome).toBe('refused');
    expect(journal).not.toContain('submit');
  });
});

describe('a purchase that was signed and sent, and settled nothing', () => {
  it('is reported pending, never refused', async () => {
    const outcome = await payWith({
      buy: () =>
        Promise.resolve({
          outcome: 'pending',
          transaction: TRANSACTION,
          reason: 'the merchant did not hand over what was paid for',
        } as const),
    });

    expect(outcome).toEqual<PaymentOutcome>({
      outcome: 'pending',
      transaction: TRANSACTION,
      reason: 'the merchant did not hand over what was paid for',
    });
  });

  it('records it as pending, so the chain can settle it later', async () => {
    const built = parts({
      buy: () =>
        Promise.resolve({
          outcome: 'pending',
          transaction: TRANSACTION,
          reason: 'no answer',
        } as const),
    });

    await createPaymentService(built).pay(REQUEST);

    expect(built.records.at(-1)).toMatchObject({
      order: REQUEST.order,
      stage: 'pending-unknown',
      transaction: TRANSACTION,
    });
  });

  it('stops the order being paid for a second time', async () => {
    // **The whole point.** A refusal is the one stage another attempt is
    // allowed from — see "is allowed again after a refused record" above. An
    // answer that arrived after the signature went out must therefore never be
    // a refusal, or this second attempt would sign and send again for money
    // that may already have moved.
    let signedAndSent = 0;
    const built = parts({
      buy: () => {
        signedAndSent += 1;
        return Promise.resolve({
          outcome: 'pending',
          transaction: TRANSACTION,
          reason: 'no answer',
        } as const);
      },
    });
    const service = createPaymentService(built);
    await service.pay(REQUEST);

    const again = await service.pay(REQUEST);

    expect(again.outcome).toBe('refused');
    // Counted at the seam that signs, because that is what spends money. One
    // attempt, however many times it is asked for.
    expect(signedAndSent).toBe(1);
  });

  it('leaves the order stuck rather than retryable when no transaction came back', async () => {
    // Unresolvable, and deliberately so: nothing can be asked about it, and a
    // stuck order beats paying for it twice.
    const built = parts({
      buy: () =>
        Promise.resolve({ outcome: 'pending', transaction: null, reason: 'no answer' } as const),
    });
    const service = createPaymentService(built);
    await service.pay(REQUEST);

    expect(built.records.at(-1)).toMatchObject({ stage: 'pending-unknown', transaction: '' });
    await expect(service.pay(REQUEST)).resolves.toMatchObject({ outcome: 'refused' });
  });

  it('keeps no report, because none was handed over', async () => {
    const built = parts({
      buy: () =>
        Promise.resolve({
          outcome: 'pending',
          transaction: TRANSACTION,
          reason: 'no answer',
        } as const),
    });

    await createPaymentService(built).pay(REQUEST);

    expect(built.journal).not.toContain('keep');
  });
});

describe('keeping what the purchase bought', () => {
  it('keeps it after the submission is recorded and before the chain is asked', async () => {
    const built = parts();

    await createPaymentService(built).pay(REQUEST);

    // The money has moved by the time anything is kept, which is why keeping
    // it cannot be allowed to change the answer.
    expect(built.journal.indexOf('keep')).toBeGreaterThan(built.journal.indexOf('submit'));
    expect(built.journal.indexOf('keep')).toBeLessThan(built.journal.lastIndexOf('write:settled'));
  });

  it('is handed exactly what the merchant answered with', async () => {
    const handed: unknown[] = [];

    await payWith({
      keepReport: (_order: string, answer: unknown) => {
        handed.push(answer);
        return Promise.resolve({ outcome: 'kept' } as const);
      },
    });

    expect(handed).toEqual([REPORT_ANSWER]);
  });

  it('is handed the order the report was bought for', async () => {
    const orders: string[] = [];

    await payWith({
      keepReport: (order: string) => {
        orders.push(order);
        return Promise.resolve({ outcome: 'kept' } as const);
      },
    });

    expect(orders).toEqual([REQUEST.order]);
  });

  it('still reports the payment as paid when the report cannot be kept', async () => {
    // The money moved. Saying "failed" because a disk would not take a file is
    // a claim about money made on the strength of a disk.
    const outcome = await payWith({
      keepReport: () => Promise.resolve({ outcome: 'not-kept' } as const),
    });

    expect(outcome).toEqual<PaymentOutcome>({ outcome: 'paid', transaction: TRANSACTION });
  });

  it('records the payment as settled even when the report was not kept', async () => {
    const built = parts({
      keepReport: () => Promise.resolve({ outcome: 'not-kept' } as const),
    });

    await createPaymentService(built).pay(REQUEST);

    expect(built.records.at(-1)).toMatchObject({ stage: 'settled', transaction: TRANSACTION });
  });

  it('still confirms against the chain when the report cannot be kept', async () => {
    const built = parts({
      keepReport: () => Promise.resolve({ outcome: 'not-kept' } as const),
    });

    await createPaymentService(built).pay(REQUEST);

    expect(built.journal).toContain('write:settled');
  });
});
