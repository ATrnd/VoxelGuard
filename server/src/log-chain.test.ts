/**
 * The chain, and every way of breaking it.
 *
 * Every tamper is probed in the failing direction, because a verification that
 * only ever sees intact chains proves nothing. The shapes are: an edited
 * payload, a forged source, a deleted entry, two entries swapped, a re-pointed
 * link, a deleted first entry, and — the one that gets through — a suffix
 * rehashed after an edit.
 *
 * No filesystem. These are pure functions and the point of keeping them apart
 * from `log.ts` is that they can be held to account without one.
 */

import { describe, expect, it } from 'vitest';

import type { LogEntry, LogPayload, LogSource } from '@voxel-guard/shared-types';

import { CHAIN_ANCHOR, canonicalBytes, hashEntry, verifyChain } from './log-chain.js';

/** A verification payload, as the server would record one. */
function verification(token: string): LogPayload {
  return {
    kind: 'verification',
    claimedToken: token,
    outcome: 'passed',
    checks: [
      { name: 'on_chain_agent_found', passed: true },
      { name: 'hash_matches_on_chain', passed: true },
    ],
  };
}

/**
 * Index into a chain under test.
 *
 * Throws rather than answering `undefined`: a missing entry here is a broken
 * test, not a condition the chain is supposed to handle, and the house rule
 * about never throwing for an expected condition is about the real modules.
 */
function at(entries: readonly LogEntry[], index: number): LogEntry {
  const entry = entries[index];
  if (entry === undefined) {
    throw new Error(`the test built no entry at index ${index}`);
  }
  return entry;
}

/**
 * The same entry with one part replaced.
 *
 * Built field by field rather than with a spread: `LogEntry.payload` is a
 * union, and spreading it widens every other field to optional, which the
 * compiler then refuses. Explicit is also clearer about what a tamper changed.
 */
function withPart(entry: LogEntry, part: Partial<LogEntry>): LogEntry {
  return {
    seq: part.seq ?? entry.seq,
    prev: part.prev ?? entry.prev,
    source: part.source ?? entry.source,
    payload: part.payload ?? entry.payload,
    hash: part.hash ?? entry.hash,
  };
}

/**
 * Build a well-formed chain of `count` entries, the way `log.ts` will.
 *
 * Deliberately not importing the real appender: these tests are about the chain
 * and must fail for a reason in `log-chain.ts` and nowhere else.
 */
function chainOf(count: number, source: LogSource = 'server-observed'): LogEntry[] {
  const entries: LogEntry[] = [];
  let prev = CHAIN_ANCHOR;
  for (let seq = 1; seq <= count; seq += 1) {
    const payload = verification(`token-${seq}`);
    const hash = hashEntry({ seq, prev, source, payload });
    entries.push({ seq, prev, source, payload, hash });
    prev = hash;
  }
  return entries;
}

/** Re-chain from `index` onwards, as somebody covering their tracks would. */
function rehashFrom(entries: readonly LogEntry[], index: number): LogEntry[] {
  const out: LogEntry[] = entries.map((entry) => withPart(entry, {}));
  for (let i = index; i < out.length; i += 1) {
    const current = at(out, i);
    const prev = i === 0 ? CHAIN_ANCHOR : at(out, i - 1).hash;
    const relinked = withPart(current, { prev });
    out[i] = withPart(relinked, {
      hash: hashEntry({
        seq: relinked.seq,
        prev: relinked.prev,
        source: relinked.source,
        payload: relinked.payload,
      }),
    });
  }
  return out;
}

describe('the bytes a hash is taken over', () => {
  it('does not depend on the order the fields were written in', () => {
    const payload = verification('token-1');
    const written = { seq: 1, prev: CHAIN_ANCHOR, source: 'server-observed', payload } as const;
    const reordered = { payload, source: 'server-observed', prev: CHAIN_ANCHOR, seq: 1 } as const;

    expect(canonicalBytes(written)).toBe(canonicalBytes(reordered));
    expect(hashEntry(written)).toBe(hashEntry(reordered));
  });

  it('keeps the order of the checks, which is part of what they say', () => {
    const forwards = canonicalBytes({
      seq: 1,
      prev: CHAIN_ANCHOR,
      source: 'server-observed',
      payload: {
        kind: 'verification',
        claimedToken: 't',
        outcome: 'failed',
        checks: [
          { name: 'a', passed: true },
          { name: 'b', passed: false },
        ],
      },
    });
    const backwards = canonicalBytes({
      seq: 1,
      prev: CHAIN_ANCHOR,
      source: 'server-observed',
      payload: {
        kind: 'verification',
        claimedToken: 't',
        outcome: 'failed',
        checks: [
          { name: 'b', passed: false },
          { name: 'a', passed: true },
        ],
      },
    });

    expect(forwards).not.toBe(backwards);
  });

  it('changes when any one of the four hashed fields changes', () => {
    const base = {
      seq: 1,
      prev: CHAIN_ANCHOR,
      source: 'server-observed',
      payload: verification('token-1'),
    } as const;
    const original = hashEntry(base);

    expect(hashEntry({ ...base, seq: 2 })).not.toBe(original);
    expect(hashEntry({ ...base, prev: 'f'.repeat(64) })).not.toBe(original);
    expect(hashEntry({ ...base, source: 'browser-reported' })).not.toBe(original);
    expect(hashEntry({ ...base, payload: verification('token-2') })).not.toBe(original);
  });

  it('gives the same payload two different hashes at two positions', () => {
    const payload = verification('token-1');
    const first = hashEntry({ seq: 1, prev: CHAIN_ANCHOR, source: 'server-observed', payload });
    const second = hashEntry({ seq: 2, prev: CHAIN_ANCHOR, source: 'server-observed', payload });

    expect(first).not.toBe(second);
  });
});

