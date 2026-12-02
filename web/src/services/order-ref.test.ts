/**
 * The order reference, and the two things it has to be: unique across sessions,
 * and a shape the server will store.
 *
 * The distribution test is not ceremony. `byte & 31` is unbiased only while the
 * alphabet divides 256, so a later change to a 58- or 62-symbol alphabet has to
 * fail here rather than quietly favour the early symbols.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createCountingOrderRefs, createOrderRefs } from './order-ref';

afterEach(() => {
  // One of these tests makes the cryptographic source throw. Without this it
  // leaks into whatever runs next, which is how it was found.
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/**
 * The shape the server requires of anything that reaches a file name or a
 * header — a path-traversal guard, copied from `server/src/report-store.ts`
 * because the browser cannot import it.
 */
const STORABLE = /^[A-Za-z0-9_-]{1,64}$/;

/** `ord-`, a UTC stamp, then ten lowercase base32 characters. */
const SHAPE = /^ord-\d{8}-\d{6}-[a-z2-7]{10}$/;

describe('a reference the server will store', () => {
  it('matches the shape the store requires, every time', () => {
    const mint = createOrderRefs();

    for (let i = 0; i < 200; i += 1) {
      const reference = mint();
      expect(reference).toMatch(STORABLE);
      expect(reference.length).toBeLessThanOrEqual(64);
    }
  });

  it('is the format this change chose, and says what it is', () => {
    const reference = createOrderRefs()();

    expect(reference).toMatch(SHAPE);
    expect(reference.startsWith('ord-')).toBe(true);
    // Thirty characters: 4 + 8 + 1 + 6 + 1 + 10.
    expect(reference).toHaveLength(30);
  });

  it('stamps the time in UTC, not in whatever zone the machine is in', () => {
    vi.useFakeTimers();
    try {
      // Late evening UTC, which in a zone behind UTC is still the day before.
      vi.setSystemTime(new Date('2026-12-02T23:45:07.000Z'));

      expect(createOrderRefs()()).toMatch(/^ord-20261202-234507-/);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('unique across sessions, not merely within one', () => {
  it('never repeats itself within one generator', () => {
    const mint = createOrderRefs();
    const seen = new Set(Array.from({ length: 1000 }, () => mint()));

    expect(seen.size).toBe(1000);
  });

  it('does not collide across generators built separately', () => {
    const first = new Set(Array.from({ length: 500 }, createOrderRefs()));
    const second = Array.from({ length: 500 }, createOrderRefs());

    expect(second.some((reference) => first.has(reference))).toBe(false);
  });

  it('distinguishes two references minted in the same second', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-02T14:30:55.000Z'));
      const mint = createOrderRefs();

      const [one, two] = [mint(), mint()];

      // The stamps are identical, so only the random half can separate them —
      // which is the point of having it.
      expect(one.slice(0, 20)).toBe(two.slice(0, 20));
      expect(one).not.toBe(two);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the random half', () => {
  it('comes from the cryptographic source, and never falls back', () => {
    const drawn = vi.spyOn(crypto, 'getRandomValues');
    const random = vi.spyOn(Math, 'random');

    createOrderRefs()();

    expect(drawn).toHaveBeenCalledTimes(1);
    expect(random).not.toHaveBeenCalled();
  });

  it('fails loudly rather than weakly when there is no cryptographic source', () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(() => {
      throw new Error('no cryptographic source');
    });

    // Nothing catches this on purpose: a reference drawn from a weaker source
    // would look exactly like a good one, and an order named by it would be
    // guessable for the life of the record. A throw is the safe failure.
    expect(() => createOrderRefs()()).toThrow('no cryptographic source');
  });

  it('reaches every symbol, with none favoured — the bias guard', () => {
    const mint = createOrderRefs();
    const counts = new Map<string, number>();

    for (let i = 0; i < 1000; i += 1) {
      for (const character of mint().slice(-10)) {
        counts.set(character, (counts.get(character) ?? 0) + 1);
      }
    }

    // All thirty-two symbols, and none of them run away with it. 10000 draws
    // over 32 symbols is 312.5 each; a modulo bias over an alphabet that did
    // not divide 256 would show as roughly a 2:1 spread.
    expect(counts.size).toBe(32);
    const tallies = [...counts.values()];
    expect(Math.min(...tallies)).toBeGreaterThan(200);
    expect(Math.max(...tallies)).toBeLessThan(450);
  });
});

describe('the counting generator, for tests that are clearer naming their orders', () => {
  it('counts from one', () => {
    const mint = createCountingOrderRefs();

    expect([mint(), mint(), mint()]).toEqual(['order-1', 'order-2', 'order-3']);
  });

  it('starts over for each generator, which is what makes a test repeatable', () => {
    expect(createCountingOrderRefs()()).toBe('order-1');
    expect(createCountingOrderRefs()()).toBe('order-1');
  });

  it('takes a prefix, so two of them in one test cannot be confused', () => {
    expect(createCountingOrderRefs('other')()).toBe('other-1');
  });
});
