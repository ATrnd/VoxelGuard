/**
 * Prices, and the decimals nobody should have to remember.
 *
 * The conversion is the dangerous part: 0.25 EUDemo and 250000 atomic units
 * are the same money, and sending one where the other belonged is a factor of
 * a million. Every case here is a way that could go wrong.
 */

import { describe, expect, it } from 'vitest';

import {
  covers,
  eudemo,
  eudemoAtomic,
  exceeds,
  EUDEMO_ASSET,
  EUDEMO_DECIMALS,
  MARKET_DATA_REPORT_ATOMIC,
  type Price,
} from './price.js';

function priceOf(result: ReturnType<typeof eudemo>): Price {
  if (result.outcome !== 'ok') {
    throw new Error(`expected a price, got ${result.problem}`);
  }
  return result.price;
}

describe('a price in whole EUDemo', () => {
  it.each([
    ['1', '1000000'],
    ['0.25', '250000'],
    ['0.000001', '1'],
    ['0', '0'],
    ['12.5', '12500000'],
    ['100', '100000000'],
    // Trailing zeros in the fraction must not change the value.
    ['0.250000', '250000'],
  ])('converts %s EUDemo to %s atomic units', (whole, atomic) => {
    expect(priceOf(eudemo(whole)).amount).toBe(atomic);
  });

  it('always names EUDemo as the asset', () => {
    expect(priceOf(eudemo('0.25')).asset).toBe(EUDEMO_ASSET);
  });

  it('uses six decimals, as the chain says EUDemo does', () => {
    expect(EUDEMO_DECIMALS).toBe(6);
    expect(priceOf(eudemo('1')).amount).toBe('1000000');
  });

  it('accepts surrounding whitespace', () => {
    expect(priceOf(eudemo('  0.25  ')).amount).toBe('250000');
  });
});

describe('a price that is not one', () => {
  it.each([
    ['nonsense', 'not-a-number'],
    ['', 'not-a-number'],
    ['1e6', 'not-a-number'],
    ['0x10', 'not-a-number'],
    ['1,5', 'not-a-number'],
    ['1.2.3', 'not-a-number'],
    ['$1.00', 'not-a-number'],
    ['1 EUDemo', 'not-a-number'],
    ['-1', 'negative'],
    ['-0.25', 'negative'],
    // A seventh decimal is money we cannot represent, so rounding it away
    // silently would be deciding somebody's price for them.
    ['0.0000001', 'too-many-decimals'],
  ])('refuses %s as %s', (whole, problem) => {
    const result = eudemo(whole);

    expect(result.outcome).toBe('invalid');
    expect(result.outcome === 'invalid' && result.problem).toBe(problem);
  });

  it('refuses an amount larger than any that could exist', () => {
    const result = eudemo('9'.repeat(20));

    expect(result.outcome).toBe('invalid');
    expect(result.outcome === 'invalid' && result.problem).toBe('too-large');
  });

  it('never carries the offending amount in the problem', () => {
    const result = eudemo('nonsense-0.25');

    // A problem is a word from a closed list, so there is nowhere for an
    // amount to hide — the same discipline as config's Problem.
    expect(JSON.stringify(result)).not.toContain('nonsense');
  });
});

describe('a price already in atomic units', () => {
  it('passes a whole number through', () => {
    const result = eudemoAtomic('250000');

    expect(result.outcome === 'ok' && result.price.amount).toBe('250000');
  });

  it('normalises leading zeros, so text and number agree', () => {
    const result = eudemoAtomic('0250000');

    expect(result.outcome === 'ok' && result.price.amount).toBe('250000');
  });

  it.each(['0.25', '-1', 'nonsense', '', '1e6'])('refuses %s', (atomic) => {
    expect(eudemoAtomic(atomic).outcome).toBe('invalid');
  });
});

describe('comparing atomic amounts', () => {
  it('compares as numbers, not as text', () => {
    // '1000000' < '900000' as text, which is the bug this exists to avoid.
    expect(exceeds('1000000', '900000')).toBe(true);
    expect(exceeds('900000', '1000000')).toBe(false);
  });

  it('treats an amount equal to the cap as within it', () => {
    expect(exceeds('1000000', '1000000')).toBe(false);
  });

  it('stays exact past what a number holds', () => {
    // Beyond Number.MAX_SAFE_INTEGER, where floats start lying.
    expect(exceeds('9007199254740993', '9007199254740992')).toBe(true);
    expect(exceeds('9007199254740992', '9007199254740993')).toBe(false);
  });

  it('says whether a balance covers an amount', () => {
    expect(covers('250000', '250000')).toBe(true);
    expect(covers('250001', '250000')).toBe(true);
    expect(covers('249999', '250000')).toBe(false);
  });
});

describe("the one service's price", () => {
  it('is 0.25 EUDemo', () => {
    expect(MARKET_DATA_REPORT_ATOMIC).toBe(priceOf(eudemo('0.25')).amount);
  });

  it('is well under the cap the example configures', () => {
    // The cap is a backstop against a wrong price, not a limit the demo meets.
    expect(exceeds(MARKET_DATA_REPORT_ATOMIC, '1000000')).toBe(false);
    expect(covers('1000000', MARKET_DATA_REPORT_ATOMIC)).toBe(true);
  });
});
