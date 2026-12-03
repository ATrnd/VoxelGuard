/**
 * The bytes an anchor registers on chain, and reading them back.
 *
 * Pure: no key, no node, no clock, no file. Building the bytes and deciding
 * what they mean are kept apart from signing and submitting on purpose, because
 * this is the part that has to be exactly right and the part a test can hold
 * still.
 *
 * **The format.** UTF-8 JSON, keys always in the order `v, seq, hash, prev`,
 * and `prev` omitted rather than null when there is no predecessor. Chosen over
 * a packed binary form because the audience for an anchor is a person looking
 * at a block explorer: 167 bytes that read as themselves beat 69 that need a
 * decoder. See `openspec/changes/log-anchor/design.md`, "The bytes".
 *
 * **What is deliberately absent.** No order reference, no delivery reference,
 * no account address. The anchored hash already commits to every entry up to
 * its position — order references included — so naming one adds nothing a
 * reader could not already check against the record, while a chain is public
 * and permanent and an order reference is what fetches the report bought for
 * it. There is no field here one could be put in.
 *
 * **Reading is suspicious and writing is not.** The facts handed to
 * {@link anchorBytes} come from the server's own record; the bytes handed to
 * {@link factsFrom} come off a public chain, where anybody may register
 * anything at all. So the reader checks every field and refuses anything that
 * is not exactly the shape we write.
 */

import type { AnchorFacts } from '@voxel-guard/shared-types';

/**
 * How much one `register-data` transaction may carry.
 *
 * A chain constant, not a preference: `MAX_REGISTERED_DATA_SIZE` in
 * `concordium_base`. The SDK's `DataBlob` enforces it too — it is checked here
 * so the refusal is ours, in words we wrote, before anything reaches a node.
 */
export const MAX_REGISTER_DATA_BYTES = 256;

/** The version this module writes, and the only one it will read. */
export const ANCHOR_VERSION = 1;

/** Short, written by us. Never built from a system message. */
const TOO_LONG = 'the anchor would not fit in one transaction';
const NOT_AN_ANCHOR = 'the registered data is not an anchor';

export type AnchorBytes =
  | { readonly outcome: 'ok'; readonly value: Uint8Array }
  | { readonly outcome: 'refused'; readonly reason: string };

export type AnchorFactsRead =
  | { readonly outcome: 'ok'; readonly value: AnchorFacts }
  /** Not ours, or not this version. Never a reason to doubt the record. */
  | { readonly outcome: 'unreadable'; readonly reason: string };

/**
 * The on-chain spelling of the facts.
 *
 * Keys are spelled short (`v`, `prev`) and the shape keys are spelled long
 * because this is what a person reads; `AnchorFacts` is what the code reads,
 * and the two are allowed to differ.
 */
type AnchorJson = {
  readonly v: number;
  readonly seq: number;
  readonly hash: string;
  readonly prev?: string;
};

/**
 * Build the bytes for one anchor.
 *
 * The object is assembled with its keys in their final order and stringified,
 * so the same facts always give the same bytes — which is what lets a reader
 * recompute them rather than trust us about them.
 */
export function anchorBytes(facts: AnchorFacts): AnchorBytes {
  const json: AnchorJson =
    facts.previous === null
      ? { v: facts.version, seq: facts.seq, hash: facts.hash }
      : { v: facts.version, seq: facts.seq, hash: facts.hash, prev: facts.previous };

  const value = new TextEncoder().encode(JSON.stringify(json));
  if (value.byteLength > MAX_REGISTER_DATA_BYTES) {
    return { outcome: 'refused', reason: TOO_LONG };
  }
  return { outcome: 'ok', value };
}

/** 64 lowercase hex, which is both a chain hash and an entry hash. */
function isHash(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

/** A position in the record: a whole number, and at least the first entry. */
function isPosition(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/**
 * Read bytes off the chain back into facts.
 *
 * Refuses rather than throws, and refuses **unknown fields** rather than
 * ignoring them: data registered by somebody else that happens to parse must
 * not be read as one of ours, and a field we do not understand means these
 * bytes were written by something that knew more than this module does.
 */
export function factsFrom(bytes: Uint8Array): AnchorFactsRead {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(bytes));
  } catch {
    return { outcome: 'unreadable', reason: NOT_AN_ANCHOR };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { outcome: 'unreadable', reason: NOT_AN_ANCHOR };
  }

  const fields = new Set(Object.keys(parsed));
  for (const field of fields) {
    if (field !== 'v' && field !== 'seq' && field !== 'hash' && field !== 'prev') {
      return { outcome: 'unreadable', reason: NOT_AN_ANCHOR };
    }
  }

  const { v, seq, hash, prev } = parsed as Partial<AnchorJson>;
  if (v !== ANCHOR_VERSION || !isPosition(seq) || !isHash(hash)) {
    return { outcome: 'unreadable', reason: NOT_AN_ANCHOR };
  }
  if (fields.has('prev') && !isHash(prev)) {
    return { outcome: 'unreadable', reason: NOT_AN_ANCHOR };
  }

  return {
    outcome: 'ok',
    value: {
      version: ANCHOR_VERSION,
      seq,
      hash,
      previous: fields.has('prev') ? (prev ?? null) : null,
    },
  };
}
