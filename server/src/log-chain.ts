/**
 * The chain: how an entry is hashed, and how a record is checked.
 *
 * Pure. Nothing here opens a file, reads a clock or knows where the log lives —
 * `log.ts` does that. Kept apart because every guarantee the record makes rests
 * on these two functions, and a bug in either would be invisible until a tamper
 * went uncaught, so they are testable without a filesystem.
 *
 * **What an intact verdict means.** The entries are consistent with one
 * another. It is *not* a claim that they are the entries that were written:
 * anyone able to edit one entry can rehash every entry after it and present an
 * intact chain. {@link verifyChain} cannot see that and says so in its own
 * tests. Closing it needs the latest hash kept somewhere its holder cannot
 * rewrite, which is `log-anchor`'s job.
 *
 * See openspec/changes/hash-chain-log/specs/trust-log/spec.md.
 */

import { createHash } from 'node:crypto';

import type { LogEntry, LogVerdict } from '@voxel-guard/shared-types';

/** Plain data, as a record can hold it. Structural, so it is safe to restate. */
type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/**
 * Everything an entry's hash covers: itself minus the hash.
 *
 * Derived from {@link LogEntry} rather than written out, so a field added there
 * is hashed rather than silently left out of the hash — which is the one
 * mistake here that would not fail loudly.
 */
export type EntryToHash = Omit<LogEntry, 'hash'>;

/**
 * What the first entry's `prev` points at.
 *
 * A fixed value of a hash's own width, so the first entry is as bound to its
 * position as every later one. Without an anchor the first entry's `prev` would
 * be unconstrained, and deleting the original first entry would leave a chain
 * that still verified.
 */
export const CHAIN_ANCHOR = '0'.repeat(64);

/**
 * The same contents, in one order.
 *
 * Objects are sorted by key, recursively; arrays are left exactly as they are,
 * because their order is part of what they say — the checks behind a verdict
 * are a sequence, not a set.
 *
 * This is why a verdict survives the file being reformatted. Hashing the stored
 * line verbatim would be simpler and would make an untampered chain read as
 * broken over a changed key order or a trailing newline, and a verdict that
 * cannot survive reformatting is not a useful one.
 */
function canonical(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (typeof value === 'object' && value !== null) {
    const source = value as { readonly [key: string]: JsonValue };
    const sorted: Record<string, JsonValue> = {};
    for (const key of Object.keys(source).sort()) {
      sorted[key] = canonical(source[key] as JsonValue);
    }
    return sorted;
  }
  return value;
}

/** The exact bytes an entry's hash is taken over. Exported to be tested. */
export function canonicalBytes(entry: EntryToHash): string {
  return JSON.stringify(canonical(entry));
}

/**
 * An entry's hash, over its position, its previous hash, its source and its
 * payload — and not over itself.
 *
 * Hashing `source` is what stops provenance being changed quietly; hashing
 * `seq` is what stops an entry being moved. Both are load-bearing and both are
 * probed in the failing direction.
 */
export function hashEntry(entry: EntryToHash): string {
  return createHash('sha256').update(canonicalBytes(entry), 'utf8').digest('hex');
}

/** The hash an entry should carry, given what it holds. */
function rehash(entry: LogEntry): string {
  return hashEntry({
    seq: entry.seq,
    prev: entry.prev,
    source: entry.source,
    payload: entry.payload,
  });
}

/**
 * Whether a record holds together, and where it stops if not.
 *
 * Reports the **earliest** failure only. Every entry after an edited one fails
 * too, and listing them all says less than naming the first.
 *
 * `at` is the position the reader should look at — the entry's place in the
 * file, counting from 1 — which for a gap is a position that has no line.
 *
 * The checks run in a fixed order, so breaking two things at once always names
 * the same problem:
 *
 * 1. The first entry is not anchored. Said first because "the record does not
 *    start at the beginning" is more use than anything about its contents.
 * 2. A position that is not the one expected. Because `seq` is hashed, an entry
 *    whose number disagrees with its place while its hash still matches has not
 *    been edited — lines were removed or moved.
 * 3. A link pointing at the wrong entry.
 * 4. Contents that do not match their hash.
 *
 * **A removal and a reorder are the same answer here, and that is honest.** At
 * the first break both look identical: an entry whose own hash is valid sitting
 * in a place that is not its own. Telling them apart needs reading ahead for
 * the number that went missing, which would mean reporting something other than
 * the first break. So both are `position-missing`, and the position named is
 * where the chain stopped running in order.
 */
export function verifyChain(entries: readonly LogEntry[]): LogVerdict {
  // Carried rather than read back out of the list, so the walk never indexes
  // backwards and the anchor is simply where it starts.
  let prev = CHAIN_ANCHOR;

  for (const [index, entry] of entries.entries()) {
    const at = index + 1;

    if (index === 0 && entry.prev !== CHAIN_ANCHOR) {
      return { outcome: 'broken', at, problem: 'first-entry-not-anchored' };
    }
    if (entry.seq !== at) {
      return { outcome: 'broken', at, problem: 'position-missing' };
    }
    if (entry.prev !== prev) {
      return { outcome: 'broken', at, problem: 'link-points-elsewhere' };
    }
    if (rehash(entry) !== entry.hash) {
      return { outcome: 'broken', at, problem: 'contents-do-not-match-hash' };
    }

    prev = entry.hash;
  }

  // An empty record is a consistent record: nothing has been written, which is
  // a different thing from something having been taken away.
  return { outcome: 'intact', entries: entries.length };
}
