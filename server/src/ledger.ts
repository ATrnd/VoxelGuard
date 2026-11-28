/**
 * The payment ledger: what the server knows about money it has moved.
 *
 * **This exists so an order cannot be paid twice**, including across a restart,
 * which is precisely when a double payment is most likely. The record is
 * written *before* anything is submitted. Written after, a crash between
 * submitting and recording loses the payment entirely — the money moved and
 * nothing knows, which is the worst outcome available.
 *
 * Deliberately **not** the order book. The orders obligation in
 * `docs/HANDOFF.md` is about a player's order surviving a reload; this is a
 * server-owned ledger the browser never reads. Conflating them would put the
 * game's state in the server.
 *
 * One JSON object per line, appended, last line per order wins. Dull on
 * purpose: the log change may want to read the same file, and a format nobody
 * has to decode is easier to keep honest than a clever one.
 *
 * Nothing here throws for an expected condition. A file that cannot be read is
 * an outage, not an empty ledger — treating unreadable as empty would permit
 * exactly the double payment this module exists to prevent.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md.
 */

import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * How far a payment got.
 *
 * - `recorded` — written down, nothing submitted yet. May *or may not* have
 *   been submitted if the process died here, so it blocks a retry until the
 *   chain settles the question. A stuck order beats a double payment.
 * - `submitted` — handed to the facilitator, carrying its transaction.
 * - `settled` — the chain records that transaction as successful.
 * - `rejected` — the chain records that transaction as failed. The only state
 *   that permits another attempt.
 * - `refused` — never submitted at all: a cap, a balance, a verdict. Permits
 *   another attempt, and is kept distinct from `rejected` so a legitimate
 *   retry is possible without pretending a transaction existed.
 * - `pending-unknown` — submitted, and not confirmed within the deadline.
 *   Never a failure. Resolved by reading the chain again.
 */
export type PaymentStage =
  'recorded' | 'submitted' | 'settled' | 'rejected' | 'refused' | 'pending-unknown';

/** What the ledger holds about one payment attempt. */
export type PaymentRecord = {
  /** The order this pays. One order, one live record. */
  readonly order: string;
  readonly stage: PaymentStage;
  /** The amount, in EUDemo's smallest unit. */
  readonly amount: string;
  /** Where it went. Established from the registry, never from a request. */
  readonly payee: string;
  /** The transaction, once there is one. */
  readonly transaction?: string;
  /** Why, for `refused` and `rejected`. Never carries a key or an amount. */
  readonly reason?: string;
};

/** Which stages mean "do not submit anything for this order again". */
const BLOCKING: readonly PaymentStage[] = ['recorded', 'submitted', 'settled', 'pending-unknown'];

/** Whether a record forbids another attempt for its order. */
export function blocksAnotherAttempt(record: PaymentRecord): boolean {
  return BLOCKING.includes(record.stage);
}

/** Which stages still want the chain asked about them. */
export function awaitsResolution(record: PaymentRecord): boolean {
  return record.stage === 'submitted' || record.stage === 'pending-unknown';
}

/** Reading or writing the ledger, as a value either way. */
export type LedgerOutcome<T> =
  | { readonly outcome: 'ok'; readonly value: T }
  | { readonly outcome: 'unavailable'; readonly reason: string };

export type Ledger = {
  /** The current record for an order, or `null` when there is none. */
  readonly find: (order: string) => Promise<LedgerOutcome<PaymentRecord | null>>;
  /** Append a record. The last one written for an order is the current one. */
  readonly write: (record: PaymentRecord) => Promise<LedgerOutcome<void>>;
  /** Every order still awaiting resolution, for startup to settle. */
  readonly unresolved: () => Promise<LedgerOutcome<readonly PaymentRecord[]>>;
};

/** Short, written by us. Never built from a path or a system message. */
const UNREADABLE = 'the payment ledger could not be read';
const UNWRITABLE = 'the payment ledger could not be written';

/** A line that is not a record is skipped, but never treated as absence. */
function recordFrom(line: string): PaymentRecord | null {
  try {
    const parsed: unknown = JSON.parse(line);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const { order, stage, amount, payee } = parsed as Partial<PaymentRecord>;
    if (typeof order !== 'string' || typeof stage !== 'string' || typeof amount !== 'string') {
      return null;
    }
    return { ...(parsed as PaymentRecord), order, stage, amount, payee: payee ?? '' };
  } catch {
    return null;
  }
}

/**
 * Read the whole file into the latest record per order.
 *
 * The ledger holds one record per order per attempt, at demo scale, so reading
 * it whole is simpler than seeking and is not worth optimising. Nothing prunes
 * it in this change.
 */
async function readAll(path: string): Promise<LedgerOutcome<Map<string, PaymentRecord>>> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    // A ledger that does not exist yet is genuinely empty: nothing has been
    // paid. Anything else is an outage and must not read as empty.
    if ((error as { code?: string }).code === 'ENOENT') {
      return { outcome: 'ok', value: new Map() };
    }
    return { outcome: 'unavailable', reason: UNREADABLE };
  }

  const latest = new Map<string, PaymentRecord>();
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      continue;
    }
    const record = recordFrom(line);
    if (record !== null) {
      latest.set(record.order, record);
    }
  }
  return { outcome: 'ok', value: latest };
}

/** A ledger kept in a file, which is what makes it survive a restart. */
export function createLedger(path: string): Ledger {
  return {
    find: async (order: string): Promise<LedgerOutcome<PaymentRecord | null>> => {
      const all = await readAll(path);
      return all.outcome === 'ok' ? { outcome: 'ok', value: all.value.get(order) ?? null } : all;
    },

    write: async (record: PaymentRecord): Promise<LedgerOutcome<void>> => {
      try {
        await mkdir(dirname(path), { recursive: true });
        // Appended, and flushed before this resolves, so "written down" is true
        // the moment the caller may submit.
        await appendFile(path, `${JSON.stringify(record)}\n`, 'utf8');
        return { outcome: 'ok', value: undefined };
      } catch {
        return { outcome: 'unavailable', reason: UNWRITABLE };
      }
    },

    unresolved: async (): Promise<LedgerOutcome<readonly PaymentRecord[]>> => {
      const all = await readAll(path);
      return all.outcome === 'ok'
        ? { outcome: 'ok', value: [...all.value.values()].filter(awaitsResolution) }
        : all;
    },
  };
}
