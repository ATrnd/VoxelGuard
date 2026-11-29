/**
 * The x402 header names, pinned so two processes cannot disagree about them.
 *
 * `@x402/core` ships encoders for these headers' *values* but exports no
 * constant for their *names*, so the names are ours. They used to be the
 * payer's alone, measured against the merchant in one round-trip test, because
 * both lived in the server.
 *
 * They do not any more: the payer is the server's and the merchant is the
 * agent's. A literal type per name is what keeps the measurement meaningful
 * across that split — each side declares its own constant, and the compiler
 * rejects a constant that is not exactly this string. Drift is a type error
 * rather than a silent loop.
 *
 * **Why a silent loop is the failure mode.** The payer first said `X-PAYMENT`,
 * copied from the library's v1 compatibility path, where the resource server
 * reads `payment-signature`. A wrong name is indistinguishable from sending no
 * payment at all, so the merchant answers `402` forever instead of failing.
 * There is nothing to catch downstream, which is why the names are pinned here
 * and measured on the wire in `agent/src/round-trip.test.ts`.
 */

/** The header the payer sends its signed payment under. */
export type PaymentSignatureHeader = 'PAYMENT-SIGNATURE';

/** The header the merchant states its payment requirements in. */
export type PaymentRequiredHeader = 'PAYMENT-REQUIRED';

/** The header the merchant reports a settled payment in. */
export type PaymentResponseHeader = 'PAYMENT-RESPONSE';
