/**
 * What the agent charges, and the comparison that decides whether it was paid.
 *
 * **This module is the price's source of truth.** The server used to hold it,
 * because the server started the merchant; now the agent states it and the
 * server learns it from the `402` answer. That is the point of the merchant
 * being a separate party: a buyer cannot name its own price, and a seller that
 * takes the price from the request is not selling anything.
 *
 * The {@link Price} type comes from `@voxel-guard/shared-types`, so the shape
 * cannot drift from the one the payer and the browser use. What a money string
 * would do is documented there, and is the reason the type has no shape a
 * string can occupy: `'$1.00'` does not throw, it silently resolves to USDR.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import type { EudemoAsset, Price } from '@voxel-guard/shared-types';

/** EUDemo's token id, as the registry, the chain and x402 all spell it. */
export const EUDEMO_ASSET: EudemoAsset = 'EUDemo';

/** EUDemo is a PLT with six decimals. */
export const EUDEMO_DECIMALS = 6;

/**
 * What the market data report costs: 0.25 EUDemo.
 *
 * A constant because there is one service. A price list belongs with a service
 * catalogue, which does not exist. Written in atomic units — the smallest unit,
 * of which there are a million to the EUDemo — because that is the only form
 * x402 is given, and converting at the boundary is where 0.25 gets sent where
 * 250000 belonged.
 */
export const MARKET_DATA_REPORT_PRICE: Price = {
  amount: '250000',
  asset: EUDEMO_ASSET,
};

/**
 * Whether `paid` covers `price`, both in the smallest unit.
 *
 * Compared as `bigint`, never as text and never as `number`: `'1000000' <
 * '900000'` is true as text, and an atomic amount can exceed what a `number`
 * holds exactly. Overpaying is accepted — the agent was paid at least what it
 * asked, and refusing somebody's excess money would be a strange way to fail.
 */
export function covers(paid: string, price: string): boolean {
  return BigInt(paid) >= BigInt(price);
}

/**
 * Whether some text is a whole number of atomic units.
 *
 * Checked before it reaches {@link covers}, which would otherwise throw on
 * anything `BigInt` cannot parse — and a throw while establishing a payment is
 * how "we could not check" turns into a crash.
 */
export function isAtomicAmount(value: string): boolean {
  return /^[0-9]{1,20}$/.test(value.trim());
}
