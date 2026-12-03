/**
 * Minting the reference that names one age check.
 *
 * **It is minted here, in the server, and that is the whole point.** An order
 * reference is minted in the browser, because an order is the browser's
 * bookkeeping and the server only ever validates what it is sent. A session
 * reference is the opposite: it is what an unlocked feature is asked for, so a
 * caller that could choose one could name a session that is not theirs and ask
 * whether it is unlocked — or, worse, be handed one. So the browser never
 * proposes a session and only ever carries back the one it was given.
 *
 * The format is `web/src/services/order-ref.ts`'s, deliberately, because the
 * reasoning there holds here too and a second scheme would be a second thing to
 * check: `age-<UTC stamp>-<ten random base32>`. **The randomness is what makes
 * it unique** — fifty bits in ten characters — and the stamp is there only so
 * that two references in a server's output can be told apart by eye.
 *
 * It is a different generator rather than a shared one because the browser
 * cannot be the one that mints this, and a function in `web/src/services`
 * reached from the server would invert exactly the rule above.
 */

import type { AgeSessionRef } from '@voxel-guard/shared-types';

/** Minting one reference. Injected, so the gate reads no clock of its own. */
export type NewAgeSessionRef = () => AgeSessionRef;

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
 * exactly eight of the two hundred and fifty-six byte values. Reducing a byte
 * modulo an alphabet that does *not* divide 256 quietly favours the early
 * symbols; changing {@link BASE32} to such a length would reintroduce that,
 * which is why the distribution is asserted in the tests rather than trusted.
 *
 * Nothing catches a cryptographic source that throws, on purpose: a reference
 * drawn from a weaker source would look exactly like a good one, and it unlocks
 * something. A throw is the safe failure.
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
 * **UTC, never local**, for the reason `order-ref.ts` gives: a local stamp
 * would make two machines disagree about which check came first and would jump
 * an hour twice a year. Note the contrast with the age *cutoff*, which is local
 * because it is computed inside the SDK and we do not control it — see
 * `docs/handoff/obligations.md`. This half we do control, so it is UTC.
 */
function stampOf(now: Date): string {
  // `2026-12-03T14:30:55.123Z` → `20261203-143055`
  const iso = now.toISOString();
  const date = iso.slice(0, 10).replaceAll('-', '');
  const time = iso.slice(11, 19).replaceAll(':', '');
  return `${date}-${time}`;
}

/**
 * A generator of session references unique across sessions.
 *
 * Shaped as a factory rather than a bare function so that what the gate holds
 * is always a thing it was handed — the shape `order-ref.ts` uses and for the
 * same reason.
 */
export function createAgeSessionRefs(): NewAgeSessionRef {
  return (): AgeSessionRef => `age-${stampOf(new Date())}-${randomPart()}` as AgeSessionRef;
}

/**
 * A generator that counts, for tests that are clearer naming their sessions.
 *
 * Here beside the real one rather than in a test helper, as `order-ref.ts` does
 * it: a reader comparing the two can see in one place what predictability
 * costs. Nothing a player reaches uses this — the gate defaults to
 * {@link createAgeSessionRefs}, and only a caller that passes this in gets it.
 */
export function createCountingAgeSessionRefs(prefix = 'age-session'): NewAgeSessionRef {
  let count = 0;
  return (): AgeSessionRef => {
    count += 1;
    return `${prefix}-${String(count)}` as AgeSessionRef;
  };
}
