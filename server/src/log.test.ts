/**
 * The log file, including the cases that only matter after a crash or under
 * load.
 *
 * Real files in a temporary directory, like `ledger.test.ts`: the point of this
 * module is that the file is the truth, and a stand-in for the filesystem would
 * test the stand-in. Each case gets its own path so none can see another's.
 */

import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { LogEntry, LogPayload } from '@voxel-guard/shared-types';

import { CHAIN_ANCHOR, hashEntry, verifyChain } from './log-chain.js';
import { createTrustLog, LOG_PATH } from './log.js';

let directory: string;
let path: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'voxel-guard-log-'));
  path = join(directory, '.log.jsonl');
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

/** A verification payload, as `/verify` will offer one. */
function verification(token: string): LogPayload {
  return {
    kind: 'verification',
    claimedToken: token,
    outcome: 'passed',
    checks: [
      { name: 'on_chain_agent_found', passed: true },
      { name: 'badge_well_formed', passed: true },
    ],
  };
}

/** Record one payload and insist it worked, so a test reads as what it checks. */
async function recorded(
  log: ReturnType<typeof createTrustLog>,
  payload: LogPayload,
): Promise<LogEntry> {
  const outcome = await log.record(payload);
  if (outcome.outcome !== 'ok') {
    throw new Error(`expected a recorded entry, got ${outcome.outcome}: ${outcome.reason}`);
  }
  return outcome.value;
}

/** Read and insist it worked. */
async function viewed(log: ReturnType<typeof createTrustLog>) {
  const outcome = await log.read();
  if (outcome.outcome !== 'ok') {
    throw new Error(`expected a readable log, got ${outcome.outcome}: ${outcome.reason}`);
  }
  return outcome.value;
}

describe('where the record lives', () => {
  it('is derived from the module location, which is what makes it absolute', () => {
    // This test sits beside `log.ts`, so the same expression here must land on
    // the same file. That is the whole guarantee: the path comes from where the
    // module is installed and never from where the process was started, so no
    // working directory can send the record somewhere else.
    expect(LOG_PATH).toBe(fileURLToPath(new URL('../.log.jsonl', import.meta.url)));
    expect(isAbsolute(LOG_PATH)).toBe(true);
    expect(LOG_PATH.endsWith('.log.jsonl')).toBe(true);
  });
});

describe('appending', () => {
  it('anchors the first entry and numbers it one', async () => {
    const log = createTrustLog(path);
    const entry = await recorded(log, verification('token-1'));

    expect(entry.seq).toBe(1);
    expect(entry.prev).toBe(CHAIN_ANCHOR);
    expect(entry.hash).toBe(
      hashEntry({ seq: 1, prev: CHAIN_ANCHOR, source: 'server-observed', payload: entry.payload }),
    );
  });

  it('carries the previous entry hash into the next entry', async () => {
    const log = createTrustLog(path);
    const first = await recorded(log, verification('token-1'));
    const second = await recorded(log, verification('token-2'));

    expect(second.seq).toBe(2);
    expect(second.prev).toBe(first.hash);
  });

  it('stamps every entry as observed by the server, and never as reported', async () => {
    const log = createTrustLog(path);
    await recorded(log, verification('token-1'));
    await recorded(log, { kind: 'delivery', order: 'order-1', what: 'kept' });

    const { entries } = await viewed(log);
    expect(entries.map((entry) => entry.source)).toEqual(['server-observed', 'server-observed']);
  });

  it('writes one JSON object per line', async () => {
    const log = createTrustLog(path);
    await recorded(log, verification('token-1'));
    await recorded(log, verification('token-2'));

    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(() => JSON.parse(line) as unknown).not.toThrow();
    }
  });

  it('continues an existing record rather than starting a second one', async () => {
    const first = await recorded(createTrustLog(path), verification('token-1'));
    // A new instance is a restarted server reaching the same file.
    const second = await recorded(createTrustLog(path), verification('token-2'));

    expect(second.seq).toBe(2);
    expect(second.prev).toBe(first.hash);
    expect((await viewed(createTrustLog(path))).verdict).toEqual({ outcome: 'intact', entries: 2 });
  });
});

