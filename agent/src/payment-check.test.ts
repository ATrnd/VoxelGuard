import { describe, expect, it } from 'vitest';

import {
  type ChainReader,
  CHAIN_REASONS,
  chainReaderOver,
  type NodeTransaction,
  type TokenTransfer,
  transfersFromSummary,
} from './chain.js';
import type { OwnWalletLookup } from './own-wallet.js';
import { checkPayment, CHECK_REASONS } from './payment-check.js';
import { MARKET_DATA_REPORT_PRICE } from './price.js';

/**
 * Whether the agent was paid.
 *
 * Every failing direction is its own case, because they are different claims:
 * "you did not pay me" asserts the chain accounted for the transaction, and
 * "I could not check" asserts nothing. A test suite that only proved the happy
 * path would not notice the two being collapsed.
 *
 * No network. The chain and the registry are both seams, and every case fills
 * them.
 */

/** The agent's own wallet. */
const OURS = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';

/** Somebody else's. */
const THEIRS = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';

const TRANSACTION = 'a'.repeat(64);

/** The block the chain finalized the payment in. */
const BLOCK = 'b'.repeat(64);

function walletThatSays(answer: Awaited<ReturnType<OwnWalletLookup['find']>>): OwnWalletLookup {
  return { find: () => Promise.resolve(answer) };
}

const OUR_WALLET = walletThatSays({ outcome: 'wallet', account: OURS });

function chainThatSays(transaction: NodeTransaction): ChainReader {
  return chainReaderOver({ transaction: () => Promise.resolve(transaction) }, 1000);
}

/** A transfer of EUDemo to an account. */
function transfer(to: string, amountAtomic: string, tokenId = 'EUDemo'): TokenTransfer {
  return { to, amountAtomic, tokenId };
}

async function check(
  chain: ChainReader,
  wallet: OwnWalletLookup = OUR_WALLET,
): ReturnType<typeof checkPayment> {
  return checkPayment({ wallet, chain, price: MARKET_DATA_REPORT_PRICE }, TRANSACTION);
}

describe('a payment that holds up', () => {
  it('is paid when it is final, to us, for the price', async () => {
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(OURS, '250000')], blockHash: BLOCK }),
    );

    expect(answer.outcome).toBe('paid');
  });

  it('accepts more than the price', async () => {
    // Refusing somebody's excess money would be a strange way to fail.
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(OURS, '999999')], blockHash: BLOCK }),
    );

    expect(answer.outcome).toBe('paid');
  });

  it('adds up two transfers to us in the same transaction', async () => {
    const answer = await check(
      chainThatSays({
        state: 'final',
        transfers: [transfer(OURS, '100000'), transfer(OURS, '150000')],
        blockHash: BLOCK,
      }),
    );

    expect(answer.outcome).toBe('paid');
  });

  it('ignores a transfer to somebody else alongside ours', async () => {
    const answer = await check(
      chainThatSays({
        state: 'final',
        transfers: [transfer(THEIRS, '5000000'), transfer(OURS, '250000')],
        blockHash: BLOCK,
      }),
    );

    expect(answer.outcome).toBe('paid');
  });
});

describe('what a paid check establishes, for the report to state', () => {
  it('carries the transaction, the amount, the block and the wallet', async () => {
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(OURS, '250000')], blockHash: BLOCK }),
    );
    if (answer.outcome !== 'paid') {
      throw new Error('expected paid');
    }

    expect(answer.purchase).toEqual({
      transaction: TRANSACTION,
      amountAtomic: '250000',
      blockHash: BLOCK,
      wallet: OURS,
    });
  });

  it('reports what actually arrived, not what the price was', async () => {
    // Overpaid. The report must say what the player really paid, or it is
    // describing the price list rather than the purchase.
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(OURS, '400000')], blockHash: BLOCK }),
    );
    if (answer.outcome !== 'paid') {
      throw new Error('expected paid');
    }

    expect(answer.purchase.amountAtomic).toBe('400000');
    expect(answer.purchase.amountAtomic).not.toBe(MARKET_DATA_REPORT_PRICE.amount);
  });

  it('sums split transfers into the one amount that arrived', async () => {
    const answer = await check(
      chainThatSays({
        state: 'final',
        transfers: [transfer(OURS, '100000'), transfer(OURS, '150000')],
        blockHash: BLOCK,
      }),
    );
    if (answer.outcome !== 'paid') {
      throw new Error('expected paid');
    }

    expect(answer.purchase.amountAtomic).toBe('250000');
  });

  it('takes the wallet from the registry, not from the transfer', async () => {
    // The failing direction for the purchase section: if the wallet were read
    // off the transfer rather than established, a payment to any account would
    // report that account as the agent's own.
    const elsewhere = walletThatSays({ outcome: 'wallet', account: THEIRS });

    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(THEIRS, '250000')], blockHash: BLOCK }),
      elsewhere,
    );
    if (answer.outcome !== 'paid') {
      throw new Error('expected paid when the registry names that wallet as ours');
    }

    // Paid, because the registry says THEIRS is where this agent is paid. The
    // wallet in the purchase is the registry's answer either way.
    expect(answer.purchase.wallet).toBe(THEIRS);
  });

  it('carries no purchase at all when it was not paid', async () => {
    const answer = await check(chainThatSays({ state: 'pending' }));

    // The shape carries it: there is no `purchase` on an unpaid outcome, so a
    // report cannot state purchase facts about a payment that did not happen.
    expect('purchase' in answer).toBe(false);
  });
});

