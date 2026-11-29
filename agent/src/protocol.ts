/**
 * The x402 header names, as the agent declares them.
 *
 * The same three strings the server's payer declares, and deliberately not
 * imported from it — the agent shares no code with the game. What stops the two
 * drifting is the type: each literal comes from `@voxel-guard/shared-types`, so
 * a constant here that is not exactly the payer's string is a compile error.
 *
 * They are then measured on the wire in `round-trip.test.ts`, against the
 * library's own resource server rather than against themselves. That
 * measurement is why these are not guesses: a wrong name is indistinguishable
 * from sending no payment, so the merchant would answer `402` forever instead
 * of failing.
 */

import type {
  PaymentRequiredHeader,
  PaymentResponseHeader,
  PaymentSignatureHeader,
} from '@voxel-guard/shared-types';

/** The header the payer sends its signed payment under. */
export const PAYMENT_SIGNATURE_HEADER: PaymentSignatureHeader = 'PAYMENT-SIGNATURE';

/** The header the merchant states its payment requirements in. */
export const PAYMENT_REQUIRED_HEADER: PaymentRequiredHeader = 'PAYMENT-REQUIRED';

/** The header the merchant reports a settled payment in. */
export const PAYMENT_RESPONSE_HEADER: PaymentResponseHeader = 'PAYMENT-RESPONSE';
