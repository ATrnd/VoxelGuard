/**
 * Anchoring wired to the server: that it cannot cost the work anything, and
 * that reading a standing never turns an outage into an accusation.
 *
 * No node and no key: the submitter is the seam.
 */

import { describe, expect, it } from 'vitest';

import type { Anchor, LogEntry, LogPayload } from '@voxel-guard/shared-types';

import { anchorBytes } from './anchor-bytes.js';
import type { AnchorIndex } from './anchor-index.js';
import { createAnchoring, createStandingReader } from './anchoring.js';
import type { AnchorSubmitter, AnchorWriter, AnchorWriting, RegisteredData } from './anchor.js';
import { hashEntry, CHAIN_ANCHOR } from './log-chain.js';

function verification(token: string): LogPayload {
  return {
    kind: 'verification',
    claimedToken: token,
    outcome: 'passed',
    checks: [{ name: 'on_chain_agent_found', passed: true }],
  };
}

/** A well-formed chain, as `log.ts` writes one. */
function chainOf(count: number): LogEntry[] {
  const entries: LogEntry[] = [];
  let prev = CHAIN_ANCHOR;
  for (let seq = 1; seq <= count; seq += 1) {
    const payload = verification(`token-${String(seq)}`);
    const source = 'server-observed' as const;
    const hash = hashEntry({ seq, prev, source, payload });
    entries.push({ seq, prev, source, payload, hash });
    prev = hash;
  }
  return entries;
}

const TRANSACTION = 'c'.repeat(64);

function writerThat(write: () => Promise<AnchorWriting>): AnchorWriter {
  return { write };
}

describe('anchoring after the work', () => {
  it('returns at once, before the write has finished', async () => {
    let finished = false;
    const anchoring = createAnchoring(
      writerThat(async () => {
        await Promise.resolve();
        finished = true;
        return { outcome: 'nothing-to-anchor' };
      }),
      () => undefined,
    );

    anchoring.after();

    // The whole guarantee: the caller is already past this line.
    expect(finished).toBe(false);
    await anchoring.drained();
    expect(finished).toBe(true);
  });

  it('reports a write that failed, in the reason the writer gave', async () => {
    const said: string[] = [];
    const anchoring = createAnchoring(
      writerThat(() =>
        Promise.resolve({ outcome: 'failed', reason: 'the anchor did not finalise in time' }),
      ),
      (message) => said.push(message),
    );

    anchoring.after();
    await anchoring.drained();

    expect(said).toEqual(['the record was not anchored: the anchor did not finalise in time']);
  });

  it('says nothing when there was nothing to anchor', async () => {
    const said: string[] = [];
    const anchoring = createAnchoring(
      writerThat(() => Promise.resolve({ outcome: 'nothing-to-anchor' })),
      (message) => said.push(message),
    );

    anchoring.after();
    await anchoring.drained();

    // An empty record is not a failure, and reporting it would cry wolf.
    expect(said).toEqual([]);
  });

  it('reports a write that rejected, and does not rethrow it', async () => {
    const said: string[] = [];
    const anchoring = createAnchoring(
      writerThat(() => Promise.reject(new Error('node at 10.0.0.1:20000 refused'))),
      (message) => said.push(message),
    );

    expect(() => anchoring.after()).not.toThrow();
    await anchoring.drained();

    expect(said).toEqual(['anchoring the record failed']);
    // The thrown message could carry an address. The report is ours.
    expect(said.join()).not.toContain('10.0.0.1');
  });

  it('reports a write that threw before returning a promise, and does not rethrow', async () => {
    const said: string[] = [];
    const anchoring = createAnchoring(
      {
        write: () => {
          throw new Error('synchronous');
        },
      },
      (message) => said.push(message),
    );

    expect(() => anchoring.after()).not.toThrow();
    await anchoring.drained();

    expect(said).toEqual(['anchoring the record failed']);
  });

  it('lets a shutdown wait for several writes, and one failure does not strand the rest', async () => {
    const said: string[] = [];
    let done = 0;
    const anchoring = createAnchoring(
      writerThat(() => {
        done += 1;
        return done === 1
          ? Promise.reject(new Error('the first one failed'))
          : Promise.resolve({ outcome: 'nothing-to-anchor' });
      }),
      (message) => said.push(message),
    );

    anchoring.after();
    anchoring.after();
    anchoring.after();
    await anchoring.drained();

    expect(done).toBe(3);
    expect(said).toEqual(['anchoring the record failed']);
  });
});

