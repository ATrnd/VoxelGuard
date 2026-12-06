/**
 * The catalogue, against `docs/visual-spec/03b-service-window.md`.
 *
 * The window shows whatever this says, so this is where the brief's card
 * contents are pinned. The price is pinned twice over: here against the figure,
 * and in `services.price.test.ts` against the agent that charges it.
 */

import { describe, expect, it } from 'vitest';

import {
  EUDEMO_DECIMALS,
  GAME_SERVICES,
  MARKET_DATA_REPORT_AGENT_COUNT,
  MARKET_DATA_REPORT_PRICE,
  availableServices,
  findService,
} from './services';
import { toServiceId } from './ids';

const marketData = GAME_SERVICES[0];

describe('the catalogue', () => {
  it('holds the four services in the grid’s reading order', () => {
    expect(GAME_SERVICES.map((service) => service.name)).toStrictEqual([
      'Market data report',
      'Product order',
      'Age-restricted shop',
      'Travel booking',
    ]);
  });

  it('makes exactly one of them available', () => {
    // Decision 2. Three of the four have nothing behind them, so an available
    // tile would be a dead end — the one thing deliberately not copied from the
    // prototype, which marked Product order available.
    expect(availableServices()).toHaveLength(1);
    expect(availableServices()[0]?.name).toBe('Market data report');
    expect(GAME_SERVICES.filter((service) => !service.available)).toHaveLength(3);
  });

  it('gives each card the icon the brief drew for it', () => {
    expect(GAME_SERVICES.map((service) => service.icon)).toStrictEqual([
      'data',
      'product',
      'age',
      'travel',
    ]);
  });

  it('carries the brief’s descriptions word for word', () => {
    expect(GAME_SERVICES.map((service) => service.description)).toStrictEqual([
      "A JSON report of today's prices, delivered instantly.",
      'A physical item, shipped to you.',
      'Buy age-restricted goods, 18+ verified privately.',
      'An agent books your train or hotel.',
    ]);
  });

  it('carries the brief’s delivery notes word for word', () => {
    expect(GAME_SERVICES.map((service) => service.delivery)).toStrictEqual([
      'Instant',
      'Ships in 3 days',
      'Unlocks with the gatekeeper',
      'Bookings open later',
    ]);
  });

  it('says the age-restricted shop unlocks with the gatekeeper', () => {
    // Decision 4: the card keeps the coming-soon look here, and spec 11 brings
    // the lock, the badge and the prove-your-age flow.
    const age = findService(toServiceId('age-restricted-shop'));

    expect(age?.delivery).toBe('Unlocks with the gatekeeper');
    expect(age?.available).toBe(false);
    expect(age?.icon).toBe('age');
  });

  it('is frozen, entry by entry', () => {
    expect(Object.isFrozen(GAME_SERVICES)).toBe(true);
    for (const service of GAME_SERVICES) {
      expect(Object.isFrozen(service)).toBe(true);
    }
  });

  it('finds a service by id and nothing by an id it does not hold', () => {
    expect(findService(toServiceId('market-data'))?.name).toBe('Market data report');
    expect(findService(toServiceId('no-such-service'))).toBeUndefined();
  });
});

describe('the market data report', () => {
  it('costs 250000 atomic units of EUDemo at six decimals', () => {
    expect(MARKET_DATA_REPORT_PRICE.amount).toBe('250000');
    expect(MARKET_DATA_REPORT_PRICE.asset).toBe('EUDemo');
    expect(EUDEMO_DECIMALS).toBe(6);
  });

  it('is the only service carrying a price and a count at all', () => {
    expect(marketData?.price).toBe(MARKET_DATA_REPORT_PRICE);
    expect(marketData?.agentCount).toBe(MARKET_DATA_REPORT_AGENT_COUNT);

    for (const service of GAME_SERVICES.slice(1)) {
      expect(service.price).toBeUndefined();
      expect(service.agentCount).toBeUndefined();
    }
  });

  it('has three agents answering for it', () => {
    // Decided 2026-12-06: the legit agent, a villain and a stranger. The
    // round-flow change must keep the cast it sends equal to this figure —
    // `design.md` decision 9 — so this assertion is where that promise is
    // written down in code.
    expect(MARKET_DATA_REPORT_AGENT_COUNT).toBe(3);
  });

  it('states its amount as atomic text, never as a number', () => {
    // Money is not a float, and 0.25 is not representable as one. The type
    // forbids it; this says why.
    expect(typeof MARKET_DATA_REPORT_PRICE.amount).toBe('string');
    expect(MARKET_DATA_REPORT_PRICE.amount).toMatch(/^\d+$/);
  });
});
