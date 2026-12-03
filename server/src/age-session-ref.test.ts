/**
 * That a session reference is unguessable, unique, and minted here.
 *
 * The distribution test is not ceremony, for the reason `order-ref.test.ts`
 * gives: `byte & 31` is unbiased only while the alphabet divides 256, so a
 * later change to a 58- or 62-symbol alphabet has to fail here rather than
 * quietly favour the early symbols. It matters more here than there — this
 * reference is what unlocks a feature.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAgeSessionRefs, createCountingAgeSessionRefs } from './age-session-ref.js';

afterEach(() => {
  // One of these tests makes the cryptographic source throw, and one pins the
  // clock. Without this they leak into whatever runs next.
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the shape of a session reference', () => {
  it('is the format this change chose, and says what it is', () => {
    expect(createAgeSessionRefs()()).toMatch(/^age-\d{8}-\d{6}-[a-z2-7]{10}$/);
  });

  it('stamps the time in UTC, not in whatever zone the machine is in', () => {
    vi.useFakeTimers();
    // Late evening UTC, which is the next day in some zones and the previous
    // day in others. A local stamp would disagree with another machine about
    // which check came first.
    vi.setSystemTime(new Date('2026-12-03T23:30:55.123Z'));

    expect(createAgeSessionRefs()()).toContain('age-20261203-233055-');
  });

  it('is safe to put in a header or a file name', () => {
    // The same guard an order reference has to pass: nothing here may need
    // escaping anywhere it surfaces.
    expect(createAgeSessionRefs()()).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });
});

describe('unique across sessions, not merely within one', () => {
  it('never repeats itself within one generator', () => {
    const mint = createAgeSessionRefs();
    const seen = new Set(Array.from({ length: 500 }, () => mint()));

    expect(seen.size).toBe(500);
  });

  it('does not collide across generators built separately', () => {
    const first = new Set(Array.from({ length: 250 }, createAgeSessionRefs()));
    const second = Array.from({ length: 250 }, createAgeSessionRefs());

    expect(second.filter((value) => first.has(value))).toEqual([]);
  });

  it('distinguishes two references minted in the same second', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T12:00:00.000Z'));
    const mint = createAgeSessionRefs();

    // The stamp is identical, so the randomness is doing all the work — which
    // is what the fifty bits are for.
    expect(mint()).not.toBe(mint());
  });
});

describe('the random half', () => {
  it('comes from the cryptographic source, and never falls back', () => {
    const drawn = vi.spyOn(crypto, 'getRandomValues');
    const random = vi.spyOn(Math, 'random');

    createAgeSessionRefs()();

    expect(drawn).toHaveBeenCalledTimes(1);
    expect(random).not.toHaveBeenCalled();
  });

  it('fails loudly rather than weakly when there is no cryptographic source', () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(() => {
      throw new Error('no cryptographic source');
    });

    // Nothing catches this on purpose: a reference drawn from a weaker source
    // would look exactly like a good one, and this one unlocks a feature. A
    // throw is the safe failure.
    expect(() => createAgeSessionRefs()()).toThrow('no cryptographic source');
  });

  it('reaches every symbol, with none favoured — the bias guard', () => {
    const mint = createAgeSessionRefs();
    const counts = new Map<string, number>();

    for (let index = 0; index < 1000; index += 1) {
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

  it('carries fifty bits, which is the number that matters', () => {
    // The strength is the ten random characters and not the reference's
    // length: the stamp is neither secret nor random. Thirty-two symbols is
    // five bits each.
    const random = createAgeSessionRefs()().slice(-10);

    expect(random).toHaveLength(10);
    expect(Math.log2(32) * random.length).toBe(50);
  });
});

describe('the counting generator, for tests that are clearer naming their sessions', () => {
  it('counts from one', () => {
    const mint = createCountingAgeSessionRefs();

    expect([mint(), mint()]).toEqual(['age-session-1', 'age-session-2']);
  });

  it('starts over for each generator, which is what makes a test repeatable', () => {
    expect(createCountingAgeSessionRefs()()).toBe(createCountingAgeSessionRefs()());
  });

  it('takes a prefix, so two of them in one test cannot be confused', () => {
    expect(createCountingAgeSessionRefs('other')()).toBe('other-1');
  });
});
