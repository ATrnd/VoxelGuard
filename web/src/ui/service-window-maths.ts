/**
 * Every number and every sentence the service window shows, with no DOM in
 * sight.
 *
 * Decision 13 of `docs/visual-spec/03b-service-window.md`: the window's numbers
 * live in one module, the tests read them from here, and the stylesheet receives
 * them as CSS custom properties set from {@link SERVICE_WINDOW_CSS_VARIABLES} —
 * so the CSS cannot drift from what the tests check. The same approach as the
 * grid's maths module, and `service-window.source.test.ts` is the half that
 * fails if the stylesheet types one of these figures itself.
 *
 * The one number that cannot be a custom property is
 * {@link ONE_COLUMN_BREAKPOINT_PX}: a `@media` query cannot read `var()`. It is
 * declared here all the same, and the source test asserts the query's literal
 * still matches it.
 *
 * Colours, radii and shadows are deliberately **not** here. The brief's own
 * constant list is what defines this set, and a colour is judged against a
 * screenshot in a browser rather than against a test — `game-torii` proved that
 * the hard way, and only after a Display-P3 → sRGB conversion.
 */

/** The window's width: `min(860px, 92%)` of the padded area. */
export const WINDOW_MAX_WIDTH_PX = 860;
export const WINDOW_WIDTH_CAP_PERCENT = 92;

/** The padded area: 16 px at the top and sides, 140 px kept free at the bottom. */
export const EDGE_PADDING_PX = 16;
export const BOTTOM_KEPT_FREE_PX = 140;

/**
 * What the window's height may not exceed: the viewport less both reserves.
 *
 * Derived rather than typed. The brief states "viewport − 156 px", and 156 is
 * the sum of the two above — writing it again would be a second place for it to
 * be wrong.
 */
export const VERTICAL_RESERVE_PX = EDGE_PADDING_PX + BOTTOM_KEPT_FREE_PX;

/** The backdrop: `rgba(3, 5, 9, 0.6)` over a 2 px blur that is never animated. */
export const BACKDROP_DIM_ALPHA = 0.6;
export const BACKDROP_BLUR_PX = 2;

/** The entrance: opacity 0 → 1, scale 0.96 → 1, 8 px lower → place, over 220 ms. */
export const ENTRANCE_MS = 220;
export const ENTRANCE_SCALE = 0.96;
export const ENTRANCE_LIFT_PX = 8;
export const ENTRANCE_CURVE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/**
 * How long an animation lasts under `prefers-reduced-motion: reduce`.
 *
 * 1 ms rather than 0: the brief asks for 1 ms, and a non-zero duration still
 * fires a `transitionend`, so nothing waiting on one can hang.
 */
export const REDUCED_MOTION_MS = 1;

/** A card's border, background, shadow and lift all move over 140 ms. */
export const CARD_TRANSITION_MS = 140;

/**
 * Below this width the two-by-two grid becomes one column.
 *
 * At 900 px wide the window is about 799 px and still two by two; the stacking
 * happens at 760 and below.
 */
export const ONE_COLUMN_BREAKPOINT_PX = 760;

/**
 * The figures above, named as the stylesheet consumes them.
 *
 * Written onto the backdrop element on open, so every `var(--vg-sw-*)` in the
 * stylesheet resolves to the value this module declares and to nothing else.
 */
export const SERVICE_WINDOW_CSS_VARIABLES: Readonly<Record<string, string>> = Object.freeze({
  '--vg-sw-max-width': `${WINDOW_MAX_WIDTH_PX}px`,
  '--vg-sw-width-cap': `${WINDOW_WIDTH_CAP_PERCENT}%`,
  '--vg-sw-edge': `${EDGE_PADDING_PX}px`,
  '--vg-sw-bottom': `${BOTTOM_KEPT_FREE_PX}px`,
  '--vg-sw-vertical-reserve': `${VERTICAL_RESERVE_PX}px`,
  '--vg-sw-dim': `${BACKDROP_DIM_ALPHA}`,
  '--vg-sw-blur': `${BACKDROP_BLUR_PX}px`,
  '--vg-sw-entrance-ms': `${ENTRANCE_MS}ms`,
  '--vg-sw-entrance-scale': `${ENTRANCE_SCALE}`,
  '--vg-sw-entrance-lift': `${ENTRANCE_LIFT_PX}px`,
  '--vg-sw-entrance-curve': ENTRANCE_CURVE,
  '--vg-sw-reduced-motion-ms': `${REDUCED_MOTION_MS}ms`,
  '--vg-sw-card-transition-ms': `${CARD_TRANSITION_MS}ms`,
});

/** The window's own words, which the title and subline also label it by. */
export const WINDOW_TITLE = 'Choose a service';
export const WINDOW_SUBLINE =
  'Agents step out of the gate to offer it. Your agent checks them before you pay.';
export const CLOSE_BUTTON_LABEL = 'Close without choosing';
export const COMING_SOON_PILL = 'Coming soon';

