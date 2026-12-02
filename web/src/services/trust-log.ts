/**
 * Reading the server's record, for anyone who wants to look at it.
 *
 * **The record is never kept here.** Every read goes to the server and the
 * answer is handed straight on. A reader that cached entries could not show the
 * record being tampered with — it would keep showing the copy it remembered,
 * which is the one thing a trust trail must never do.
 *
 * The answer is re-validated field by field rather than trusted, the same way
 * `verification.ts` treats a verdict. That is not about the server being
 * suspect: it is that a reply which is not shaped like a record must read as
 * "could not be read" rather than as an empty one, because an empty record is
 * a claim that nothing happened.
 *
 * See openspec/changes/hash-chain-log/specs/dev-round-page/spec.md.
 */

import type {
  LogEntry,
  LogProblem,
  LogSource,
  LogVerdict,
  LogView,
} from '@voxel-guard/shared-types';

/** Where the server is, and how long to wait for it. */
export type LogReaderSettings = {
  readonly serverUrl: string;
  readonly timeoutMs: number;
};

/**
 * What a read came back with.
 *
 * `unreachable` covers every way the record could not be had: no server
 * listening, a reply that is not a record, an outage the server reported. They
 * are one outcome because they all mean the same thing to a reader — the record
 * cannot be shown — and none of them may be mistaken for a record of nothing.
 */
export type LogReading =
  | { readonly outcome: 'read'; readonly view: LogView }
  | { readonly outcome: 'unreachable'; readonly reason: string };

/** Asking the server for its record. */
export type LogReader = () => Promise<LogReading>;

/** Short, written by us. Never built from a server message. */
const UNREACHABLE = 'the log could not be read';

const PROBLEMS: readonly LogProblem[] = [
  'contents-do-not-match-hash',
  'link-points-elsewhere',
  'position-missing',
  'first-entry-not-anchored',
  'entry-unreadable',
];

const SOURCES: readonly LogSource[] = ['server-observed', 'browser-reported'];

function record(value: unknown): { readonly [key: string]: unknown } | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as { readonly [key: string]: unknown })
    : null;
}

/** An entry, or `null` when what came back is not one. */
function readEntry(value: unknown): LogEntry | null {
  const held = record(value);
  if (held === null) {
    return null;
  }
  const { seq, prev, source, payload, hash } = held;
  if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1) {
    return null;
  }
  if (typeof prev !== 'string' || typeof hash !== 'string') {
    return null;
  }
  if (typeof source !== 'string' || !(SOURCES as readonly string[]).includes(source)) {
    return null;
  }
  const heldPayload = record(payload);
  if (heldPayload === null || typeof heldPayload['kind'] !== 'string') {
    return null;
  }
  // The payload is carried as the server wrote it. The page shows it and no
  // rule reads it, so narrowing it further here would only invent a second
  // place for the two sides to disagree about what an entry is about.
  return {
    seq,
    prev,
    source: source as LogSource,
    payload: payload as LogEntry['payload'],
    hash,
  };
}

/** A verdict, or `null` when what came back is not one. */
function readVerdict(value: unknown): LogVerdict | null {
  const held = record(value);
  if (held === null) {
    return null;
  }
  if (held['outcome'] === 'intact') {
    const entries = held['entries'];
    return typeof entries === 'number' && Number.isInteger(entries) && entries >= 0
      ? { outcome: 'intact', entries }
      : null;
  }
  if (held['outcome'] === 'broken') {
    const at = held['at'];
    const problem = held['problem'];
    if (typeof at !== 'number' || !Number.isInteger(at) || at < 1) {
      return null;
    }
    return typeof problem === 'string' && (PROBLEMS as readonly string[]).includes(problem)
      ? { outcome: 'broken', at, problem: problem as LogProblem }
      : null;
  }
  return null;
}

/** The whole answer, or `null` when it is not shaped like one. */
function readView(value: unknown): LogView | null {
  const held = record(value);
  if (held === null) {
    return null;
  }
  const entries = held['entries'];
  if (!Array.isArray(entries)) {
    return null;
  }
  const read: LogEntry[] = [];
  for (const candidate of entries) {
    const entry = readEntry(candidate);
    if (entry === null) {
      // One unreadable entry makes the whole answer unreadable. Dropping it
      // would silently shorten the record, which is a tamper this reader would
      // then be performing itself.
      return null;
    }
    read.push(entry);
  }
  const verdict = readVerdict(held['verdict']);
  return verdict === null ? null : { entries: read, verdict };
}

export function createLogReader(settings: LogReaderSettings): LogReader {
  return async (): Promise<LogReading> => {
    let response: Response;
    try {
      response = await fetch(`${settings.serverUrl}/log`, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(settings.timeoutMs),
      });
    } catch {
      // Nothing listening, or it took too long. Either way the record cannot
      // be shown, and that is not the same as it being empty.
      return { outcome: 'unreachable', reason: UNREACHABLE };
    }

    if (!response.ok) {
      return { outcome: 'unreachable', reason: UNREACHABLE };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { outcome: 'unreachable', reason: UNREACHABLE };
    }

    const view = readView(body);
    return view === null
      ? { outcome: 'unreachable', reason: UNREACHABLE }
      : { outcome: 'read', view };
  };
}