describe('a payment that does not', () => {
  it('is unpaid when the transaction paid nobody', async () => {
    const answer = await check(chainThatSays({ state: 'final', transfers: [], blockHash: BLOCK }));

    expect(answer).toEqual({ outcome: 'unpaid', reason: CHECK_REASONS.notFound });
  });

  it('is unpaid when it went to another account', async () => {
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(THEIRS, '250000')], blockHash: BLOCK }),
    );

    expect(answer).toEqual({ outcome: 'unpaid', reason: CHECK_REASONS.wrongPayee });
  });

  it('is unpaid when it was for less than the price', async () => {
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(OURS, '249999')], blockHash: BLOCK }),
    );

    expect(answer).toEqual({ outcome: 'unpaid', reason: CHECK_REASONS.wrongAmount });
  });

  it('is unpaid when it was in another asset', async () => {
    // The case a balance check would miss: right account, right number, wrong
    // token. USDR is what a money string would silently have resolved to.
    const answer = await check(
      chainThatSays({
        state: 'final',
        transfers: [transfer(OURS, '250000', 'USDR')],
        blockHash: BLOCK,
      }),
    );

    expect(answer).toEqual({ outcome: 'unpaid', reason: CHECK_REASONS.wrongAsset });
  });

  it('is unpaid when the chain rejected it, which is the one real failure', async () => {
    const answer = await check(chainThatSays({ state: 'rejected' }));

    expect(answer).toEqual({ outcome: 'unpaid', reason: CHAIN_REASONS.rejected });
  });

  it('is unpaid when the chain has no record of it', async () => {
    const answer = await check(chainThatSays({ state: 'absent' }));

    expect(answer).toEqual({ outcome: 'unpaid', reason: CHAIN_REASONS.absent });
  });
});

describe('a payment that cannot be judged', () => {
  it('is not-yet-final rather than unpaid-forever', async () => {
    const answer = await check(chainThatSays({ state: 'pending' }));

    // Reported as unpaid, but with a reason that says it may yet become paid.
    // The money may well have moved; nothing here claims otherwise.
    expect(answer).toEqual({ outcome: 'unpaid', reason: CHAIN_REASONS.notYetFinal });
  });

  it('is could-not-check when the chain cannot be read', async () => {
    const answer = await check(chainThatSays({ state: 'unreadable' }));

    expect(answer.outcome).toBe('could-not-check');
  });

  it('is could-not-check when the node times out', async () => {
    const slow = chainReaderOver({ transaction: () => new Promise<NodeTransaction>(() => {}) }, 1);

    const answer = await check(slow);

    expect(answer).toEqual({ outcome: 'could-not-check', reason: CHAIN_REASONS.timedOut });
  });

  it('is could-not-check when the node throws', async () => {
    const broken = chainReaderOver(
      { transaction: () => Promise.reject(new Error('ECONNREFUSED')) },
      1000,
    );

    const answer = await check(broken);

    expect(answer).toEqual({ outcome: 'could-not-check', reason: CHAIN_REASONS.unreachable });
  });

  it('tells could-not-check apart from unpaid, which is the point', async () => {
    const unreadable = await check(chainThatSays({ state: 'unreadable' }));
    const rejected = await check(chainThatSays({ state: 'rejected' }));

    expect(unreadable.outcome).toBe('could-not-check');
    expect(rejected.outcome).toBe('unpaid');
    expect(unreadable.outcome).not.toBe(rejected.outcome);
  });
});

