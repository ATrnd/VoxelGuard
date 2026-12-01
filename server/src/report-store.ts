/**
 * Where the server keeps the reports it has paid for.
 *
 * **This exists because losing one costs money.** The agent sells nothing for
 * free, so a report dropped on a restart is 0.25 EUDemo that would have to be
 * spent again — and the payment ledger would correctly refuse to spend it,
 * because `settled` blocks another attempt. The order would be bought and
 * undeliverable. In memory would have been less code and wrong.
 *
 * Deliberately **not** the payment ledger, which is a ledger of money and says
 * so in its own docstring. This is the goods.
 *
 * One file per order, holding both forms as bought. Dull on purpose, and the
 * same shape as the agent's own store — the two are separate parties keeping
 * the same bytes, not one implementation shared across a boundary lint
 * forbids.
 *
 * Nothing here throws for an expected condition. A file that cannot be read is
 * an outage, never an absence: "nothing was bought for this order" and "what
 * was bought cannot be read" are different answers, and conflating them would
 * tell a player who paid that they never did.
 *
 * See openspec/changes/agent-delivery/specs/server-runtime/spec.md.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Report } from './report.js';

/**
 * Where bought reports are kept: beside the server, which owns them.
 *
 * Absolute and derived from this module's own location, which is the ledger's
 * hard-won rule (`paying.ts` — `LEDGER_PATH`). A cwd-relative directory put
 * the first live payment's ledger in `server/server/`; here it would hide a
 * report the server had paid for, which is the same lesson with a bill
 * attached. `../` from both `src/` and the built `dist/` is `server/`.
 */
export const REPORTS_DIR = fileURLToPath(new URL('../.reports', import.meta.url));

/** Reading or writing the store, as a value either way. */
export type StoreOutcome<T> =
  | { readonly outcome: 'ok'; readonly value: T }
  | { readonly outcome: 'unavailable'; readonly reason: string };

export type ReportStore = {
  /** The report held for an order, or `null` when none is held. */
  readonly find: (order: string) => Promise<StoreOutcome<Report | null>>;
  /** Keep a report for an order. Keeping it again is not a failure. */
  readonly keep: (order: string, report: Report) => Promise<StoreOutcome<void>>;
};

/** Short, written by us. Never built from a path or a system message. */
export const STORE_REASONS = {
  unreadable: 'what was bought for this order could not be read',
  unwritable: 'what was bought for this order could not be kept',
  badOrder: 'that order reference cannot be stored',
} as const;

/**
 * Whether an order reference is safe to use as a file name.
 *
 * **A path-traversal guard, not tidiness.** The order arrives from outside —
 * the browser names it — and a reference like `../../.env` joined onto a
 * directory would read and write somewhere it has no business. Letters,
 * digits, underscore and hyphen cannot form `..` or a separator, so the shape
 * is the defence, and anything else is refused as a value rather than
 * sanitised into something almost right.
 */
function storableOrder(order: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(order);
}

/**
 * Whether this store could hold anything for that reference at all.
 *
 * Exported so a caller can tell "the caller named something impossible" from
 * "the store could not be read" without comparing reason strings, and so a
 * reference that reaches a file name or a header has already been through the
 * one shape check rather than a second copy of it.
 */
export function canHoldOrder(order: string): boolean {
  return storableOrder(order);
}

/** What one order's file holds. Both forms, as bought. */
type StoredReport = {
  readonly order: string;
  readonly markdown: string;
  readonly json: string;
};

/** Read a stored file back, or `null` if it is not one. */
function storedFrom(text: string): Report | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const { markdown, json } = parsed as Partial<StoredReport>;
    if (typeof markdown !== 'string' || typeof json !== 'string') {
      return null;
    }
    return { markdown, json };
  } catch {
    return null;
  }
}

/** A store kept in files, which is what makes it survive a restart. */
export function createReportStore(directory: string = REPORTS_DIR): ReportStore {
  const fileFor = (order: string): string | null => {
    if (!storableOrder(order)) {
      return null;
    }
    const path = join(directory, `${order}.json`);
    // Belt as well as braces: the shape check above already makes escaping
    // impossible, and this would catch it if that check were ever loosened.
    return resolve(path).startsWith(resolve(directory)) ? path : null;
  };

  return {
    find: async (order: string): Promise<StoreOutcome<Report | null>> => {
      const path = fileFor(order);
      if (path === null) {
        return { outcome: 'unavailable', reason: STORE_REASONS.badOrder };
      }

      let text: string;
      try {
        text = await readFile(path, 'utf8');
      } catch (error) {
        // No file yet genuinely means nothing was bought for this order.
        // Anything else is an outage and must not read as absence.
        if ((error as { code?: string }).code === 'ENOENT') {
          return { outcome: 'ok', value: null };
        }
        return { outcome: 'unavailable', reason: STORE_REASONS.unreadable };
      }

      const stored = storedFrom(text);
      return stored === null
        ? { outcome: 'unavailable', reason: STORE_REASONS.unreadable }
        : { outcome: 'ok', value: stored };
    },

    keep: async (order: string, report: Report): Promise<StoreOutcome<void>> => {
      const path = fileFor(order);
      if (path === null) {
        return { outcome: 'unavailable', reason: STORE_REASONS.badOrder };
      }

      const record: StoredReport = { order, markdown: report.markdown, json: report.json };
      try {
        await mkdir(directory, { recursive: true });
        // `wx`: fails if the file exists. An order is paid for once, so the
        // first report kept for it is the one it keeps — the filesystem
        // enforces that rather than a remembered check, so two asks cannot
        // both decide they are the first.
        await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, {
          encoding: 'utf8',
          flag: 'wx',
        });
        return { outcome: 'ok', value: undefined };
      } catch (error) {
        if ((error as { code?: string }).code === 'EEXIST') {
          // Already kept. Not a failure: the caller wanted one report for this
          // order to be held, and one is.
          return { outcome: 'ok', value: undefined };
        }
        return { outcome: 'unavailable', reason: STORE_REASONS.unwritable };
      }
    },
  };
}
