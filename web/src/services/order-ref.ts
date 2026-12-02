/**
 * Minting the reference that names an order.
 *
 * **It has to be unique across sessions, not merely within one.** A per-session
 * counter gave every session the same `order-1`, `order-2`, `order-3`, and the
 * server's ledger — which keys on the string and refuses what it has already
 * settled — correctly refused the first paid press of every live round. That
 * cost one wasted press, then two, and grew by one every round anybody played.
 * A player meeting it would be told their order was already attempted, with
 * nothing they could act on.
 *
 * Lives here, in `services`, rather than beside the stand-ins where the counter
 * was: `fake-services` exists to be deterministic, and a reference unique
 * across sessions needs a clock and a source of randomness. It is also the only
 * generator in the repo, so the real interface reaches this one rather than
 * inventing a second that could disagree with it.
 *
 * See openspec/changes/unique-order-refs/design.md.
 */

import { toOrderRef, type OrderRef } from '../game/index';

/** Minting one reference. Injected, so the runtime reads no clock of its own. */
export type NewOrderRef = () => OrderRef;

/**
 * RFC 4648's base32 alphabet, lowercased.
 *
 * No `0`, `1` or `8`, so nothing in a reference can be misread as a letter.
 */
const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

/** How many random characters a reference carries. Ten is fifty bits. */
const RANDOM_LENGTH = 10;

/**
 * The random half, drawn from the platform's cryptographic source.
 *
 * **`byte & 31` is exactly unbiased here, and that is arithmetic rather than
 * luck**: 256 is 8 × 32, so each of the thirty-two symbols is produced by
 * exactly eight of the two hundred and fifty-six byte values. The usual version
 * of this code reduces a byte modulo an alphabet that does *not* divide 256 —
 * 58, or 62 — which quietly favours the early symbols and needs rejection
 * sampling to fix. Changing {@link BASE32} to a length that does not divide 256
 * would reintroduce that, which is why the distribution is asserted in the
 * tests rather than trusted.
 */
function randomPart(): string {
  const bytes = new Uint8Array(RANDOM_LENGTH);
  crypto.getRandomValues(bytes);

  let out = '';
  for (const byte of bytes) {
    // Five bits of the byte, which is exactly one symbol.
    out += BASE32[byte & 31];
  }
  return out;
}

/**
 * The time half: `YYYYMMDD-HHMMSS`, in UTC.
 *
 * Not what makes a reference unique — the random half does that. It is here so
 * a reference is legible in the three places it surfaces with no context
 * around it: a ledger line, a log entry and a downloaded file's name. Somebody
 * reading two of those side by side can see which order came first without
 * decoding anything.
 *
 * **UTC, never local.** A local stamp would make two machines disagree about
 * which order came first and would jump an hour twice a year, in a string that
 * is meant to sort and that goes into an append-only record.
 */
function stampOf(now: Date): string {
  // `2026-12-02T14:30:55.123Z` → `20261202-143055`
  const iso = now.toISOString();
  const date = iso.slice(0, 10).replaceAll('-', '');
  const time = iso.slice(11, 19).replaceAll(':', '');
  return `${date}-${time}`;
}

/**
 * A generator of references unique across sessions.
 *
 * Shaped as a factory rather than a bare function so that what the runtime is
 * given is always a thing that was handed to it — see `design.md`, "The
 * generator is given to the runtime, never reached for".
 */
export function createOrderRefs(): NewOrderRef {
  return (): OrderRef => toOrderRef(`ord-${stampOf(new Date())}-${randomPart()}`);
}

/**
 * A generator that counts, for tests that are clearer naming their orders.
 *
 * Here rather than in a test helper because it is the counterpart of the real
 * one and belongs beside it: a reader comparing the two can see in one place
 * what predictability costs. It is never reached by any path a player takes —
 * `createRoundSession` defaults to {@link createOrderRefs}, and only a caller
 * that passes this in gets it.
 */
export function createCountingOrderRefs(prefix = 'order'): NewOrderRef {
  let count = 0;
  return (): OrderRef => {
    count += 1;
    return toOrderRef(`${prefix}-${String(count)}`);
  };
}