describe('the agent’s own wallet is required first', () => {
  it('blocks delivery when the registry cannot be asked', async () => {
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(OURS, '250000')], blockHash: BLOCK }),
      walletThatSays({ outcome: 'unavailable', reason: 'the agent registry could not be reached' }),
    );

    // Even though the chain says we were paid. Without establishing which
    // account counts as us, that transfer cannot be attributed — and guessing
    // is how an agent accepts payments to an address it does not control.
    expect(answer).toEqual({
      outcome: 'could-not-check',
      reason: CHECK_REASONS.walletUnknown,
    });
  });

  it('blocks delivery when the agent has no wallet at all', async () => {
    const answer = await check(
      chainThatSays({ state: 'final', transfers: [transfer(OURS, '250000')], blockHash: BLOCK }),
      walletThatSays({ outcome: 'no-wallet' }),
    );

    expect(answer).toEqual({ outcome: 'could-not-check', reason: CHECK_REASONS.noWallet });
  });

  it('does not read the chain before it knows where it is paid', async () => {
    let consulted = false;
    const chain = chainReaderOver(
      {
        transaction: () => {
          consulted = true;
          return Promise.resolve<NodeTransaction>({
            state: 'final',
            transfers: [],
            blockHash: BLOCK,
          });
        },
      },
      1000,
    );

    await check(chain, walletThatSays({ outcome: 'no-wallet' }));

    expect(consulted).toBe(false);
  });
});

describe('what a caller cannot say', () => {
  it('takes a transaction and nothing that could decide the answer', () => {
    // Structural, not remembered: two parameters, the dependencies and the
    // transaction. There is no field an outcome, a price, an amount, an asset,
    // an account or a key could arrive through.
    expect(checkPayment.length).toBe(2);
  });

  it('ignores an outcome bolted onto the dependencies', async () => {
    const chain = chainThatSays({
      state: 'final',
      transfers: [transfer(THEIRS, '250000')],
      blockHash: BLOCK,
    });

    const answer = await checkPayment(
      {
        wallet: OUR_WALLET,
        chain,
        price: MARKET_DATA_REPORT_PRICE,
        // A caller asserting success, as loudly as the type system allows.
        ...({ outcome: 'paid', paid: true, amount: '250000', account: OURS } as object),
      },
      TRANSACTION,
    );

    // The chain said the money went elsewhere. What the caller claimed changed
    // nothing, which is the whole reason the agent asks the chain itself.
    expect(answer).toEqual({ outcome: 'unpaid', reason: CHECK_REASONS.wrongPayee });
  });

  it('cannot be told a lower price', async () => {
    const chain = chainThatSays({
      state: 'final',
      transfers: [transfer(OURS, '1')],
      blockHash: BLOCK,
    });

    const answer = await checkPayment(
      { wallet: OUR_WALLET, chain, price: MARKET_DATA_REPORT_PRICE },
      TRANSACTION,
    );

    // The price is the agent's own constant. One atomic unit does not buy a
    // report however the request is shaped.
    expect(answer).toEqual({ outcome: 'unpaid', reason: CHECK_REASONS.wrongAmount });
  });
});

describe('no reason names a secret', () => {
  it('never carries an account, an amount or a token', async () => {
    const answers = await Promise.all([
      check(
        chainThatSays({
          state: 'final',
          transfers: [transfer(THEIRS, '250000')],
          blockHash: BLOCK,
        }),
      ),
      check(chainThatSays({ state: 'final', transfers: [transfer(OURS, '1')], blockHash: BLOCK })),
      check(
        chainThatSays({
          state: 'final',
          transfers: [transfer(OURS, '250000', 'USDR')],
          blockHash: BLOCK,
        }),
      ),
      check(chainThatSays({ state: 'unreadable' })),
    ]);

    for (const answer of answers) {
      const text = JSON.stringify(answer);
      expect(text).not.toContain(OURS);
      expect(text).not.toContain(THEIRS);
      expect(text).not.toContain('250000');
    }
  });
});

describe('reading a summary the node sent', () => {
  it('is unreadable when an event could not be decoded', () => {
    // The SDK returns `null` where it cannot decode what the node sent. That
    // must not look like "this transaction paid nobody", which would be
    // reported as a payee mismatch.
    const answer = transfersFromSummary({ transactionType: 'tokenUpdate', events: [null] }, BLOCK);

    expect(answer.state).toBe('unreadable');
  });

  it('is an empty list when the transaction was not a token transfer at all', () => {
    const answer = transfersFromSummary({ transactionType: 'transfer' }, BLOCK);

    expect(answer).toEqual({ state: 'final', transfers: [], blockHash: BLOCK });
  });
});
