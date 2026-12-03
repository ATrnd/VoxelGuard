/**
 * The log itself: the file the record lives in, and the one door into it.
 *
 * One JSON object per line, appended, never rewritten — the same dull format as
 * `ledger.ts`, which was written that way against this module arriving. The
 * chain's arithmetic is in `log-chain.ts` and nothing here duplicates it.
 *
 * **The caller hands over a payload and nothing else.** Position, previous hash
 * and source are assigned here. If a caller could name its own `prev` it could
 * graft an entry onto any point in the record; if it could name its own `seq`
 * it could claim a place twice; if it could name its own hash the hash would
 * mean nothing; and if it could name its own source, provenance would be
 * whatever the caller said it was.
 *
 * **Appends are serialised.** Each one reads the last entry to learn where it
 * goes, and two that interleave between that read and their write would both
 * claim the same position and the same previous hash — a fork that verification
 * would report as a break at an entry nobody touched. One writer at a time, and
 * the queue is this module's business rather than any caller's.
 *
 * The last entry is re-read from the file every time rather than remembered.
 * Remembering it would be faster and would make an in-memory value
 * authoritative over the file, which is backwards for a record whose whole
 * point is that the file is the truth.
 *
 * Nothing here throws for an expected condition. A file that does not exist is
 * an empty record; a file that cannot be read is an outage and must never read
 * as empty, because an empty record is how a chain silently restarts.
 *
 * See openspec/changes/hash-chain-log/specs/trust-log/spec.md.
 */

import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { LogEntry, LogPayload, LogView } from '@voxel-guard/shared-types';

import { CHAIN_ANCHOR, canonicalBytes, hashEntry, verifyChain } from './log-chain.js';

/**
 * Where the record lives.
 *
 * Absolute, and derived from this module's own location rather than the
 * directory the server happened to be started in — the same rule the ledger
 * follows, for the same hard-won reason: a cwd-relative path once wrote the
 * live ledger into `server/server/`.
 */
export const LOG_PATH = fileURLToPath(new URL('../.log.jsonl', import.meta.url));

/** Reading or writing the record, as a value either way. */
export type LogOutcome<T> =
  | { readonly outcome: 'ok'; readonly value: T }
  /** The payload was not fit to record. Only ever produced by recording. */
  | { readonly outcome: 'refused'; readonly reason: string }
  /** The file could not be read or written. Never means "empty". */
  | { readonly outcome: 'unavailable'; readonly reason: string };

/**
 * Where the record has got to: the position of its latest entry and that
 * entry's own hash.
 *
 * This is the thing an anchor pins. It is deliberately not a `LogEntry` — an
 * anchor has no business carrying a payload, and a head that carried one would
 * invite anchoring the contents rather than the hash of them.
 *
 * An empty record has a head: position `0` and the chain's fixed starting
 * value. Asking an empty record where it has got to is a fair question with a
 * true answer, and refusing it would push the special case out into every
 * caller.
 */
export type LogHead = {
  /** `0` when nothing has been recorded. The first entry is at `1`. */
  readonly seq: number;
  /** The hash **stored on** the latest entry, or {@link CHAIN_ANCHOR}. */
  readonly hash: string;
};

export type TrustLog = {
  /**
   * Append one payload. The log assigns everything else, and answers the entry
   * it wrote so a caller can say what was recorded without reading the file.
   */
  readonly record: (payload: LogPayload) => Promise<LogOutcome<LogEntry>>;
  /** Every entry, together with the verdict of verifying them. */
  readonly read: () => Promise<LogOutcome<LogView>>;
  /**
   * Where the record has got to, for something outside it to pin.
   *
   * **The hash is read, never recomputed.** The head is what the record
   * *claims* about itself; testing that claim is `verifyChain`'s job, and a
   * head that quietly rehashed would launder an edited entry into an anchor and
   * make the anchor agree with the tampering it exists to catch.
   */
  readonly head: () => Promise<LogOutcome<LogHead>>;
};

/** Short, written by us. Never built from a path or a system message. */
const UNREADABLE = 'the log could not be read';
const UNWRITABLE = 'the log could not be written';

