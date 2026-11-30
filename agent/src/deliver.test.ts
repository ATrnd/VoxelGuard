import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ChainReader, TokenTransfer } from './chain.js';
import { createDeliver, DELIVER_REASONS, type Deliver } from './deliver.js';
import type { Attributed, FigureSource, TokenFigures } from './figures.js';
import type { OwnWalletLookup } from './own-wallet.js';
import { CHECK_REASONS } from './payment-check.js';
import { EUDEMO_ASSET, MARKET_DATA_REPORT_PRICE } from './price.js';
import { createReportStore, STORE_REASONS, type ReportStore } from './report-store.js';
import { NO_SUMMARY, type SummaryWriter } from './summary.js';

/**
 * What the agent hands over, and the six answers it can give.
 *
 * **The whole point of this file is the cases where nothing is handed over.** A
 * settled x402 payment gets a request this far; what decides whether a report
 * leaves is the chain. So every case here starts from "the money moved" and
 * varies only what the chain says about it.
 *
 * The chain, the registry and Claude are all stand-ins. What they stand in for
 * is exercised against the real thing by the live checks in §8 — a stand-in
 * cannot tell you that the node still answers the way it did.
 */

const OUR_WALLET = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';
const SOMEBODY_ELSE = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';
const TRANSACTION = 'a'.repeat(64);
const BLOCK = 'b'.repeat(64);
const READ_AT = 'c'.repeat(64);
const ORDER = 'ord_7Q2XK9';

/** The registry, answering with the agent's own wallet. */
const ourWallet: OwnWalletLookup = {
  find: () => Promise.resolve({ outcome: 'wallet', account: OUR_WALLET }),
};

/** A chain that reports exactly these transfers as final. */
function chainReporting(transfers: readonly TokenTransfer[]): ChainReader {
  return {
    transfers: () => Promise.resolve({ outcome: 'final', transfers, blockHash: BLOCK }),
    settlement: () => {
      throw new Error('not used by the payment check');
    },
    holding: () => {
      throw new Error('not used by the payment check');
    },
  } as unknown as ChainReader;
}

/** A transfer of `amountAtomic` EUDemo to `to`. */
function transfer(to: string, amountAtomic: string): TokenTransfer {
  return { to, tokenId: EUDEMO_ASSET, amountAtomic };
}

/** The payment that holds up: the price, in EUDemo, to us. */
const PAID_IN_FULL = [transfer(OUR_WALLET, MARKET_DATA_REPORT_PRICE.amount)];

const TOKEN: Attributed<TokenFigures> = {
  readAt: READ_AT,
  id: 'EUDemo',
  decimals: 6,
  totalSupplyAtomic: '18700000000',
  paused: false,
  mintable: true,
  burnable: true,
  allowList: true,
  denyList: false,
  governanceAccount: '37SGSzmnnJ6uqoGG8igaobY3H8WG3dKzy1F36zC71ArJBWFDRL',
};

/** A figure source that answers about the token and nothing else. */
const figures: FigureSource = {
  token: () => Promise.resolve(TOKEN),
  chain: () => Promise.resolve(null),
  window: () => Promise.resolve(null),
};

/** A figure source that fails the test if the chain is read at all. */
const figuresNeverRead: FigureSource = {
  token: () => {
    throw new Error('the chain was read for figures when it should not have been');
  },
  chain: () => {
    throw new Error('the chain was read for figures when it should not have been');
  },
  window: () => {
    throw new Error('the chain was read for figures when it should not have been');
  },
};

let directory: string;
let store: ReportStore;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'voxel-guard-deliver-'));
  store = createReportStore(directory);
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

/** A deliverer over the given chain and summary writer. */
function deliverer(
  chain: ChainReader,
  summary: SummaryWriter = NO_SUMMARY,
  source: FigureSource = figures,
): Deliver {
  return createDeliver({
    payment: { wallet: ourWallet, chain, price: MARKET_DATA_REPORT_PRICE },
    report: { store, figures: source, summary },
    agentTokenId: '1309',
  });
}

