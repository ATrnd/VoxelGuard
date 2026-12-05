/**
 * The audit anchors this server submitted: one JSON object per line, appended,
 * never rewritten — the same dull format as the record's index beside it.
 *
 * **This exists because an audit anchor could not be found.** §4.2 wrote one
 * correctly and nobody could locate it afterwards: the transaction is
 * deliberately absent from the trust-log entry and from `AgeOutcome`, whose
 * field lists are held down by the same compile-time proofs that keep personal
 * data out, so the only trace was a line on the error stream that had long
 * since scrolled away. Confirming which audit record that anchor covered took
 * reading an account's history off the chain by hand.
 *
 * **A line means submitted, not confirmed.** `age-anchoring.ts` waits for no
 * finalisation, on purpose, and this does not make it start — a line is written
 * when the submitter returns a transaction. Whether the chain finalised it is
 * answered by reading that transaction back, which `preflight:anchor` does for
 * free whenever somebody looks. This is the opposite of the record's index,
 * where a line is written only after the bytes have been read back, because
 * there a line is evidence for a standing and here it is a way of finding
 * things.
 *
 * **It is not the record's index and must never become it.** `trust-anchor`
 * decides a standing from anchors of the record's head alone, and an anchor
 * that is not the head's is forbidden from entering that index. So this is a
 * separate file, read by nothing that decides a standing. It is also a
 * different shape: the record's `Anchor` carries a `seq` naming its position
 * in a chain of anchors, and an audit anchor has no position and no
 * predecessor — which is also why losing this file cannot be recovered from the
 * chain, and why `preflight:anchor` takes a transaction by hand.
 *
 * Nothing here throws for an expected condition. A file that does not exist
 * means nothing has been anchored; a file that cannot be read is an outage and
 * must never read as nothing anchored, because that would report a written
 * anchor as never written.
 */

import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Where this index lives.
 *
 * Absolute, and derived from this module's own location rather than the
 * directory the server happened to be started in — the same rule the record,
 * the ledger and the record's anchor index follow, for the same hard-won
 * reason.
 */
export const AGE_ANCHOR_INDEX_PATH = fileURLToPath(
  new URL('../.age-anchors.jsonl', import.meta.url),
);

/**
 * One audit anchor that went out.
 *
 * Server-local on purpose: `packages/shared-types` is the vocabulary the
 * browser and the server *share*, and the browser has no use for this. Nothing
 * here is personal — a transaction hash and a record hash are both public
 * chain facts, and the audit record the hash covers carries no attribute.
 */
export type AgeAnchor = {
  /** The register-data transaction the anchor went out in. */
  readonly transaction: string;
  /** The audit record it covers, read out of the bytes that were registered. */
  readonly hash: string;
  /** When it was submitted, as an ISO 8601 instant in UTC. */
  readonly at: string;
};

/** Reading or writing the index, as a value either way. */
export type AgeAnchorIndexOutcome<T> =
  | { readonly outcome: 'ok'; readonly value: T }
  /** The file could not be read or written. Never means "none written". */
  | { readonly outcome: 'unavailable'; readonly reason: string };

export type AgeAnchorIndex = {
  /**
   * The most recent anchors, newest first, at most `count` of them.
   *
   * An empty list is a true answer about a file that is not there. It is not an
   * answer about a file that could not be read — that is an outage.
   */
  readonly recent: (count: number) => Promise<AgeAnchorIndexOutcome<AgeAnchor[]>>;
  /** Append one submitted anchor, and answer what was written. */
  readonly append: (anchor: AgeAnchor) => Promise<AgeAnchorIndexOutcome<AgeAnchor>>;
};

/** Short, written by us. Never built from a path or a system message. */
const UNREADABLE = 'the age anchor index could not be read';
const UNWRITABLE = 'the age anchor index could not be written';

/** 64 lowercase hex: a record hash and a transaction hash are both this. */
function isHash(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

/** An ISO 8601 instant in UTC, as `toISOString` writes one. */
function isInstant(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

/** One line, or `null` if it is not an audit anchor entry. */
function anchorFrom(line: string): AgeAnchor | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const { transaction, hash, at } = parsed as Partial<AgeAnchor>;
  if (!isHash(transaction) || !isHash(hash) || !isInstant(at)) {
    return null;
  }
  return { transaction, hash, at };
}

/**
 * Read the whole index.
 *
 * **A line that is not an entry makes the whole index an outage**, rather than
 * being skipped or read up to. Copied deliberately from the record's index and
 * for a related reason: a file that cannot be read in full cannot say which
 * anchors were written, and reporting "none" for a file it merely failed to
 * parse would say a written anchor was never written — the exact mistake this
 * index was built to stop.
 */
async function readIndex(path: string): Promise<AgeAnchorIndexOutcome<AgeAnchor[]>> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    // Nothing anchored yet is genuinely nothing. Anything else is an outage.
    if ((error as { code?: string }).code === 'ENOENT') {
      return { outcome: 'ok', value: [] };
    }
    return { outcome: 'unavailable', reason: UNREADABLE };
  }

  const anchors: AgeAnchor[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      continue;
    }
    const anchor = anchorFrom(line);
    if (anchor === null) {
      return { outcome: 'unavailable', reason: UNREADABLE };
    }
    anchors.push(anchor);
  }
  return { outcome: 'ok', value: anchors };
}

/**
 * One at a time, in the order they were asked for.
 *
 * The same shape as the record's index queue and for the same weak reason:
 * appends here do not depend on reading what came before, so this is about the
 * file rather than the contents.
 */
function createQueue(): <T>(work: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };
}

export function createAgeAnchorIndex(path: string): AgeAnchorIndex {
  const queue = createQueue();

  const recent = async (count: number): Promise<AgeAnchorIndexOutcome<AgeAnchor[]>> => {
    const index = await readIndex(path);
    if (index.outcome !== 'ok') {
      return index;
    }
    if (count <= 0) {
      return { outcome: 'ok', value: [] };
    }
    // Newest first: the file is appended to, so the end of it is the newest.
    return { outcome: 'ok', value: index.value.slice(-count).reverse() };
  };

  const append = async (anchor: AgeAnchor): Promise<AgeAnchorIndexOutcome<AgeAnchor>> =>
    queue(async (): Promise<AgeAnchorIndexOutcome<AgeAnchor>> => {
      try {
        await mkdir(dirname(path), { recursive: true });
        await appendFile(path, `${JSON.stringify(anchor)}\n`, 'utf8');
      } catch {
        return { outcome: 'unavailable', reason: UNWRITABLE };
      }
      return { outcome: 'ok', value: anchor };
    });

  return { recent, append };
}