describe('reading what the chain says', () => {
  function indexOf(anchor: Anchor | null): Pick<AnchorIndex, 'latest'> {
    return { latest: () => Promise.resolve({ outcome: 'ok', value: anchor }) };
  }

  function submitterThat(
    registered: () => Promise<RegisteredData>,
  ): Pick<AnchorSubmitter, 'registered'> {
    return { registered };
  }

  /** The bytes a real anchor over `entries` would have carried. */
  function bytesFor(entries: readonly LogEntry[], seq: number): Uint8Array {
    const at = entries.find((entry) => entry.seq === seq);
    if (at === undefined) {
      throw new Error(`the test built no entry at ${String(seq)}`);
    }
    const built = anchorBytes({ version: 1, seq, hash: at.hash, previous: null });
    if (built.outcome !== 'ok') {
      throw new Error('the test could not build bytes');
    }
    return built.value;
  }

  it('says nothing is anchored when the index holds nothing', async () => {
    const reader = createStandingReader({
      index: indexOf(null),
      submitter: submitterThat(() => Promise.reject(new Error('never asked'))),
      timeoutMs: 50,
    });

    expect(await reader.standing(chainOf(3))).toEqual({ outcome: 'none' });
  });

  it('reads an anchored record off the chain', async () => {
    const entries = chainOf(6);
    const reader = createStandingReader({
      index: indexOf({ seq: 4, hash: 'ignored'.padEnd(64, '0'), transaction: TRANSACTION }),
      submitter: submitterThat(() =>
        Promise.resolve({ state: 'final', data: bytesFor(entries, 4) }),
      ),
      timeoutMs: 50,
    });

    expect(await reader.standing(entries)).toEqual({
      outcome: 'anchored',
      seq: 4,
      hash: entries[3]?.hash,
      transaction: TRANSACTION,
      beyond: 2,
    });
  });

  it('is unconfirmed when the node does not answer in time', async () => {
    const reader = createStandingReader({
      index: indexOf({ seq: 2, hash: 'a'.repeat(64), transaction: TRANSACTION }),
      // Never answers at all.
      submitter: submitterThat(() => new Promise<RegisteredData>(() => undefined)),
      timeoutMs: 20,
    });

    expect(await reader.standing(chainOf(2))).toEqual({
      outcome: 'unconfirmed',
      reason: 'the chain could not be asked about the anchor',
    });
  });

  it('is unconfirmed when asking the node throws', async () => {
    const reader = createStandingReader({
      index: indexOf({ seq: 2, hash: 'a'.repeat(64), transaction: TRANSACTION }),
      submitter: submitterThat(() => Promise.reject(new Error('grpc said no'))),
      timeoutMs: 50,
    });

    const standing = await reader.standing(chainOf(2));

    expect(standing).toEqual({
      outcome: 'unconfirmed',
      reason: 'the chain could not be asked about the anchor',
    });
    expect(JSON.stringify(standing)).not.toContain('grpc');
  });

  it('is unconfirmed while the transaction has not finalised', async () => {
    const reader = createStandingReader({
      index: indexOf({ seq: 2, hash: 'a'.repeat(64), transaction: TRANSACTION }),
      submitter: submitterThat(() => Promise.resolve({ state: 'waiting' })),
      timeoutMs: 50,
    });

    expect(await reader.standing(chainOf(2))).toEqual({
      outcome: 'unconfirmed',
      reason: 'the anchor has not finalised yet',
    });
  });

  it('is unconfirmed when the index cannot be read, and never says nothing is anchored', async () => {
    const reader = createStandingReader({
      index: {
        latest: () =>
          Promise.resolve({ outcome: 'unavailable', reason: 'the anchor index could not be read' }),
      },
      submitter: submitterThat(() => Promise.reject(new Error('never asked'))),
      timeoutMs: 50,
    });

    expect(await reader.standing(chainOf(2))).toEqual({
      outcome: 'unconfirmed',
      reason: 'the anchor index could not be read',
    });
  });

  it('is unconfirmed when the transaction is not an anchor at all', async () => {
    const reader = createStandingReader({
      index: indexOf({ seq: 2, hash: 'a'.repeat(64), transaction: TRANSACTION }),
      submitter: submitterThat(() => Promise.resolve({ state: 'final-not-data' })),
      timeoutMs: 50,
    });

    expect(await reader.standing(chainOf(2))).toMatchObject({ outcome: 'unconfirmed' });
  });

  it('is unconfirmed when the registered bytes are not ours to read', async () => {
    const reader = createStandingReader({
      index: indexOf({ seq: 2, hash: 'a'.repeat(64), transaction: TRANSACTION }),
      submitter: submitterThat(() =>
        Promise.resolve({ state: 'final', data: new TextEncoder().encode('somebody else') }),
      ),
      timeoutMs: 50,
    });

    // The reason is the standing's own wording, not the byte reader's: by the
    // time a reader sees this, what matters is that the anchor is not ours to
    // read, and `anchor-standing.ts` says that in one voice.
    expect(await reader.standing(chainOf(2))).toEqual({
      outcome: 'unconfirmed',
      reason: 'the anchored transaction does not hold an anchor',
    });
  });

  it('contradicts a record the chain disagrees with, and reads the chain not the index', async () => {
    // The index is doctored to agree with the tampered record; the chain still
    // holds the hash that was really anchored.
    const original = chainOf(4);
    const tampered = chainOf(4).map((entry) =>
      entry.seq === 4 ? { ...entry, hash: 'f'.repeat(64) } : entry,
    );
    const reader = createStandingReader({
      index: indexOf({ seq: 4, hash: 'f'.repeat(64), transaction: TRANSACTION }),
      submitter: submitterThat(() =>
        Promise.resolve({ state: 'final', data: bytesFor(original, 4) }),
      ),
      timeoutMs: 50,
    });

    expect(await reader.standing(tampered)).toEqual({
      outcome: 'contradicted',
      seq: 4,
      transaction: TRANSACTION,
    });
  });
});