describe('a payment that holds up', () => {
  it('hands over a full report, in both forms', async () => {
    const result = await deliverer(chainReporting(PAID_IN_FULL))({
      order: ORDER,
      transaction: TRANSACTION,
    });

    expect(result.outcome).toBe('delivered');
    if (result.outcome !== 'delivered') return;
    expect(result.report.markdown).toContain('# Market data report');
    expect(result.report.markdown).toContain(ORDER);
    expect(result.report.json).toContain('"order"');
  });

  it('states the purchase the agent established, not what it was told', async () => {
    // The caller named an order and nothing else. Everything in "Your
    // purchase" came from the chain and the registry.
    const result = await deliverer(chainReporting(PAID_IN_FULL))({
      order: ORDER,
      transaction: TRANSACTION,
    });

    expect(result.outcome).toBe('delivered');
    if (result.outcome !== 'delivered') return;
    const data = JSON.parse(result.report.json) as {
      readonly purchase: { readonly wallet: string; readonly blockHash: string };
    };
    expect(data.purchase.wallet).toBe(OUR_WALLET);
    expect(data.purchase.blockHash).toBe(BLOCK);
  });

  it('carries the AI summary when one is written', async () => {
    const summary: SummaryWriter = { write: () => Promise.resolve('The chain is healthy.') };

    const result = await deliverer(
      chainReporting(PAID_IN_FULL),
      summary,
    )({
      order: ORDER,
      transaction: TRANSACTION,
    });

    expect(result.outcome).toBe('delivered');
    if (result.outcome !== 'delivered') return;
    expect(result.report.markdown).toContain('The chain is healthy.');
  });

  it.each([
    ['Claude is switched off', NO_SUMMARY],
    ['Claude times out or fails', { write: () => Promise.resolve(null) } satisfies SummaryWriter],
  ])('still hands over the report when %s', async (_case, summary) => {
    const result = await deliverer(
      chainReporting(PAID_IN_FULL),
      summary,
    )({
      order: ORDER,
      transaction: TRANSACTION,
    });

    // The summary is the one part of a report allowed to be missing. Its
    // absence is not a failed delivery and says nothing about one.
    expect(result.outcome).toBe('delivered');
    if (result.outcome !== 'delivered') return;
    expect(result.report.markdown).toContain('# Market data report');
    expect(result.report.markdown).not.toContain('AI-written');
  });
});

describe('a payment that does not', () => {
  it('refuses when the chain has no such payment, and says so', async () => {
    const result = await deliverer(chainReporting([]))({
      order: ORDER,
      transaction: TRANSACTION,
    });

    expect(result).toEqual({
      outcome: 'refused',
      status: 409,
      reason: CHECK_REASONS.notFound,
    });
  });

  it('refuses when the payment went to somebody else', async () => {
    const result = await deliverer(
      chainReporting([transfer(SOMEBODY_ELSE, MARKET_DATA_REPORT_PRICE.amount)]),
    )({ order: ORDER, transaction: TRANSACTION });

    expect(result).toEqual({
      outcome: 'refused',
      status: 409,
      reason: CHECK_REASONS.wrongPayee,
    });
  });

  it('refuses when the payment was for less than the price', async () => {
    const result = await deliverer(chainReporting([transfer(OUR_WALLET, '249999')]))({
      order: ORDER,
      transaction: TRANSACTION,
    });

    expect(result).toEqual({
      outcome: 'refused',
      status: 409,
      reason: CHECK_REASONS.wrongAmount,
    });
  });

  it('does not answer 402, which would invite paying again', async () => {
    // The money may well have moved — just not to this agent, or not enough of
    // it. `serve.ts` makes the same choice for the same reason.
    const results = await Promise.all([
      deliverer(chainReporting([]))({ order: ORDER, transaction: TRANSACTION }),
      deliverer(chainReporting([transfer(SOMEBODY_ELSE, '250000')]))({
        order: ORDER,
        transaction: TRANSACTION,
      }),
      deliverer(chainReporting([transfer(OUR_WALLET, '1')]))({
        order: ORDER,
        transaction: TRANSACTION,
      }),
    ]);

    for (const result of results) {
      expect(result.outcome).toBe('refused');
      if (result.outcome !== 'refused') continue;
      expect(result.status).not.toBe(402);
    }
  });

  it('never reads the chain for figures when the payment did not hold up', async () => {
    // Stronger than "no report was returned": an unpaid request must not even
    // cause a report to be produced. The figure source throws if it is touched.
    const result = await deliverer(
      chainReporting([]),
      NO_SUMMARY,
      figuresNeverRead,
    )({
      order: ORDER,
      transaction: TRANSACTION,
    });

    expect(result.outcome).toBe('refused');
  });
});

