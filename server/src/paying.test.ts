/**
 * Where the ledger lives.
 *
 * One assertion, and it exists because the first live payment got this wrong:
 * `LEDGER_PATH` was relative, the test runner's working directory was
 * `server/`, and the ledger landed in `server/server/`. A cwd-relative ledger
 * is worse than no ledger — a process started from a different directory reads
 * an empty one and would pay an already-paid order again, which is the single
 * thing the ledger exists to prevent.
 */

import { isAbsolute, join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createKeepReport, LEDGER_PATH, reportUrlFor } from './paying.js';
import type { Report } from './report.js';
import type { ReportStore } from './report-store.js';

describe('the payment ledger’s location', () => {
  it('is absolute, so the working directory cannot move it', () => {
    expect(isAbsolute(LEDGER_PATH)).toBe(true);
  });

  it('is the server’s own directory, whatever the working directory is', () => {
    // Derived from this module's location rather than from cwd. Asserted
    // against the path of this very test file, so the two cannot drift.
    const expected = join(new URL('..', import.meta.url).pathname, '.payments.jsonl');

    expect(LEDGER_PATH).toBe(expected);
  });

  it('does not depend on the process’s working directory', () => {
    const before = LEDGER_PATH;
    const originally = process.cwd();
    try {
      process.chdir('/');
      // Re-read after moving: the constant was computed at import time from
      // the module's own URL, so moving cwd changes nothing.
      expect(LEDGER_PATH).toBe(before);
      expect(isAbsolute(LEDGER_PATH)).toBe(true);
    } finally {
      process.chdir(originally);
    }
  });
});

describe('where the server buys a report from the agent', () => {
  it('names the order, which the agent refuses a paid request without', () => {
    // The agent sells a report *for an order* and refuses a paid request that
    // names none — before settling it, so a missing order costs a refusal
    // rather than money. This is the assertion that keeps the two halves
    // agreeing without anybody having to spend EUDemo to find out.
    const url = new URL(reportUrlFor('http://127.0.0.1:8788', 'ord_7Q2XK9'));

    expect(url.pathname).toBe('/report');
    expect(url.searchParams.get('order')).toBe('ord_7Q2XK9');
  });

  it('keeps the order intact when it carries characters a query would eat', () => {
    // An order reference is the player's, not ours. Built through `URL` rather
    // than concatenation so a stray `&` cannot rewrite the query string.
    const awkward = 'ord_1&order=other?x=1 y';
    const url = new URL(reportUrlFor('http://127.0.0.1:8788', awkward));

    expect(url.searchParams.get('order')).toBe(awkward);
    expect(url.searchParams.getAll('order')).toHaveLength(1);
  });

  it('points at the agent it was given, not at the server', () => {
    const url = new URL(reportUrlFor('http://127.0.0.1:8788', 'ord_1'));

    expect(url.port).toBe('8788');
    expect(url.hostname).toBe('127.0.0.1');
  });
});

describe('keeping what the purchase handed over', () => {
  const ANSWER = {
    order: 'ord_1',
    transaction: 'f'.repeat(64),
    markdown: '# A market data report',
    json: '{"order":"ord_1"}',
  };

  /** A store that records what it was asked to keep, without a filesystem. */
  function storeThatRecords(): ReportStore & { readonly kept: [string, Report][] } {
    const kept: [string, Report][] = [];
    return {
      kept,
      find: () => Promise.resolve({ outcome: 'ok', value: null }),
      keep: (order: string, report: Report) => {
        kept.push([order, report]);
        return Promise.resolve({ outcome: 'ok', value: undefined });
      },
    };
  }

  it('keeps both forms of the report, under the order that paid for it', async () => {
    const store = storeThatRecords();

    const kept = await createKeepReport(store)('ord_1', ANSWER);

    expect(kept).toEqual({ outcome: 'kept' });
    expect(store.kept).toEqual([['ord_1', { markdown: ANSWER.markdown, json: ANSWER.json }]]);
  });

  it('does not keep an answer it cannot read, and does not raise', async () => {
    const store = storeThatRecords();

    const kept = await createKeepReport(store)('ord_1', { order: 'ord_1' });

    expect(kept).toEqual({ outcome: 'not-kept' });
    expect(store.kept).toEqual([]);
  });

  it('does not keep an answer about a different order', async () => {
    // Keeping it under the wrong order would hand a player a report they did
    // not pay for.
    const store = storeThatRecords();

    const kept = await createKeepReport(store)('ord_2', ANSWER);

    expect(kept).toEqual({ outcome: 'not-kept' });
    expect(store.kept).toEqual([]);
  });

  it('answers not-kept when the store cannot be written, rather than raising', async () => {
    const unwritable: ReportStore = {
      find: () => Promise.resolve({ outcome: 'ok', value: null }),
      keep: () => Promise.resolve({ outcome: 'unavailable', reason: 'no' }),
    };

    await expect(createKeepReport(unwritable)('ord_1', ANSWER)).resolves.toEqual({
      outcome: 'not-kept',
    });
  });

  it('answers not-kept even if the store breaks its own promise and throws', async () => {
    // **The money has already moved when this runs.** An exception escaping
    // here would turn a payment that succeeded into a `500` for the browser,
    // so the guard is here as well as in the store.
    const broken: ReportStore = {
      find: () => Promise.resolve({ outcome: 'ok', value: null }),
      keep: () => Promise.reject(new Error('the disk is gone')),
    };

    await expect(createKeepReport(broken)('ord_1', ANSWER)).resolves.toEqual({
      outcome: 'not-kept',
    });
  });
});