/**
 * Every kind the record knows.
 *
 * Declared here because `@voxel-guard/shared-types` ships no JavaScript, so a
 * runtime list cannot live beside the type it enumerates. The assertion below
 * is what keeps the two in step: add a payload kind to the type without adding
 * it here and this file stops compiling.
 */
const PAYLOAD_KINDS = ['verification', 'payment', 'delivery', 'age-verification'] as const;

/** Fails to compile if the list above and {@link LogPayload} disagree. */
type KindsAreExhaustive = LogPayload['kind'] extends (typeof PAYLOAD_KINDS)[number]
  ? (typeof PAYLOAD_KINDS)[number] extends LogPayload['kind']
    ? true
    : never
  : never;
const KINDS_COVER_EVERY_PAYLOAD: KindsAreExhaustive = true;
void KINDS_COVER_EVERY_PAYLOAD;

/**
 * How much one entry may be.
 *
 * A verification with fourteen checks is well under a kilobyte. The bound is
 * here so that one payload cannot become the whole file, not to be tuned.
 */
const MAX_PAYLOAD_BYTES = 8 * 1024;

/** Any scheme, not just http — `file://` has no business here either. */
const URL_SCHEME = /[a-z][a-z0-9+.-]*:\/\//i;

/**
 * A Concordium account address: fifty base58 characters, so no `0`, `O`, `I`
 * or `l`.
 *
 * Matched against a whole string value rather than searched for inside the
 * serialised payload, which is what keeps a 64-character transaction hash from
 * tripping it. A transaction is a public pointer to something that happened and
 * belongs in the record; an account is a machine identity and does not.
 */
const ACCOUNT_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{50}$/;

/** What was found, in words fit to repeat. Never the value itself. */
type Offence = 'a URL' | 'an account address';

/** The first thing in a payload that must not be recorded, if there is one. */
function offenceIn(value: unknown): Offence | null {
  if (typeof value === 'string') {
    if (URL_SCHEME.test(value)) {
      return 'a URL';
    }
    return ACCOUNT_ADDRESS.test(value) ? 'an account address' : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = offenceIn(item);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
  if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) {
      const found = offenceIn(item);
      if (found !== null) {
        return found;
      }
    }
  }
  return null;
}

/** Why a payload may not be recorded, or `null` when it may. */
function refusalFor(payload: LogPayload): string | null {
  if (!PAYLOAD_KINDS.includes(payload.kind)) {
    return 'the log was offered a payload of a kind it does not know';
  }
  if (
    canonicalBytes({ seq: 0, prev: CHAIN_ANCHOR, source: 'server-observed', payload }).length >
    MAX_PAYLOAD_BYTES
  ) {
    return 'the log was offered a payload larger than it accepts';
  }
  const offence = offenceIn(payload);
  return offence === null ? null : `the log refuses a payload carrying ${offence}`;
}

/** A line that is not an entry, which is what a half-finished write leaves. */
function entryFrom(line: string): LogEntry | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const { seq, prev, source, payload, hash } = parsed as Partial<LogEntry>;
  if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1) {
    return null;
  }
  if (typeof prev !== 'string' || typeof hash !== 'string') {
    return null;
  }
  if (source !== 'server-observed' && source !== 'browser-reported') {
    return null;
  }
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  return { seq, prev, source, payload, hash };
}

/** The readable entries, and the position of the first line that was not one. */
type ReadFile = {
  readonly entries: readonly LogEntry[];
  readonly firstUnreadable: number | null;
};

/**
 * Read the whole file.
 *
 * Reading **stops** at the first line that is not an entry, rather than
 * skipping it. A skipped line would shift every position after it and turn one
 * damaged line into a record that quietly disagrees with itself; and nothing
 * after a line that cannot be read can be shown to belong to the same chain.
 */