describe('reading', () => {
  it('treats a file that does not exist as an empty record', async () => {
    const view = await viewed(createTrustLog(join(directory, 'nothing-here.jsonl')));

    expect(view.entries).toEqual([]);
    expect(view.verdict).toEqual({ outcome: 'intact', entries: 0 });
  });

  it('treats a file holding nothing as an empty record', async () => {
    await writeFile(path, '', 'utf8');
    const view = await viewed(createTrustLog(path));

    expect(view.verdict).toEqual({ outcome: 'intact', entries: 0 });
  });

  it('answers an outage for a file it cannot read, and never an empty record', async () => {
    // A directory where a file should be: unreadable for a reason no permission
    // change can make flaky.
    const unreadable = join(directory, 'in-the-way');
    await mkdir(unreadable);

    const outcome = await createTrustLog(unreadable).read();

    expect(outcome.outcome).toBe('unavailable');
    if (outcome.outcome === 'unavailable') {
      expect(outcome.reason).toBe('the log could not be read');
    }
  });

  it('reads a record it wrote as intact', async () => {
    const log = createTrustLog(path);
    for (const token of ['a', 'b', 'c', 'd']) {
      await recorded(log, verification(token));
    }

    expect((await viewed(log)).verdict).toEqual({ outcome: 'intact', entries: 4 });
  });
});

describe('where the record has got to', () => {
  it('answers the latest entry position and its stored hash', async () => {
    const log = createTrustLog(path);
    let last: LogEntry | undefined;
    for (const token of ['a', 'b', 'c', 'd', 'e']) {
      last = await recorded(log, verification(token));
    }

    const outcome = await log.head();
    expect(outcome).toEqual({ outcome: 'ok', value: { seq: 5, hash: last?.hash } });
  });

  it('answers position zero and the fixed starting value for an empty record', async () => {
    const outcome = await createTrustLog(path).head();

    expect(outcome).toEqual({ outcome: 'ok', value: { seq: 0, hash: CHAIN_ANCHOR } });
  });

  it('moves on when a further entry is recorded', async () => {
    const log = createTrustLog(path);
    await recorded(log, verification('a'));
    const before = await log.head();

    const second = await recorded(log, verification('b'));
    const after = await log.head();

    expect(before).toEqual({ outcome: 'ok', value: { seq: 1, hash: second.prev } });
    expect(after).toEqual({ outcome: 'ok', value: { seq: 2, hash: second.hash } });
  });

  it('answers an outage for a record it cannot read, and never a head', async () => {
    const unreadable = join(directory, 'in-the-way');
    await mkdir(unreadable);

    const outcome = await createTrustLog(unreadable).head();

    expect(outcome).toEqual({ outcome: 'unavailable', reason: 'the log could not be read' });
  });

  it('answers an outage rather than a head taken from a damaged prefix', async () => {
    // The entries before the damage are a prefix and not a record. Offering the
    // second as the latest would invite anchoring a position that is not the
    // end, pinning a record that reads broken to a hash that reads sound.
    const log = createTrustLog(path);
    await recorded(log, verification('a'));
    await recorded(log, verification('b'));
    await appendFile(path, '{"seq":3,"prev":"abc","sour', 'utf8');

    expect(await log.head()).toEqual({
      outcome: 'unavailable',
      reason: 'the log could not be read',
    });
  });

  it('answers the stored hash of an edited latest entry, and does not rehash it', async () => {
    // The head is what the record *claims*; testing the claim is verification's
    // job. A head that rehashed would launder the edit into an anchor and make
    // the anchor agree with the tampering it exists to catch.
    const log = createTrustLog(path);
    await recorded(log, verification('a'));
    const second = await recorded(log, verification('b'));

    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    const edited: LogEntry = { ...second, payload: verification('tampered') };
    await writeFile(path, `${lines[0] ?? ''}\n${JSON.stringify(edited)}\n`, 'utf8');

    const outcome = await log.head();

    expect(outcome).toEqual({ outcome: 'ok', value: { seq: 2, hash: second.hash } });
    expect(hashEntry(edited)).not.toBe(second.hash);
    expect((await viewed(log)).verdict).toEqual({
      outcome: 'broken',
      at: 2,
      problem: 'contents-do-not-match-hash',
    });
  });
});

