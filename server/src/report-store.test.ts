/**
 * The store that holds what the server has paid for.
 *
 * Three properties carry real weight here, and each has a cost attached:
 *
 * - **It survives the process.** A report lost on a restart is 0.25 EUDemo
 *   that cannot be spent again, because the ledger blocks a second attempt on
 *   a settled order. So the file, not the memory, is the thing under test —
 *   and a second store over the same directory stands in for the restart.
 * - **Unreadable is never absence.** "Nothing was bought for this order" and
 *   "what was bought cannot be read" are different answers to a player who
 *   paid, and conflating them tells them they never did.
 * - **The order reference is a file name, and it comes from outside.** A
 *   reference shaped like a path must be refused rather than sanitised.
 */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { Report } from './report.js';
import { createReportStore, REPORTS_DIR, STORE_REASONS } from './report-store.js';

const REPORT: Report = {
  markdown: '# A market data report\n\nEUDemo, read at block 0xabc.',
  json: '{"order":"order-1","figures":[{"name":"supply","value":"1000"}]}',
};

const directories: string[] = [];

/** A directory of its own per test, so one cannot see another's files. */
async function freshDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'voxel-guard-reports-'));
  directories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe('where the store lives', () => {
  it('is an absolute path, derived rather than relative to wherever this ran from', () => {
    // The ledger's hard-won lesson: a cwd-relative path put the first live
    // payment's record in `server/server/`. Here it would hide a report the
    // server had already paid for.
    expect(REPORTS_DIR.startsWith('/')).toBe(true);
    expect(REPORTS_DIR.endsWith('.reports')).toBe(true);
  });

  it('is beside the server, so running from source and from the build agree', () => {
    expect(REPORTS_DIR).not.toContain('/src/');
    expect(REPORTS_DIR).not.toContain('/dist/');
  });
});

describe('keeping a report and reading it back', () => {
  it('reads back byte for byte', async () => {
    const store = createReportStore(await freshDirectory());

    await store.keep('order-1', REPORT);

    await expect(store.find('order-1')).resolves.toEqual({ outcome: 'ok', value: REPORT });
  });

  it('is still there for a store built fresh over the same directory', async () => {
    // The restart. The point of the whole module.
    const directory = await freshDirectory();
    await createReportStore(directory).keep('order-1', REPORT);

    const afterRestart = createReportStore(directory);

    await expect(afterRestart.find('order-1')).resolves.toEqual({
      outcome: 'ok',
      value: REPORT,
    });
  });

  it('names the order in the file it writes, so a directory of them is readable', async () => {
    const directory = await freshDirectory();
    await createReportStore(directory).keep('order-1', REPORT);

    const written: unknown = JSON.parse(await readFile(join(directory, 'order-1.json'), 'utf8'));

    expect(written).toMatchObject({ order: 'order-1', markdown: REPORT.markdown });
  });

  it('answers that nothing is held for an order nothing was bought for', async () => {
    const store = createReportStore(await freshDirectory());

    // `null`, not an outage: this is a real answer about a real order.
    await expect(store.find('order-never-bought')).resolves.toEqual({
      outcome: 'ok',
      value: null,
    });
  });

  it('keeps the first report for an order, and keeping again is not a failure', async () => {
    const store = createReportStore(await freshDirectory());
    await store.keep('order-1', REPORT);

    const again = await store.keep('order-1', { markdown: '# different', json: '{"a":1}' });

    // An order is paid for once, so the first report kept for it is the one it
    // keeps. Not an error, because the caller wanted one to be held and one is.
    expect(again.outcome).toBe('ok');
    await expect(store.find('order-1')).resolves.toEqual({ outcome: 'ok', value: REPORT });
  });
});

describe('what cannot be read is never reported as absent', () => {
  it('reports an outage for a file that is not a stored report', async () => {
    const directory = await freshDirectory();
    await writeFile(join(directory, 'order-1.json'), 'not json at all', 'utf8');

    await expect(createReportStore(directory).find('order-1')).resolves.toEqual({
      outcome: 'unavailable',
      reason: STORE_REASONS.unreadable,
    });
  });

  it('reports an outage for a stored report missing one of its forms', async () => {
    const directory = await freshDirectory();
    await writeFile(join(directory, 'order-1.json'), JSON.stringify({ order: 'order-1' }), 'utf8');

    await expect(createReportStore(directory).find('order-1')).resolves.toEqual({
      outcome: 'unavailable',
      reason: STORE_REASONS.unreadable,
    });
  });

  it('reports an outage rather than absence when the directory cannot be written', async () => {
    // A path whose parent is a file, so `mkdir` cannot succeed. Standing in
    // for a full or read-only disk without needing one.
    const directory = await freshDirectory();
    const blocked = join(directory, 'a-file', 'reports');
    await writeFile(join(directory, 'a-file'), 'in the way', 'utf8');

    await expect(createReportStore(blocked).keep('order-1', REPORT)).resolves.toEqual({
      outcome: 'unavailable',
      reason: STORE_REASONS.unwritable,
    });
  });

  it('never raises, whichever way it fails', async () => {
    const directory = await freshDirectory();
    const blocked = join(directory, 'a-file', 'reports');
    await writeFile(join(directory, 'a-file'), 'in the way', 'utf8');
    const store = createReportStore(blocked);

    await expect(store.keep('order-1', REPORT)).resolves.toBeDefined();
    await expect(store.find('order-1')).resolves.toBeDefined();
  });
});

describe('an order reference is a file name, and arrives from outside', () => {
  it('refuses a reference that would climb out of the directory', async () => {
    const store = createReportStore(await freshDirectory());

    for (const climbing of ['../../.env', '..', 'a/b', '/etc/passwd', 'order/../../x']) {
      await expect(store.keep(climbing, REPORT)).resolves.toEqual({
        outcome: 'unavailable',
        reason: STORE_REASONS.badOrder,
      });
      await expect(store.find(climbing)).resolves.toEqual({
        outcome: 'unavailable',
        reason: STORE_REASONS.badOrder,
      });
    }
  });

  it('refuses an empty reference and one too long to be an order', async () => {
    const store = createReportStore(await freshDirectory());

    for (const bad of ['', 'o'.repeat(65)]) {
      await expect(store.find(bad)).resolves.toMatchObject({ outcome: 'unavailable' });
    }
  });

  it('writes nothing anywhere when a reference is refused', async () => {
    const directory = await freshDirectory();
    const store = createReportStore(directory);

    await store.keep('../escaped', REPORT);

    // Refused as a value, and no file to show for it — not sanitised into
    // something almost right.
    await expect(readFile(join(directory, 'escaped.json'), 'utf8')).rejects.toThrow();
  });

  it('accepts the shapes a real order reference takes', async () => {
    const store = createReportStore(await freshDirectory());

    for (const good of ['order-1', 'ord_7Q2XK9', 'a', 'A1-b2_C3']) {
      await expect(store.keep(good, REPORT)).resolves.toEqual({
        outcome: 'ok',
        value: undefined,
      });
    }
  });
});
