/**
 * What the chain is allowed to say about the record.
 *
 * The one judgement in the anchor, and the only place that can call a record
 * rewritten — so every outcome is probed, and the accusation is probed hardest.
 * Pure: no node, no key, no file.
 */

import { describe, expect, it } from 'vitest';

import type { Anchor, AnchorFacts, LogEntry, LogPayload } from '@voxel-guard/shared-types';

import { anchorStanding, type ChainAnswer, type LatestAnchor } from './anchor-standing.js';
import { CHAIN_ANCHOR, hashEntry, verifyChain } from './log-chain.js';

/** A verification payload, as the server would record one. */
function verification(token: string): LogPayload {
  return {
    kind: 'verification',
    claimedToken: token,
    outcome: 'passed',
    checks: [{ name: 'on_chain_agent_found', passed: true }],
  };
}

function at(entries: readonly LogEntry[], index: number): LogEntry {
  const entry = entries[index];
  if (entry === undefined) {
    throw new Error(`the test built no entry at index ${index}`);
  }
  return entry;
}

function withPart(entry: LogEntry, part: Partial<LogEntry>): LogEntry {
  return {
    seq: part.seq ?? entry.seq,
    prev: part.prev ?? entry.prev,
    source: part.source ?? entry.source,
    payload: part.payload ?? entry.payload,
    hash: part.hash ?? entry.hash,
  };
}

