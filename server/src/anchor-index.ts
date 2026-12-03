/**
 * The index of anchors the chain confirmed: one JSON object per line,
 * appended, never rewritten — the same dull format as the record it sits
 * beside.
 *
 * **This file is a way of finding anchors, not evidence about them.** Whoever
 * can edit `.log.jsonl` can edit this beside it, so nothing here is ever
 * compared against the record; `anchor-standing.ts` decides a standing from the
 * bytes read back off chain, and uses this only for the transaction to go and
 * ask about. The real link between anchors is on the chain, where each anchor
 * names the one before it — which is why deleting this file costs the index and
 * not the anchors.
 *
 * **A line is only written once the chain has confirmed it.** An anchor that
 * did not finalise, or whose bytes read back differently, never reaches this
 * file. So every line here is an anchor that exists and holds what it says.
 *
 * Nothing here throws for an expected condition. A file that does not exist
 * means nothing has been anchored; a file that cannot be read is an outage and
 * must never read as nothing anchored, because that would report an anchored
 * record as unanchored and quietly give up the one thing the anchor buys.
 */

import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Anchor } from '@voxel-guard/shared-types';

/**
 * Where the index lives.
 *
 * Absolute, and derived from this module's own location rather than the
 * directory the server happened to be started in — the same rule the record and
 * the ledger follow, for the same hard-won reason.
 */
export const ANCHOR_INDEX_PATH = fileURLToPath(new URL('../.anchors.jsonl', import.meta.url));

/** Reading or writing the index, as a value either way. */
export type AnchorIndexOutcome<T> =
  | { readonly outcome: 'ok'; readonly value: T }
  /** The file could not be read or written. Never means "nothing anchored". */
  | { readonly outcome: 'unavailable'; readonly reason: string };

export type AnchorIndex = {
  /**
   * The newest anchor, or `null` when nothing has been anchored.
   *
   * `null` is a true answer about a file that is not there. It is not an answer
   * about a file that could not be read — that is an outage.
   */
  readonly latest: () => Promise<AnchorIndexOutcome<Anchor | null>>;
  /** Append one confirmed anchor, and answer what was written. */
  readonly append: (anchor: Anchor) => Promise<AnchorIndexOutcome<Anchor>>;
};

/** Short, written by us. Never built from a path or a system message. */
const UNREADABLE = 'the anchor index could not be read';
const UNWRITABLE = 'the anchor index could not be written';

/** 64 lowercase hex: an entry hash and a transaction hash are both this. */
function isHash(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

/** One line, or `null` if it is not an anchor. */
function anchorFrom(line: string): Anchor | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const { seq, hash, transaction } = parsed as Partial<Anchor>;
  if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1) {
    return null;
  }
  if (!isHash(hash) || !isHash(transaction)) {
    return null;
  }
  return { seq, hash, transaction };
}

/**
 * Read the whole index.
 *
 * **A line that is not an anchor makes the whole index an outage**, rather than
 * being skipped or read up to. This is the opposite of a convenience: appending
 * rubbish to the end of this file would otherwise hide the newest anchor and
 * leave an older one answering as the latest, which is exactly how a record
 * rewritten after that older position would keep reporting itself anchored. An
 * index that cannot be read in full is one that cannot say what the latest
 * anchor is, and saying so is the only safe answer.
 */
async function readIndex(path: string): Promise<AnchorIndexOutcome<Anchor[]>> {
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

  const anchors: Anchor[] = [];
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
 * The same shape as the record's queue and for a weaker reason: appends here do
 * not depend on reading what came before, so this is about the file rather than
 * the contents. The signing queue in front of all this is what actually keeps
 * two anchors from being built at once.
 */
function createQueue(): <T>(work: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };
}

export function createAnchorIndex(path: string): AnchorIndex {
  const queue = createQueue();

  const latest = async (): Promise<AnchorIndexOutcome<Anchor | null>> => {
    const index = await readIndex(path);
    if (index.outcome !== 'ok') {
      return index;
    }
    return { outcome: 'ok', value: index.value.at(-1) ?? null };
  };

  const append = async (anchor: Anchor): Promise<AnchorIndexOutcome<Anchor>> =>
    queue(async (): Promise<AnchorIndexOutcome<Anchor>> => {
      try {
        await mkdir(dirname(path), { recursive: true });
        await appendFile(path, `${JSON.stringify(anchor)}\n`, 'utf8');
      } catch {
        return { outcome: 'unavailable', reason: UNWRITABLE };
      }
      return { outcome: 'ok', value: anchor };
    });

  return { latest, append };
}
