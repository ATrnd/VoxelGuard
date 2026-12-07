/**
 * Every figure the delivery panel is built from, with no DOM in sight.
 *
 * The same arrangement the agent card and the service window already use: the
 * numbers live here, reach the stylesheet as custom properties written when the
 * panel opens, and the stylesheet declares none of them itself. A source test
 * holds both halves of that.
 *
 * Each value is `docs/visual-spec/10-delivery-panel.md`'s Values table. None of
 * them is a choice made here.
 */

import { REDUCED_MOTION_MS } from './agent-card-maths';

/** Fixed width, until the viewport is too narrow for it. */
export const PANEL_WIDTH_PX = 440;

/** From the top and from the right. */
export const EDGE_PX = 24;

/** Kept clear at the bottom for the roadmap and caption bars. */
export const BOTTOM_RESERVE_PX = 140;

/** On a narrow viewport: full width minus this much each side. */
export const NARROW_SIDE_GAP_PX = 16;

/**
 * Below this width the panel stops being a fixed 440 px.
 *
 * **This one cannot be a custom property**, because a `@media` query cannot
 * read `var()` — the same hole the service window found at its own 760 px
 * breakpoint. So the literal is in the stylesheet and pinned to this constant
 * by a test, which is the only arrangement that keeps the two in step.
 */
export const NARROW_BREAKPOINT_PX = 900;

export const PADDING_PX = 20;

/** Slide in from the right by this much, fading, over {@link ENTRANCE_MS}. */
export const ENTRANCE_SLIDE_PX = 24;
export const ENTRANCE_MS = 220;
export const ENTRANCE_CURVE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/** Closing is a fade and nothing else. */
export const EXIT_MS = 150;

/** How long "Downloaded ✓" stays on the button. */
export const DOWNLOADED_MS = 1500;

/**
 * The transaction, shortened: the first six characters and the last four.
 *
 * The brief's figures. Worth stating that this is a *display* rule only — the
 * explorer link is always built from the whole hash, so a player who follows it
 * reaches the real transaction and not a truncation of one.
 */
export const TRANSACTION_HEAD = 6;
export const TRANSACTION_TAIL = 4;

/** The ellipsis between the two halves. One character, not three dots. */
export const TRANSACTION_GAP = '…';

/**
 * `236f50…01ce`, or `null` when there is nothing to shorten.
 *
 * A hash shorter than the two halves it would be cut into is returned whole
 * rather than padded or re-cut, because a "shortened" string longer than the
 * original would be a stranger thing to show than the original.
 */
export function shortenTransaction(transaction: string | null | undefined): string | null {
  if (typeof transaction !== 'string' || transaction === '') {
    return null;
  }

  if (transaction.length <= TRANSACTION_HEAD + TRANSACTION_TAIL) {
    return transaction;
  }

  return `${transaction.slice(0, TRANSACTION_HEAD)}${TRANSACTION_GAP}${transaction.slice(-TRANSACTION_TAIL)}`;
}

/**
 * The figures the stylesheet reads, so it can hold none of them itself.
 *
 * `--vg-dp-reduced-motion-ms` is the **card's** figure, imported rather than
 * restated: the brief's decision 9 says to reuse what exists, and two modules
 * each deciding what "reduced motion" lasts is how they come to disagree.
 */
export const DELIVERY_PANEL_CSS_VARIABLES: Readonly<Record<string, string>> = Object.freeze({
  '--vg-dp-width': `${PANEL_WIDTH_PX}px`,
  '--vg-dp-edge': `${EDGE_PX}px`,
  '--vg-dp-bottom': `${BOTTOM_RESERVE_PX}px`,
  '--vg-dp-side-gap': `${NARROW_SIDE_GAP_PX}px`,
  '--vg-dp-padding': `${PADDING_PX}px`,
  '--vg-dp-entrance-slide': `${ENTRANCE_SLIDE_PX}px`,
  '--vg-dp-entrance-ms': `${ENTRANCE_MS}ms`,
  '--vg-dp-entrance-curve': ENTRANCE_CURVE,
  '--vg-dp-exit-ms': `${EXIT_MS}ms`,
  '--vg-dp-reduced-motion-ms': `${REDUCED_MOTION_MS}ms`,
});