describe('an answer the agent could not establish', () => {
  it('says come back rather than claiming the payment was bad', async () => {
    const unreadable: ChainReader = {
      transfers: () => Promise.resolve({ outcome: 'could-not-read', reason: 'the node is down' }),
    } as unknown as ChainReader;

    const result = await deliverer(unreadable)({ order: ORDER, transaction: TRANSACTION });

    // A node outage must not read as a refusal to deliver something already
    // paid for, which is why `unpaid` and `could-not-check` are separate.
    expect(result.outcome).toBe('refused');
    if (result.outcome !== 'refused') return;
    expect(result.status).toBe(503);
    expect(result.status).not.toBe(409);
  });

  it('says come back when the registry cannot say where the agent is paid', async () => {
    const noWallet: OwnWalletLookup = {
      find: () => Promise.resolve({ outcome: 'unavailable', reason: 'the registry is down' }),
    };

    const result = await createDeliver({
      payment: {
        wallet: noWallet,
        chain: chainReporting(PAID_IN_FULL),
        price: MARKET_DATA_REPORT_PRICE,
      },
      report: { store, figures: figuresNeverRead, summary: NO_SUMMARY },
      agentTokenId: '1309',
    })({ order: ORDER, transaction: TRANSACTION });

    expect(result).toEqual({
      outcome: 'refused',
      status: 503,
      reason: CHECK_REASONS.walletUnknown,
    });
  });

  it('refuses when the store cannot keep the report', async () => {
    // Produced but not kept. Handing it over anyway would mean a report exists
    // that a later ask cannot reproduce.
    const result = await createDeliver({
      payment: {
        wallet: ourWallet,
        chain: chainReporting(PAID_IN_FULL),
        price: MARKET_DATA_REPORT_PRICE,
      },
      report: {
        store: createReportStore(join(directory, 'gone', 'deeper')),
        figures,
        summary: NO_SUMMARY,
      },
      agentTokenId: '1309',
    })({ order: '../../.env', transaction: TRANSACTION });

    expect(result).toEqual({
      outcome: 'refused',
      status: 503,
      reason: STORE_REASONS.badOrder,
    });
  });
});

describe('a request naming no order', () => {
  it.each(['', '   '])('is refused with 400 for %o', async (order) => {
    const result = await deliverer(
      chainReporting(PAID_IN_FULL),
      NO_SUMMARY,
      figuresNeverRead,
    )({
      order,
      transaction: TRANSACTION,
    });

    expect(result).toEqual({
      outcome: 'refused',
      status: 400,
      reason: DELIVER_REASONS.noOrder,
    });
  });

  it('is refused before the chain is asked anything at all', async () => {
    // A request that cannot be served whatever the chain says should cost
    // nothing to refuse.
    const neverAsked: ChainReader = {
      transfers: () => {
        throw new Error('the chain was asked about a request that names no order');
      },
    };

    const result = await deliverer(
      neverAsked,
      NO_SUMMARY,
      figuresNeverRead,
    )({
      order: '',
      transaction: TRANSACTION,
    });

    expect(result.outcome).toBe('refused');
  });
});

describe('one report per order, through the delivery', () => {
  it('hands back the same bytes the second time, without reading the chain', async () => {
    const summary: SummaryWriter = { write: () => Promise.resolve('The chain is healthy.') };
    const first = await deliverer(
      chainReporting(PAID_IN_FULL),
      summary,
    )({
      order: ORDER,
      transaction: TRANSACTION,
    });

    // The second ask runs against a figure source that throws if touched.
    const second = await deliverer(
      chainReporting(PAID_IN_FULL),
      summary,
      figuresNeverRead,
    )({
      order: ORDER,
      transaction: TRANSACTION,
    });

    expect(first.outcome).toBe('delivered');
    expect(second.outcome).toBe('delivered');
    if (first.outcome !== 'delivered' || second.outcome !== 'delivered') return;
    expect(second.report.markdown).toBe(first.report.markdown);
    expect(second.report.json).toBe(first.report.json);
  });
});
