/**
 * The ledger, including the cases that only matter after a crash.
 *
 * Real files in a temporary directory: the whole point of this module is that
 * it survives the process stopping, and a stand-in for the filesystem would
 * test the stand-in. Each case gets its own path so none can see another's.
 */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  awaitsResolution,
  blocksAnotherAttempt,
  createLedger,
  type PaymentRecord,
  type PaymentStage,
} from './ledger.js';

let directory: string;
let path: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'voxel-guard-ledger-'));
  path = join(directory, 'payments.jsonl');
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

const PAYEE = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';

function record(overrides: Partial<PaymentRecord> = {}): PaymentRecord {
  return { order: 'order-1', stage: 'recorded', amount: '250000', payee: PAYEE, ...overrides };
}

describe('an empty ledger', () => {
  it('finds nothing for an order, and says so as a value', async () => {
    const found = await createLedger(path).find('order-1');

    expect(found).toEqual({ outcome: 'ok', value: null });
  });

  it('is created rather than fatal when the directory does not exist yet', async () => {
    const nested = createLedger(join(directory, 'deeper', 'still', 'payments.jsonl'));

    expect((await nested.write(record())).outcome).toBe('ok');
    expect((await nested.find('order-1')).outcome).toBe('ok');
  });
});

describe('writing and reading back', () => {
  it('finds a record that was written', async () => {
    const ledger = createLedger(path);
    await ledger.write(record({ stage: 'submitted', transaction: 'abc123' }));

    const found = await ledger.find('order-1');

    expect(found.outcome === 'ok' && found.value).toMatchObject({
      order: 'order-1',
      stage: 'submitted',
      transaction: 'abc123',
    });
  });

  it('survives being reopened, which is the whole point', async () => {
    await createLedger(path).write(record({ stage: 'settled', transaction: 'abc123' }));

    // A different Ledger over the same path: nothing is held in memory.
    const reopened = await createLedger(path).find('order-1');

    expect(reopened.outcome === 'ok' && reopened.value?.stage).toBe('settled');
  });

  it('keeps orders apart', async () => {
    const ledger = createLedger(path);
    await ledger.write(record({ order: 'order-1', stage: 'settled' }));
    await ledger.write(record({ order: 'order-2', stage: 'refused' }));

    const first = await ledger.find('order-1');
    const second = await ledger.find('order-2');

    expect(first.outcome === 'ok' && first.value?.stage).toBe('settled');
    expect(second.outcome === 'ok' && second.value?.stage).toBe('refused');
  });

  it('takes the last record written for an order as the current one', async () => {
    const ledger = createLedger(path);
    for (const stage of ['recorded', 'submitted', 'settled'] as const) {
      await ledger.write(record({ stage }));
    }

    const found = await ledger.find('order-1');

    expect(found.outcome === 'ok' && found.value?.stage).toBe('settled');
  });

  it('keeps every earlier record, so a history is still there to read', async () => {
    const ledger = createLedger(path);
    await ledger.write(record({ stage: 'recorded' }));
    await ledger.write(record({ stage: 'submitted', transaction: 'abc123' }));

    const lines = (await readFile(path, 'utf8')).trim().split('\n');

    expect(lines).toHaveLength(2);
  });
});

describe('a ledger that cannot be read', () => {
  it('reports an outage, and never an empty ledger', async () => {
    // A directory where a file belongs: readable path, unreadable content.
    const ledger = createLedger(directory);

    const found = await ledger.find('order-1');

    // Reading this as "nothing has been paid" would permit the double payment
    // this module exists to prevent.
    expect(found.outcome).toBe('unavailable');
    expect(found).not.toEqual({ outcome: 'ok', value: null });
  });

  it('never throws', async () => {
    await expect(createLedger(directory).unresolved()).resolves.toBeDefined();
    await expect(createLedger(directory).find('order-1')).resolves.toBeDefined();
  });
});

describe('a ledger with a damaged line', () => {
  it('skips the line but still reports the order it can read', async () => {
    await writeFile(
      path,
      ['not json at all', JSON.stringify(record({ stage: 'settled' })), '{"half":'].join('\n'),
      'utf8',
    );

    const found = await createLedger(path).find('order-1');

    expect(found.outcome === 'ok' && found.value?.stage).toBe('settled');
  });

  it('does not invent a record from a line missing its fields', async () => {
    await writeFile(path, JSON.stringify({ order: 'order-1' }), 'utf8');

    const found = await createLedger(path).find('order-1');

    expect(found.outcome === 'ok' && found.value).toBeNull();
  });
});

describe('which stages block another attempt', () => {
  it.each([
    ['recorded', true],
    ['submitted', true],
    ['settled', true],
    ['pending-unknown', true],
    ['rejected', false],
    ['refused', false],
  ] as const)('%s blocks: %s', (stage: PaymentStage, blocks: boolean) => {
    expect(blocksAnotherAttempt(record({ stage }))).toBe(blocks);
  });

  it('blocks a `recorded` record, because it may have been submitted', () => {
    // The conservative reading: a crash after writing and before submitting is
    // indistinguishable from a crash after submitting. A stuck order is better
    // than paying twice.
    expect(blocksAnotherAttempt(record({ stage: 'recorded' }))).toBe(true);
  });

  it('keeps `refused` distinct from `rejected`, so a retry stays possible', () => {
    // Both permit another attempt, but only one of them ever had a
    // transaction — pretending otherwise would misreport what happened.
    expect(blocksAnotherAttempt(record({ stage: 'refused' }))).toBe(false);
    expect(blocksAnotherAttempt(record({ stage: 'rejected' }))).toBe(false);
    expect(record({ stage: 'refused' }).transaction).toBeUndefined();
  });
});

describe('what still needs the chain asked', () => {
  it.each([
    ['submitted', true],
    ['pending-unknown', true],
    ['recorded', false],
    ['settled', false],
    ['rejected', false],
    ['refused', false],
  ] as const)('%s awaits resolution: %s', (stage: PaymentStage, awaits: boolean) => {
    expect(awaitsResolution(record({ stage }))).toBe(awaits);
  });

  it('lists every unresolved order and no settled one', async () => {
    const ledger = createLedger(path);
    await ledger.write(record({ order: 'a', stage: 'submitted', transaction: 'tx-a' }));
    await ledger.write(record({ order: 'b', stage: 'pending-unknown', transaction: 'tx-b' }));
    await ledger.write(record({ order: 'c', stage: 'settled', transaction: 'tx-c' }));
    await ledger.write(record({ order: 'd', stage: 'refused' }));

    const unresolved = await ledger.unresolved();

    expect(unresolved.outcome === 'ok' && unresolved.value.map((r) => r.order).sort()).toEqual([
      'a',
      'b',
    ]);
  });

  it('does not list an order whose later record resolved it', async () => {
    const ledger = createLedger(path);
    await ledger.write(record({ order: 'a', stage: 'submitted', transaction: 'tx-a' }));
    await ledger.write(record({ order: 'a', stage: 'settled', transaction: 'tx-a' }));

    const unresolved = await ledger.unresolved();

    expect(unresolved.outcome === 'ok' && unresolved.value).toEqual([]);
  });
});
