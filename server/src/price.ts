/**
 * What a thing costs, in EUDemo, in the only form that is safe to state.
 *
 * **Why a money string is not merely discouraged here.** `@x402/concordium`'s
 * `parsePrice` has two branches. An object carrying `amount` is required to
 * carry `asset` too and is passed through untouched — no conversion, no asset
 * substitution — which is why EUDemo needs no registration anywhere. Anything
 * else is treated as money and goes to `getDefaultAsset`, whose table on
 * Concordium holds **USDR only**.
 *
 * The gate measured what that means: `'$1.00'` does **not** throw. It resolves
 * to USDR, silently, and nothing in the result says EUDemo was not used. The
 * throw needs an explicit ticker the network lacks (`'$1.00 EUDemo'`). So there
 * is no loud failure to catch a mistake, and the type below is the whole
 * defence: {@link Price} has no shape a string could occupy, and
 * {@link eudemo} is the only way to make one.
 *
 * See openspec/changes/eudemo-payment/design.md and server/src/x402-gate.test.ts.
 */

/** EUDemo's token id, as the registry, the chain and x402 all spell it. */
export const EUDEMO_ASSET = 'EUDemo';

/** EUDemo is a PLT with six decimals. */
export const EUDEMO_DECIMALS = 6;

/** One whole EUDemo, in the smallest unit. */
const ONE_EUDEMO_ATOMIC = 10n ** BigInt(EUDEMO_DECIMALS);

/**
 * A price x402 can be given, and that nothing else can be mistaken for.
 *
 * `amount` is in EUDemo's smallest unit, as text: an atomic amount is compared
 * and handed on, and money should not be a float. The literal `asset` type is
 * what stops another asset being named here by accident.
 */
export type Price = {
  readonly amount: string;
  readonly asset: typeof EUDEMO_ASSET;
};

/** What was wrong with an amount. Never carries the amount itself. */
export type AmountProblem = 'not-a-number' | 'negative' | 'too-many-decimals' | 'too-large';

export type PriceResult =
  | { readonly outcome: 'ok'; readonly price: Price }
  | { readonly outcome: 'invalid'; readonly problem: AmountProblem };

/** Twenty digits of atomic units is far more EUDemo than exists. */
const MAX_ATOMIC_DIGITS = 20;

/**
 * A price in whole EUDemo, written the way a person would: `'0.25'`.
 *
 * Converted here, once, so no caller has to know the number of decimals — the
 * mistake this function exists to prevent is a caller sending 0.25 where
 * 250000 belonged, or the reverse.
 */
export function eudemo(whole: string): PriceResult {
  const trimmed = whole.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return { outcome: 'invalid', problem: 'not-a-number' };
  }
  if (trimmed.startsWith('-')) {
    return { outcome: 'invalid', problem: 'negative' };
  }

  const [units, fraction = ''] = trimmed.split('.');
  if (fraction.length > EUDEMO_DECIMALS) {
    // Rounding somebody's money silently is worse than refusing it.
    return { outcome: 'invalid', problem: 'too-many-decimals' };
  }

  const atomic =
    BigInt(units ?? '0') * ONE_EUDEMO_ATOMIC + BigInt(fraction.padEnd(EUDEMO_DECIMALS, '0') || '0');

  if (atomic.toString().length > MAX_ATOMIC_DIGITS) {
    return { outcome: 'invalid', problem: 'too-large' };
  }

  return { outcome: 'ok', price: { amount: atomic.toString(), asset: EUDEMO_ASSET } };
}

/**
 * A price already in the smallest unit.
 *
 * For a cap read from a setting, or an amount that arrived as atomic units
 * already. Still goes through a check, so a malformed one cannot reach x402.
 */
export function eudemoAtomic(atomic: string): PriceResult {
  const trimmed = atomic.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { outcome: 'invalid', problem: 'not-a-number' };
  }
  if (trimmed.length > MAX_ATOMIC_DIGITS) {
    return { outcome: 'invalid', problem: 'too-large' };
  }
  // Normalised, so '0250000' and '250000' are one value and comparisons of the
  // text cannot disagree with comparisons of the number.
  return { outcome: 'ok', price: { amount: BigInt(trimmed).toString(), asset: EUDEMO_ASSET } };
}

/**
 * Whether `amount` is more than `cap`, both in the smallest unit.
 *
 * Compared as `bigint`, never as text or as `number`: `'1000000' < '900000'` is
 * true as text, and an atomic amount can exceed what a `number` holds exactly.
 */
export function exceeds(amount: string, cap: string): boolean {
  return BigInt(amount) > BigInt(cap);
}

/** Whether `balance` covers `amount`, both in the smallest unit. */
export function covers(balance: string, amount: string): boolean {
  return BigInt(balance) >= BigInt(amount);
}

/**
 * What the one service in scope costs: 0.25 EUDemo.
 *
 * A constant because there is one service. A price list belongs with the
 * service catalogue, which does not exist yet. Well under the configured cap,
 * so the cap stays a backstop against a wrong price rather than a limit the
 * demo runs up against.
 */
export const MARKET_DATA_REPORT_ATOMIC = '250000';
