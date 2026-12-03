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
  Anchor,
  AnchorStanding,
  LogReadout,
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
  | { readonly outcome: 'read'; readonly view: LogReadout }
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

/**
 * A standing, or `null` when what came back is not one.
 *
 * Re-validated like everything else here, and for a sharper reason than
 * usual: `contradicted` is an accusation, and `anchored` is the one thing in
 * this page that claims a record is genuine. Neither may be arrived at by
 * trusting a field that happened to be shaped roughly right.
 */
function readStanding(value: unknown): AnchorStanding | null {
  const held = record(value);
  if (held === null) {
    return null;
  }

  const hash = held['hash'];
  const transaction = held['transaction'];
  const seq = held['seq'];
  const place = typeof seq === 'number' && Number.isInteger(seq) && seq >= 1;

  if (held['outcome'] === 'none') {
    return { outcome: 'none' };
  }
  if (held['outcome'] === 'anchored') {
    const beyond = held['beyond'];
    if (!place || typeof hash !== 'string' || typeof transaction !== 'string') {
      return null;
    }
    // `beyond` is not optional on purpose: a reader must not be able to show an
    // anchored record without showing how much of it the anchor misses.
    if (typeof beyond !== 'number' || !Number.isInteger(beyond) || beyond < 0) {
      return null;
    }
    return { outcome: 'anchored', seq, hash, transaction, beyond };
  }
  if (held['outcome'] === 'contradicted') {
    return place && typeof transaction === 'string'
      ? { outcome: 'contradicted', seq, transaction }
      : null;
  }
  if (held['outcome'] === 'unconfirmed') {
    const reason = held['reason'];
    return typeof reason === 'string' && reason !== '' ? { outcome: 'unconfirmed', reason } : null;
  }
  return null;
}

/** The whole answer, or `null` when it is not shaped like one. */
function readView(value: unknown): LogReadout | null {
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
  if (verdict === null) {
    return null;
  }
  // The standing is required, not optional. A server that answered without one
  // is not one this page understands, and defaulting it to "nothing anchored"
  // would invent reassurance nobody sent.
  const anchor = readStanding(held['anchor']);
  return anchor === null ? null : { entries: read, verdict, anchor };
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

/**
 * What asking the server to anchor came back with.
 *
 * The three outcomes the server can answer, plus `unreachable` for every way
 * the asking itself failed. They are kept apart because they say different
 * things to whoever pressed: `failed` means the server tried and the chain did
 * not take it; `unreachable` means we do not know whether it tried.
 */
export type AnchorWriting =
  | { readonly outcome: 'anchored'; readonly anchor: Anchor }
  | { readonly outcome: 'nothing-to-anchor' }
  | { readonly outcome: 'failed'; readonly reason: string }
  | { readonly outcome: 'unreachable'; readonly reason: string };

/** Asking the server to anchor the record now. */
export type AnchorAsk = () => Promise<AnchorWriting>;

/** Short, written by us. Never built from a server message. */
const NOT_ASKED = 'the server could not be asked to anchor';

/** An anchor, or `null` when what came back is not one. */
function readAnchor(value: unknown): Anchor | null {
  const held = record(value);
  if (held === null) {
    return null;
  }
  const { seq, hash, transaction } = held;
  if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1) {
    return null;
  }
  return typeof hash === 'string' && typeof transaction === 'string'
    ? { seq, hash, transaction }
    : null;
}

/**
 * Ask the server to anchor.
 *
 * **Sends no body at all.** Everything anchored comes from the record the
 * server holds, so there is nothing for the page to send — and the server
 * rejects a request carrying a field rather than ignoring it, so inventing one
 * here would be refused rather than quietly tolerated.
 *
 * The timeout is longer than a read's, because anchoring waits for the chain.
 */
export function createAnchorAsk(settings: LogReaderSettings): AnchorAsk {
  return async (): Promise<AnchorWriting> => {
    let response: Response;
    try {
      response = await fetch(`${settings.serverUrl}/anchor`, {
        method: 'POST',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(settings.timeoutMs),
      });
    } catch {
      return { outcome: 'unreachable', reason: NOT_ASKED };
    }

    if (!response.ok) {
      return { outcome: 'unreachable', reason: NOT_ASKED };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { outcome: 'unreachable', reason: NOT_ASKED };
    }

    const held = record(body);
    if (held === null) {
      return { outcome: 'unreachable', reason: NOT_ASKED };
    }
    if (held['outcome'] === 'nothing-to-anchor') {
      return { outcome: 'nothing-to-anchor' };
    }
    if (held['outcome'] === 'anchored') {
      const anchor = readAnchor(held['anchor']);
      return anchor === null
        ? { outcome: 'unreachable', reason: NOT_ASKED }
        : { outcome: 'anchored', anchor };
    }
    if (held['outcome'] === 'failed') {
      const reason = held['reason'];
      // The server's reason is shown, because it is the server's own short text
      // and it is the only thing that says *why* the anchor did not happen.
      return typeof reason === 'string' && reason !== ''
        ? { outcome: 'failed', reason }
        : { outcome: 'unreachable', reason: NOT_ASKED };
    }
    return { outcome: 'unreachable', reason: NOT_ASKED };
  };
}