describe('a line that is not an entry', () => {
  it('is reported as a break, not skipped, when a write was cut short', async () => {
    const log = createTrustLog(path);
    await recorded(log, verification('token-1'));
    await recorded(log, verification('token-2'));
    // What a process dying mid-append leaves behind.
    await appendFile(path, '{"seq":3,"prev":"abc","sour', 'utf8');

    const view = await viewed(log);
    expect(view.verdict).toEqual({ outcome: 'broken', at: 3, problem: 'entry-unreadable' });
    expect(view.entries).toHaveLength(2);
  });

  it('is reported when the line parses but is not an entry', async () => {
    const log = createTrustLog(path);
    await recorded(log, verification('token-1'));
    await appendFile(path, `${JSON.stringify({ seq: 2, prev: 'x' })}\n`, 'utf8');

    expect((await viewed(log)).verdict).toEqual({
      outcome: 'broken',
      at: 2,
      problem: 'entry-unreadable',
    });
  });

  it('is outranked by a break that comes before it', async () => {
    const log = createTrustLog(path);
    await recorded(log, verification('token-1'));
    await recorded(log, verification('token-2'));
    await recorded(log, verification('token-3'));

    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    const second = JSON.parse(lines[1] ?? '') as LogEntry;
    const edited = { ...second, prev: second.prev, hash: 'f'.repeat(64) };
    await writeFile(
      path,
      `${lines[0] ?? ''}\n${JSON.stringify(edited)}\n${lines[2] ?? ''}\nnot-an-entry\n`,
      'utf8',
    );

    expect((await viewed(log)).verdict).toEqual({
      outcome: 'broken',
      at: 2,
      problem: 'contents-do-not-match-hash',
    });
  });

  it('is not appended onto, because that would bury the break', async () => {
    const log = createTrustLog(path);
    await recorded(log, verification('token-1'));
    await appendFile(path, 'half a line', 'utf8');

    const outcome = await log.record(verification('token-2'));
    expect(outcome.outcome).toBe('unavailable');
  });
});