/** A well-formed chain, the way `log.ts` writes one. */
function chainOf(count: number): LogEntry[] {
  const entries: LogEntry[] = [];
  let prev = CHAIN_ANCHOR;
  for (let seq = 1; seq <= count; seq += 1) {
    const payload = verification(`token-${seq}`);
    const source = 'server-observed' as const;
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

const TRANSACTION = 'c'.repeat(64);

/** An index line for the entry at `seq` of `entries`. */
function indexed(entries: readonly LogEntry[], seq: number): Anchor {
  const entry = entries.find((candidate) => candidate.seq === seq);
  if (entry === undefined) {
    throw new Error(`the test built no entry at position ${seq}`);
  }
  return { seq, hash: entry.hash, transaction: TRANSACTION };
}

function factsOf(anchor: Anchor): AnchorFacts {
  return { version: 1, seq: anchor.seq, hash: anchor.hash, previous: null };
}

/** The ordinary case: the chain holds exactly what the index says it does. */
function confirmed(anchor: Anchor): LatestAnchor {
  return { anchor, onChain: { outcome: 'registered', facts: factsOf(anchor) } };
}

describe('nothing anchored', () => {
  it('says so for a record with entries', () => {
    expect(anchorStanding(chainOf(3), null)).toEqual({ outcome: 'none' });
  });

  it('says so for an empty record', () => {
    expect(anchorStanding([], null)).toEqual({ outcome: 'none' });
  });
});

describe('a record that matches its anchor', () => {
  it('reports the position proven, the transaction, and what lies beyond it', () => {
    const entries = chainOf(7);

    expect(anchorStanding(entries, confirmed(indexed(entries, 4)))).toEqual({
      outcome: 'anchored',
      seq: 4,
      hash: at(entries, 3).hash,
      transaction: TRANSACTION,
      beyond: 3,
    });
  });

  it('counts nothing beyond when the anchor is at the latest entry', () => {
    const entries = chainOf(5);
    const standing = anchorStanding(entries, confirmed(indexed(entries, 5)));

    expect(standing).toEqual({
      outcome: 'anchored',
      seq: 5,
      hash: at(entries, 4).hash,
      transaction: TRANSACTION,
      beyond: 0,
    });
  });

  it('believes the chain rather than the index when the two disagree', () => {
    // The index is a convenience its holder can edit; the chain is the point of
    // the whole exercise. An index line claiming the wrong hash must not be
    // able to talk the standing into agreeing with it.
    const entries = chainOf(4);
    const real = indexed(entries, 4);
    const lying: Anchor = { seq: 4, hash: 'f'.repeat(64), transaction: TRANSACTION };

    expect(
      anchorStanding(entries, {
        anchor: lying,
        onChain: { outcome: 'registered', facts: factsOf(real) },
      }),
    ).toEqual({
      outcome: 'anchored',
      seq: 4,
      hash: real.hash,
      transaction: TRANSACTION,
      beyond: 0,
    });
  });
});

describe('a record the chain contradicts', () => {
  it('reports the rewritten-and-rehashed record that verifies as intact', () => {
    // The whole reason the anchor exists. `log-chain.test.ts` keeps the other
    // half of this as a passing test: the file alone cannot tell.
    const original = chainOf(5);
    const anchor = indexed(original, 5);

    const edited = original.map((entry) => withPart(entry, {}));
    edited[2] = withPart(at(edited, 2), { payload: verification('tampered') });
    const covered = rehashFrom(edited, 2);

    expect(verifyChain(covered)).toEqual({ outcome: 'intact', entries: 5 });
    expect(anchorStanding(covered, confirmed(anchor))).toEqual({
      outcome: 'contradicted',
      seq: 5,
      transaction: TRANSACTION,
    });
  });

  it('reports a record shorter than its anchor', () => {
    const entries = chainOf(6);
    const anchor = indexed(entries, 6);

    expect(anchorStanding(entries.slice(0, 3), confirmed(anchor))).toEqual({
      outcome: 'contradicted',
      seq: 6,
      transaction: TRANSACTION,
    });
  });

  it('reports an empty record that was once anchored', () => {
    const entries = chainOf(2);

    expect(anchorStanding([], confirmed(indexed(entries, 2)))).toEqual({
      outcome: 'contradicted',
      seq: 2,
      transaction: TRANSACTION,
    });
  });

  it('reports a record whose anchored entry was removed, leaving a gap', () => {
    // The entry at the anchored position is gone and the ones after it kept
    // their own positions, so counting into the record would find the wrong
    // entry. It is found by its own position instead.
    const entries = chainOf(5);
    const anchor = indexed(entries, 3);
    const without = entries.filter((entry) => entry.seq !== 3);

    expect(anchorStanding(without, confirmed(anchor))).toEqual({
      outcome: 'contradicted',
      seq: 3,
      transaction: TRANSACTION,
    });
  });

  it('is not talked out of it by an index line that agrees with the record', () => {
    // Tamper with the record *and* fix up the index to match: the chain still
    // holds the hash that was really anchored, and still disagrees.
    const original = chainOf(4);
    const covered = rehashFrom(
      original.map((entry, index) =>
        index === 1 ? withPart(entry, { payload: verification('tampered') }) : entry,
      ),
      1,
    );
    const matchingIndex: Anchor = { seq: 4, hash: at(covered, 3).hash, transaction: TRANSACTION };

    expect(
      anchorStanding(covered, {
        anchor: matchingIndex,
        onChain: { outcome: 'registered', facts: factsOf(indexed(original, 4)) },
      }),
    ).toEqual({ outcome: 'contradicted', seq: 4, transaction: TRANSACTION });
  });
});

describe('an anchor the chain could not confirm', () => {
  const unreachable: ChainAnswer = {
    outcome: 'unavailable',
    reason: 'the node did not answer in time',
  };

  it('carries the reason and claims nothing either way', () => {
    const entries = chainOf(4);
    const standing = anchorStanding(entries, {
      anchor: indexed(entries, 4),
      onChain: unreachable,
    });

    expect(standing).toEqual({
      outcome: 'unconfirmed',
      reason: 'the node did not answer in time',
    });
    expect(standing).not.toHaveProperty('seq');
    expect(standing).not.toHaveProperty('hash');
    expect(standing).not.toHaveProperty('transaction');
  });

  it('does not accuse a record that happens to be tampered with', () => {
    // Not knowing is not evidence. A record could be rewritten and this still
    // must not say so, because nothing was read from the chain to say it with.
    const original = chainOf(5);
    const anchor = indexed(original, 5);
    const covered = rehashFrom(
      original.map((entry, index) =>
        index === 1 ? withPart(entry, { payload: verification('tampered') }) : entry,
      ),
      1,
    );

    expect(anchorStanding(covered, { anchor, onChain: unreachable })).toEqual({
      outcome: 'unconfirmed',
      reason: 'the node did not answer in time',
    });
  });

  it('reports an index pointing at something that is not an anchor', () => {
    // The index is wrong, which says nothing about the record. Reported in our
    // own words rather than whatever the read-back complained about.
    const entries = chainOf(3);
    const standing = anchorStanding(entries, {
      anchor: indexed(entries, 3),
      onChain: { outcome: 'not-an-anchor', reason: 'the registered data is not an anchor' },
    });

    expect(standing).toEqual({
      outcome: 'unconfirmed',
      reason: 'the anchored transaction does not hold an anchor',
    });
  });
});

describe('what an anchor covers, and what it does not', () => {
  it('proves its prefix and counts the entries it does not reach', () => {
    const entries = chainOf(7);

    expect(anchorStanding(entries, confirmed(indexed(entries, 4)))).toMatchObject({
      outcome: 'anchored',
      seq: 4,
      beyond: 3,
    });
  });

  it('still reports its prefix when a later entry is broken', () => {
    // A break beyond the anchor is the verdict's business. The anchor is not
    // weakened by it: the entries it covers are still the ones that were
    // written, and saying otherwise would make the two readings fight.
    const entries = chainOf(6);
    const anchor = indexed(entries, 4);
    const damaged = entries.map((entry) =>
      entry.seq === 6 ? withPart(entry, { payload: verification('edited') }) : entry,
    );

    expect(verifyChain(damaged)).toEqual({
      outcome: 'broken',
      at: 6,
      problem: 'contents-do-not-match-hash',
    });
    expect(anchorStanding(damaged, confirmed(anchor))).toEqual({
      outcome: 'anchored',
      seq: 4,
      hash: at(entries, 3).hash,
      transaction: TRANSACTION,
      beyond: 2,
    });
  });

  it('is unmoved by entries appended after it', () => {
    const entries = chainOf(3);
    const anchor = indexed(entries, 3);
    const grown = chainOf(9);

    // The first three entries of a longer chain built the same way are the same
    // entries, so the anchor over them still holds.
    expect(anchorStanding(grown, confirmed(anchor))).toEqual({
      outcome: 'anchored',
      seq: 3,
      hash: at(entries, 2).hash,
      transaction: TRANSACTION,
      beyond: 6,
    });
  });
});