/**
 * The texts the caption bar and the activity log will show.
 *
 * Decision 10: until those exist the page only logs them. They live here rather
 * than at the call site so the change that builds the caption bar inherits the
 * wording instead of inventing it a second time.
 */
export const MESSAGES = Object.freeze({
  opened: 'You opened the gate. Choose a service.',
  closedWithoutChoosing: 'Closed without choosing a service.',
  chose: (name: string): string => `You asked for: ${name}. Looking for agents…`,
  notAvailable: (name: string): string => `${name}: Not available yet.`,
});

/** The fewest decimal places a price is ever shown with. */
export const PRICE_MINIMUM_DECIMALS = 2;

/**
 * An atomic amount as the player reads it.
 *
 * Trailing zeros are trimmed, but never past two decimal places: `250000` at 6
 * decimals is `0.25`, and `1000000` is `1.00` rather than `1`. That last part is
 * where this deliberately differs from the agent's own `wholeTokens`
 * (`agent/src/report.ts:102-108`), which trims every trailing zero — the brief
 * asks for a price that still looks like a price. Both render the real figure,
 * `250000`, as `0.25`.
 *
 * No thousands separators: the one real price is well under a whole token, and a
 * separator the brief never shows would be a visual nobody decided.
 *
 * Throws on anything that is not a run of digits. A price is the one figure on
 * this card that a player might act on, and a silent `NaN` in its place would be
 * worse than a blank window.
 */
export function formatAtomicAmount(atomic: string, decimals: number): string {
  if (!/^\d+$/.test(atomic)) {
    throw new Error(
      `[voxel-guard/web] an atomic amount must be digits only, not ${JSON.stringify(atomic)}`,
    );
  }

  if (!Number.isInteger(decimals) || decimals < 0) {
    throw new Error(`[voxel-guard/web] an amount cannot have ${String(decimals)} decimal places`);
  }

  const padded = atomic.padStart(decimals + 1, '0');
  const whole = padded.slice(0, padded.length - decimals);
  const rawFraction = decimals === 0 ? '' : padded.slice(padded.length - decimals);
  const trimmed = rawFraction.replace(/0+$/, '');
  const fraction = trimmed.padEnd(Math.min(PRICE_MINIMUM_DECIMALS, rawFraction.length), '0');

  return fraction === '' ? whole : `${whole}.${fraction}`;
}

/** `from 0.25 EUDemo` — the facts row's leading item on an available card. */
export function formatPriceLabel(atomic: string, decimals: number, asset: string): string {
  return `from ${formatAtomicAmount(atomic, decimals)} ${asset}`;
}

/** `3 agents available`, and `1 agent available` when there is only the one. */
export function formatAgentCount(count: number): string {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`[voxel-guard/web] ${String(count)} is not a number of agents`);
  }

  return count === 1 ? '1 agent available' : `${String(count)} agents available`;
}

/**
 * The same count, split where the brief changes typeface.
 *
 * The facts row sets the figure in mono and the words in sans, so the two need
 * separate elements. Joining these with a space gives {@link formatAgentCount}
 * back exactly, which is asserted rather than assumed — one string in two
 * places is how a plural quietly stops agreeing.
 */
export function agentCountParts(count: number): { figure: string; label: string } {
  const whole = formatAgentCount(count);
  const split = whole.indexOf(' ');

  return { figure: whole.slice(0, split), label: whole.slice(split + 1) };
}

/** `from` in sans and `0.25 EUDemo` in mono, for the same reason. */
export function priceParts(
  atomic: string,
  decimals: number,
  asset: string,
): { lead: string; figure: string } {
  return { lead: 'from', figure: `${formatAtomicAmount(atomic, decimals)} ${asset}` };
}

/**
 * What a card looks like to this module.
 *
 * Deliberately structural rather than an import of `GameService`: a catalogue
 * entry satisfies it, and the numbers module stays something a test can call
 * with three fields and no layer behind it.
 */
export interface ServiceCardText {
  readonly name: string;
  readonly description: string;
  readonly delivery: string;
  readonly available: boolean;
  readonly price?: { readonly amount: string; readonly asset: string };
  readonly agentCount?: number;
}

/**
 * What a screen reader is given for a card, as one sentence run.
 *
 * The icon is hidden from it, and the facts row reads as a list of fragments
 * out of context, so the name repeats the whole thing in prose instead.
 */
export function serviceAccessibleName(service: ServiceCardText, decimals: number): string {
  const opening = `${service.name}. ${service.description}`;

  if (!service.available) {
    return `${opening} ${COMING_SOON_PILL}.`;
  }

  if (service.price === undefined || service.agentCount === undefined) {
    throw new Error(
      `[voxel-guard/web] ${service.name} is available but states no price or no agent count`,
    );
  }

  const figure = formatAtomicAmount(service.price.amount, decimals);

  return (
    `${opening} From ${figure} ${service.price.asset},` +
    ` ${service.delivery}, ${formatAgentCount(service.agentCount)}.`
  );
}