describe('two records written at once', () => {
  it('never gives two entries the same place in the chain', async () => {
    const log = createTrustLog(path);
    const tokens = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

    const entries = await Promise.all(tokens.map((token) => recorded(log, verification(token))));

    expect([...entries].map((entry) => entry.seq).sort((x, y) => x - y)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    const view = await viewed(log);
    expect(view.verdict).toEqual({ outcome: 'intact', entries: 8 });
  });

  it('keeps a long run of concurrent records in one unbroken chain', async () => {
    const log = createTrustLog(path);
    const many = Array.from({ length: 25 }, (_, index) => verification(`token-${index}`));

    await Promise.all(many.map((payload) => recorded(log, payload)));

    expect((await viewed(log)).verdict).toEqual({ outcome: 'intact', entries: 25 });
  });

  /**
   * The probe above is only worth anything if an unserialised append would fail
   * it, so here is one that does.
   *
   * This is deliberately *not* a switch on the real log — a code path that
   * exists only to be broken is the demo-only code `openspec/config.yaml`
   * forbids. It is a naive appender written here, doing exactly what `record`
   * would do without a queue: read the last entry, then write. Every one of
   * them reads before any of them writes, so they all claim the same place.
   */
  it('forks when the append is not serialised, which is what makes the probe above mean something', async () => {
    const naive = async (payload: LogPayload): Promise<void> => {
      const text = await readFile(path, 'utf8').catch(() => '');
      const lines = text.trim() === '' ? [] : text.trim().split('\n');
      const last = lines.length === 0 ? null : (JSON.parse(lines.at(-1) ?? '') as LogEntry);
      const seq = last === null ? 1 : last.seq + 1;
      const prev = last === null ? CHAIN_ANCHOR : last.hash;
      const source = 'server-observed' as const;
      const entry: LogEntry = {
        seq,
        prev,
        source,
        payload,
        hash: hashEntry({ seq, prev, source, payload }),
      };
      await appendFile(path, `${JSON.stringify(entry)}\n`, 'utf8');
    };

    await writeFile(path, '', 'utf8');
    await Promise.all(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((t) => naive(verification(t))));

    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    const entries = lines.map((line) => JSON.parse(line) as LogEntry);
    const positions = entries.map((entry) => entry.seq);

    expect(new Set(positions).size).toBeLessThan(positions.length);
    expect(verifyChain(entries).outcome).toBe('broken');
  });
});

describe('what the record will not hold', () => {
  it('refuses a payload carrying a URL, and says so without repeating it', async () => {
    const log = createTrustLog(path);
    const outcome = await log.record({
      kind: 'delivery',
      order: 'order-1',
      what: 'refused',
      reason: 'could not reach http://127.0.0.1:4000/report',
    });

    expect(outcome.outcome).toBe('refused');
    if (outcome.outcome === 'refused') {
      expect(outcome.reason).toContain('a URL');
      expect(outcome.reason).not.toContain('127.0.0.1');
      expect(outcome.reason).not.toContain('http');
    }
    expect((await viewed(log)).entries).toEqual([]);
  });

  it('refuses a payload carrying something shaped like an account address', async () => {
    const address = '3XSLuJcXg6xEua6iBPnWacc3iWh93yEDMCqX8FbE3RDSbEnT9P';
    expect(address).toHaveLength(50);

    const log = createTrustLog(path);
    const outcome = await log.record(verification(address));

    expect(outcome.outcome).toBe('refused');
    if (outcome.outcome === 'refused') {
      expect(outcome.reason).toContain('an account address');
      expect(outcome.reason).not.toContain(address);
    }
    expect((await viewed(log)).entries).toEqual([]);
  });

  it('records a transaction hash, which is not an account address', async () => {
    const transaction = 'b6c67b6dc12e4f8a'.repeat(4);
    expect(transaction).toHaveLength(64);

    const entry = await recorded(createTrustLog(path), {
      kind: 'payment',
      order: 'order-1',
      amountAtomic: '1000000',
      outcome: 'paid',
      transaction,
    });

    expect(entry.payload).toMatchObject({ transaction });
  });

  it('refuses a payload larger than it accepts', async () => {
    const log = createTrustLog(path);
    const outcome = await log.record({
      kind: 'verification',
      claimedToken: 'token-1',
      outcome: 'failed',
      checks: Array.from({ length: 2000 }, (_, index) => ({
        name: `check_number_${index}`,
        passed: false,
      })),
    });

    expect(outcome.outcome).toBe('refused');
    if (outcome.outcome === 'refused') {
      expect(outcome.reason).toContain('larger than it accepts');
    }
    expect((await viewed(log)).entries).toEqual([]);
  });

  it('lets a whole round of real payloads through', async () => {
    const log = createTrustLog(path);
    const round: readonly LogPayload[] = [
      {
        kind: 'verification',
        claimedToken: '1309',
        outcome: 'failed',
        checks: [{ name: 'badge_well_formed', passed: false }],
      },
      { kind: 'verification', claimedToken: '1309', outcome: 'unavailable', reason: 'registry' },
      {
        kind: 'payment',
        order: 'order-1',
        amountAtomic: '1000000',
        outcome: 'paid',
        transaction: 'a'.repeat(64),
      },
      {
        kind: 'payment',
        order: 'order-2',
        amountAtomic: '1000000',
        outcome: 'refused',
        reason: 'already attempted',
      },
      { kind: 'delivery', order: 'order-1', what: 'kept' },
      { kind: 'delivery', order: 'order-1', what: 'served', form: 'view' },
      { kind: 'delivery', order: 'order-1', what: 'served', form: 'download' },
      { kind: 'delivery', order: 'order-3', what: 'refused', reason: 'nothing was bought' },
    ];

    for (const payload of round) {
      await recorded(log, payload);
    }

    const view = await viewed(log);
    expect(view.verdict).toEqual({ outcome: 'intact', entries: round.length });
    expect(JSON.stringify(view.entries)).not.toContain('://');
  });
});
