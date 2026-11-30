/**
 * One report per order, byte for byte, surviving a restart.
 *
 * **Why bytes and not figures.** "The same report" is a stronger promise than
 * "the same numbers": the markdown must be identical too, or a reader comparing
 * two downloads sees a diff and has no way to tell which one the agent stands
 * behind. So what is kept is the *produced* report, both forms, and a second
 * ask returns those bytes without touching the chain.
 *
 * That is also the only way the free-retry rule in `orders` stays honest. A
 * retry exists so a *failed delivery* can be attempted again, not so a player
 * can re-roll the numbers. **A report produced at height H says height H
 * forever.**
 *
 * **The path is absolute, and derived from this module's own location.** The
 * payment ledger was once written as a cwd-relative path, and the first live
 * payment put it in `server/server/` because the test runner's working
 * directory was `server/`. For a ledger that is dangerous — a process started
 * elsewhere reads an *empty* one and pays twice. For this store it would be
 * merely wrong in a quieter way: a second ask from a different directory finds
 * nothing and produces a *second, different* report for the same order, which
 * is exactly what "one report per order" forbids. Same mistake, so the same
 * defence.
 *
 * One file per order, in one directory, JSON, git-ignored — the format is dull
 * on purpose.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { gatherFigures, type FigureSource, WINDOW_WIDTH } from './figures.js';
import { buildReport, type Report, type ReportSubject } from './report.js';
import type { SummaryWriter } from './summary.js';

/**
 * Where produced reports are kept.
 *
 * `../` from both `src/` and the built `dist/` is the `agent/` directory, so
 * running from source and running the build agree on the directory — the
 * property the ledger's path lesson is about.
 */
export const REPORTS_DIR = fileURLToPath(new URL('../.reports', import.meta.url));

/** Reading or writing the store, as a value either way. */
export type StoreOutcome<T> =
  | { readonly outcome: 'ok'; readonly value: T }
  | { readonly outcome: 'unavailable'; readonly reason: string };

export type ReportStore = {
  /** The report kept for an order, or `null` when there is none yet. */
  readonly find: (order: string) => Promise<StoreOutcome<Report | null>>;
  /** Keep a report for an order. Writing again for the same order is refused. */
  readonly keep: (order: string, report: Report) => Promise<StoreOutcome<void>>;
};

/** Short, written by us. Never built from a path or a system message. */
export const STORE_REASONS = {
  unreadable: 'the stored report could not be read',
  unwritable: 'the report could not be stored',
  badOrder: 'that order reference cannot be stored',
} as const;

/**
 * Whether an order reference is safe to use as a file name.
 *
 * **This is a path-traversal guard, not tidiness.** The order arrives from
 * outside, and a reference like `../../.env` joined onto a directory would read
 * and write somewhere it has no business. Letters, digits, underscore and
 * hyphen cannot form `..` or a separator, so the shape is the defence and
 * anything else is refused as a value rather than sanitised into something
 * almost right.
 */
function storableOrder(order: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(order);
}

/** What one order's file holds. Both forms, as produced. */
type StoredReport = {
  readonly order: string;
  readonly markdown: string;
  readonly json: string;
};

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
        // No file yet genuinely means no report for this order. Anything else
        // is an outage, and must not read as absence — treating unreadable as
        // absent is how a second, different report gets produced.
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
        // `wx`: fails if the file exists. One report per order is enforced by
        // the filesystem rather than by remembering to check first, so two
        // concurrent asks cannot both decide they are the first.
        await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, {
          encoding: 'utf8',
          flag: 'wx',
        });
        return { outcome: 'ok', value: undefined };
      } catch (error) {
        if ((error as { code?: string }).code === 'EEXIST') {
          // Already kept. Not a failure: the caller wanted one report for this
          // order to exist, and one does.
          return { outcome: 'ok', value: undefined };
        }
        return { outcome: 'unavailable', reason: STORE_REASONS.unwritable };
      }
    },
  };
}

/** What producing a report needs. */
export type ReportOnceDeps = {
  readonly store: ReportStore;
  readonly figures: FigureSource;
  /** How many blocks the recent window covers. */
  readonly width?: number;
  /**
   * Who writes the optional AI summary. Omitted means no summary.
   *
   * Only ever asked when a report is being produced. A report that already
   * exists is handed back exactly as it was kept — summary and all — because
   * one order has one report, byte for byte. Asking again would risk two
   * readers of the same order seeing different prose.
   */
  readonly summary?: SummaryWriter;
};

export type ReportResult =
  | { readonly outcome: 'ok'; readonly report: Report; readonly reused: boolean }
  | { readonly outcome: 'unavailable'; readonly reason: string };

/**
 * The report for an order: the one that already exists, or a new one kept.
 *
 * **The store is asked first, and the chain is not touched when it answers.**
 * That is the whole of "one report per order": not merely that the figures
 * match, but that nothing is re-read, so there is no window in which the chain
 * could have moved on.
 */
export async function reportOnce(
  deps: ReportOnceDeps,
  subject: ReportSubject,
): Promise<ReportResult> {
  const existing = await deps.store.find(subject.order);
  if (existing.outcome === 'unavailable') {
    // An unreadable store blocks rather than producing a second report. A
    // stuck delivery is recoverable; two different reports for one order is a
    // claim the agent cannot stand behind.
    return { outcome: 'unavailable', reason: existing.reason };
  }
  if (existing.value !== null) {
    return { outcome: 'ok', report: existing.value, reused: true };
  }

  const figures = await gatherFigures(deps.figures, deps.width ?? WINDOW_WIDTH);
  // After the figures, because the summary is a reading of them — and `null`
  // for every kind of absence, which `buildReport` treats as no summary.
  //
  // **Caught here as well as inside the writer.** `createSummaryWriter` already
  // answers with a value rather than throwing, so this `catch` is for the
  // writer that does not: the guarantee being kept is "a summary cannot cost a
  // delivery", and that has to hold at the place the delivery is produced
  // rather than depend on every writer being well behaved. A test that threw
  // from a writer is what proved this was needed.
  const summary = await (async () => {
    try {
      return (await deps.summary?.write(figures)) ?? undefined;
    } catch {
      return undefined;
    }
  })();
  const report = buildReport(subject, figures, summary);

  const kept = await deps.store.keep(subject.order, report);
  if (kept.outcome === 'unavailable') {
    // Produced but not kept. Refused rather than handed over, because handing
    // it over would mean a report exists that a later ask cannot reproduce.
    return { outcome: 'unavailable', reason: kept.reason };
  }

  // Read back rather than returned from memory: if another ask won the race to
  // write, the bytes on disk are the one report for this order and this ask
  // must agree with it.
  const settled = await deps.store.find(subject.order);
  if (settled.outcome === 'unavailable' || settled.value === null) {
    return { outcome: 'unavailable', reason: STORE_REASONS.unreadable };
  }

  return { outcome: 'ok', report: settled.value, reused: false };
}
