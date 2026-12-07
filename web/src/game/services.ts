/**
 * What the game sells, as the player-facing window reads it.
 *
 * Decision 3 of `docs/visual-spec/03b-service-window.md`: the price and the
 * agent count come from here, and the window formats whatever this says. It
 * types no figure of its own.
 *
 * **Why this lives in `game` and not in `ui`.** A price is a {@link Price}, and
 * `eslint.config.mjs:32` does not let the `ui` layer see
 * `@voxel-guard/shared-types`, while `game` already does. A catalogue is game
 * data in any case: what is for sale outlives how it is drawn.
 *
 * **Why the price is written here at all.** `agent/src/price.ts:35-38` is the
 * source of truth — the agent states its own price, as its own party — and the
 * browser can import neither it nor the server's copy. `shared-types` ships no
 * JavaScript, so it cannot hold the value either, only the type. This is
 * therefore a third copy, and `services.price.test.ts` reads the agent's source
 * as text and fails if the two ever disagree. That test is the reason the copy
 * is safe; without it this file would be the place the price goes quietly
 * stale.
 */

import type { Price } from '@voxel-guard/shared-types';

import { toServiceId, type ServiceId } from './ids';

/**
 * Re-exported so the view layers can name a price.
 *
 * `eslint.config.mjs` lets `ui` import `game` but not `@voxel-guard/shared-types`
 * directly, which is deliberate — the game owns the vocabulary the view is
 * allowed to see. A card showing an offer needs this type, and this is the door
 * it comes through.
 */
export type { Price } from '@voxel-guard/shared-types';

/** EUDemo is a PLT with six decimals, as every other party here also holds. */
export const EUDEMO_DECIMALS = 6;

/**
 * The market data report, in EUDemo's smallest unit.
 *
 * 0.25 EUDemo. Kept as atomic text for the same reason every other party does:
 * money is not a float.
 */
export const MARKET_DATA_REPORT_PRICE: Price = Object.freeze({
  amount: '250000',
  asset: 'EUDemo',
});

/**
 * How many agents answer a request for the market data report.
 *
 * **Three**, decided 2026-12-06: a round sends out the legit agent, a villain
 * and a stranger, and telling them apart is the game. So this is a promise about
 * what the player is about to meet, not a decoration.
 *
 * `design.md` decision 9 carries the obligation this puts on the round-flow
 * change: the cast it sends MUST equal this figure. A window promising three and
 * a round sending two is a lie the player sees; the honest way to hold it is for
 * the round flow to read this constant rather than declare its own count.
 */
export const MARKET_DATA_REPORT_AGENT_COUNT = 3;

/**
 * The service the age lock gates.
 *
 * Named here so that nothing which draws it has to type the id. The page wires
 * the lock to one card and the window finds that card by this id; two copies of
 * the string would be two places for a typo to put the lock on nothing, which
 * is a lock that silently is not there.
 */
export const AGE_RESTRICTED_SHOP_ID: ServiceId = toServiceId('age-restricted-shop');

/** One entry in the catalogue. */
export interface GameService {
  readonly id: ServiceId;
  /** As the card's heading shows it, before the card upper-cases it in CSS. */
  readonly name: string;
  readonly description: string;
  /** The facts row's second item: how and when it arrives. */
  readonly delivery: string;
  /** Which of the four drawings the card shows. */
  readonly icon: 'age' | 'data' | 'product' | 'travel';
  /**
   * Whether a player may ask for it.
   *
   * Decision 2: only the market data report. Nothing exists behind the other
   * three, so an available tile would be a dead end — the prototype marked
   * Product order available and that is the one thing not copied from it.
   */
  readonly available: boolean;
  /** Present only on an available service, because only one has a real price. */
  readonly price?: Price;
  readonly agentCount?: number;
}

/**
 * The four services, in the order the two-by-two grid reads them: row one left
 * to right, then row two.
 */
export const GAME_SERVICES: readonly GameService[] = Object.freeze([
  Object.freeze({
    id: toServiceId('market-data'),
    name: 'Market data report',
    description: "A JSON report of today's prices, delivered instantly.",
    delivery: 'Instant',
    icon: 'data' as const,
    available: true,
    price: MARKET_DATA_REPORT_PRICE,
    agentCount: MARKET_DATA_REPORT_AGENT_COUNT,
  }),
  Object.freeze({
    id: toServiceId('product-order'),
    name: 'Product order',
    description: 'A physical item, shipped to you.',
    delivery: 'Ships in 3 days',
    icon: 'product' as const,
    available: false,
  }),
  Object.freeze({
    id: AGE_RESTRICTED_SHOP_ID,
    name: 'Age-restricted shop',
    description: 'Buy age-restricted goods, 18+ verified privately.',
    delivery: 'Unlocks with the gatekeeper',
    icon: 'age' as const,
    available: false,
  }),
  Object.freeze({
    id: toServiceId('travel-booking'),
    name: 'Travel booking',
    description: 'An agent books your train or hotel.',
    delivery: 'Bookings open later',
    icon: 'travel' as const,
    available: false,
  }),
]);

/** The one service a player may actually ask for. */
export function availableServices(): readonly GameService[] {
  return GAME_SERVICES.filter((service) => service.available);
}

export function findService(id: ServiceId): GameService | undefined {
  return GAME_SERVICES.find((service) => service.id === id);
}
