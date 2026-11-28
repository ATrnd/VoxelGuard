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

import { LEDGER_PATH } from './paying.js';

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