describe('a record that holds together', () => {
  it('is intact, and says how many entries it holds', () => {
    expect(verifyChain(chainOf(5))).toEqual({ outcome: 'intact', entries: 5 });
  });

  it('is intact when it holds nothing', () => {
    expect(verifyChain([])).toEqual({ outcome: 'intact', entries: 0 });
  });

  it('survives being reformatted with its fields in another order', () => {
    const reformatted = chainOf(3).map((entry) => ({
      hash: entry.hash,
      payload: entry.payload,
      source: entry.source,
      prev: entry.prev,
      seq: entry.seq,
    }));

    expect(verifyChain(reformatted)).toEqual({ outcome: 'intact', entries: 3 });
  });
});

describe('an entry that was edited', () => {
  it('is caught where it was edited', () => {
    const entries = chainOf(5);
    entries[2] = withPart(at(entries, 2), { payload: verification('tampered') });

    expect(verifyChain(entries)).toEqual({
      outcome: 'broken',
      at: 3,
      problem: 'contents-do-not-match-hash',
    });
  });

  it('is caught when only its source was forged', () => {
    const entries = chainOf(4);
    entries[1] = withPart(at(entries, 1), { source: 'browser-reported' });

    expect(verifyChain(entries)).toEqual({
      outcome: 'broken',
      at: 2,
      problem: 'contents-do-not-match-hash',
    });
  });

  it('names the earlier of two edits', () => {
    const entries = chainOf(6);
    entries[2] = withPart(at(entries, 2), { payload: verification('tampered-third') });
    entries[4] = withPart(at(entries, 4), { payload: verification('tampered-fifth') });

    expect(verifyChain(entries)).toEqual({
      outcome: 'broken',
      at: 3,
      problem: 'contents-do-not-match-hash',
    });
  });
});

describe('an entry that was taken out or moved', () => {
  it('names the position the removed entry should have held', () => {
    const entries = chainOf(5);
    entries.splice(2, 1);

    expect(verifyChain(entries)).toEqual({
      outcome: 'broken',
      at: 3,
      problem: 'position-missing',
    });
  });

  it('names the earlier of two swapped entries', () => {
    const entries = chainOf(5);
    const third = at(entries, 2);
    const fourth = at(entries, 3);
    entries[2] = fourth;
    entries[3] = third;

    expect(verifyChain(entries)).toEqual({
      outcome: 'broken',
      at: 3,
      problem: 'position-missing',
    });
  });

  it('catches a first entry that was deleted, because the chain is not anchored', () => {
    const entries = chainOf(4);
    entries.shift();

    expect(verifyChain(entries)).toEqual({
      outcome: 'broken',
      at: 1,
      problem: 'first-entry-not-anchored',
    });
  });

  it('catches a link re-pointed by somebody who remembered to rehash', () => {
    const entries = chainOf(5);
    const moved = withPart(at(entries, 3), { prev: at(entries, 1).hash });
    entries[3] = withPart(moved, {
      hash: hashEntry({
        seq: moved.seq,
        prev: moved.prev,
        source: moved.source,
        payload: moved.payload,
      }),
    });

    expect(verifyChain(entries)).toEqual({
      outcome: 'broken',
      at: 4,
      problem: 'link-points-elsewhere',
    });
  });
});

describe('the limit of what a file alone can prove', () => {
  /**
   * The one tamper that gets through, kept as a test so the limit is recorded
   * rather than discovered.
   *
   * Edit an entry and rehash every entry after it, and the record is internally
   * consistent — because that is all internal consistency can ever mean. The
   * entries are not the ones that were written and nothing in the file can say
   * so. This is exactly what `log-anchor` closes, by putting the latest hash
   * somewhere its holder cannot rewrite; until then an intact verdict means "no
   * careless tampering" and never "untampered".
   */
  it('reads a rehashed suffix as intact, which is why the anchor is needed', () => {
    const original = chainOf(5);
    const edited = original.map((entry) => withPart(entry, {}));
    edited[2] = withPart(at(edited, 2), { payload: verification('tampered') });

    const covered = rehashFrom(edited, 2);

    expect(verifyChain(covered)).toEqual({ outcome: 'intact', entries: 5 });
    expect(at(covered, 2).payload).not.toEqual(at(original, 2).payload);
    expect(at(covered, 4).hash).not.toBe(at(original, 4).hash);
  });

  it('still catches a suffix rehashed by somebody who forgot the first link', () => {
    const entries = chainOf(5);
    entries[0] = withPart(at(entries, 0), { payload: verification('tampered') });

    expect(verifyChain(rehashFrom(entries, 1))).toEqual({
      outcome: 'broken',
      at: 1,
      problem: 'contents-do-not-match-hash',
    });
  });
});