async function readFileEntries(path: string): Promise<LogOutcome<ReadFile>> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    // A record that does not exist yet is genuinely empty. Anything else is an
    // outage, and must not read as empty.
    if ((error as { code?: string }).code === 'ENOENT') {
      return { outcome: 'ok', value: { entries: [], firstUnreadable: null } };
    }
    return { outcome: 'unavailable', reason: UNREADABLE };
  }

  const entries: LogEntry[] = [];
  let position = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      continue;
    }
    position += 1;
    const entry = entryFrom(line);
    if (entry === null) {
      return { outcome: 'ok', value: { entries, firstUnreadable: position } };
    }
    entries.push(entry);
  }
  return { outcome: 'ok', value: { entries, firstUnreadable: null } };
}

/**
 * One at a time, in the order they were asked for.
 *
 * A failed piece of work must not stall the ones behind it, so the tail is
 * followed on both settlements.
 */
function createQueue(): <T>(work: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };
}

/** A record kept in a file, which is what makes it outlast the process. */
export function createTrustLog(path: string): TrustLog {
  const queue = createQueue();

  const read = async (): Promise<LogOutcome<LogView>> => {
    const file = await readFileEntries(path);
    if (file.outcome !== 'ok') {
      return file;
    }
    const { entries, firstUnreadable } = file.value;

    const verdict = verifyChain(entries);
    if (verdict.outcome === 'broken') {
      // An earlier break outranks the damaged line: the first failure is the
      // one worth reporting, and it is the one before this.
      return { outcome: 'ok', value: { entries, verdict } };
    }
    if (firstUnreadable !== null) {
      return {
        outcome: 'ok',
        value: {
          entries,
          verdict: { outcome: 'broken', at: firstUnreadable, problem: 'entry-unreadable' },
        },
      };
    }
    return { outcome: 'ok', value: { entries, verdict } };
  };

  /**
   * Not queued, for the same reason {@link read} is not: it writes nothing.
   *
   * Racing an append can only answer a head one entry behind, which anchors an
   * earlier position than it might have. That costs an anchor a little reach
   * and claims nothing untrue — whereas taking the queue would let a reader
   * hold up a writer, which is the wrong way round for a record whose appends
   * sit behind answers the server has already given.
   */
  const head = async (): Promise<LogOutcome<LogHead>> => {
    const file = await readFileEntries(path);
    if (file.outcome !== 'ok') {
      return file;
    }

    const { entries, firstUnreadable } = file.value;
    if (firstUnreadable !== null) {
      // The entries before the damage are a prefix, not a record. Answering a
      // head from them would offer an earlier position as the latest one, and
      // anchoring that would pin a record that reads broken to a hash that
      // reads sound. There is no honest head here.
      return { outcome: 'unavailable', reason: UNREADABLE };
    }

    const last = entries.at(-1);
    if (last === undefined) {
      return { outcome: 'ok', value: { seq: 0, hash: CHAIN_ANCHOR } };
    }
    return { outcome: 'ok', value: { seq: last.seq, hash: last.hash } };
  };

  const record = async (payload: LogPayload): Promise<LogOutcome<LogEntry>> => {
    const refusal = refusalFor(payload);
    if (refusal !== null) {
      return { outcome: 'refused', reason: refusal };
    }

    return queue(async (): Promise<LogOutcome<LogEntry>> => {
      const file = await readFileEntries(path);
      if (file.outcome !== 'ok') {
        return file;
      }

      const { entries, firstUnreadable } = file.value;
      if (firstUnreadable !== null) {
        // Appending onto damage would chain a sound entry to an unsound one and
        // bury the break under later entries that all verify.
        return { outcome: 'unavailable', reason: UNREADABLE };
      }

      const last = entries.at(-1);
      const entry: LogEntry = (() => {
        const seq = last === undefined ? 1 : last.seq + 1;
        const prev = last === undefined ? CHAIN_ANCHOR : last.hash;
        // Stamped here, never taken from the caller.
        const source = 'server-observed' as const;
        return { seq, prev, source, payload, hash: hashEntry({ seq, prev, source, payload }) };
      })();

      try {
        await mkdir(dirname(path), { recursive: true });
        await appendFile(path, `${JSON.stringify(entry)}\n`, 'utf8');
      } catch {
        return { outcome: 'unavailable', reason: UNWRITABLE };
      }
      return { outcome: 'ok', value: entry };
    });
  };

  return { record, read, head };
}
