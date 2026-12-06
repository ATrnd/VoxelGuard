/**
 * The window's numbers and sentences, against the brief that states them.
 *
 * Every figure here is read from `docs/visual-spec/03b-service-window.md`. This
 * file is one half of decision 13; `service-window.source.test.ts` is the other,
 * and checks that the stylesheet takes these from the module rather than typing
 * them again.
 */

import { describe, expect, it } from 'vitest';

import {
  BACKDROP_BLUR_PX,
  BACKDROP_DIM_ALPHA,
  BOTTOM_KEPT_FREE_PX,
  CARD_TRANSITION_MS,
  CLOSE_BUTTON_LABEL,
  COMING_SOON_PILL,
  EDGE_PADDING_PX,
  ENTRANCE_CURVE,
  ENTRANCE_LIFT_PX,
  ENTRANCE_MS,
  ENTRANCE_SCALE,
  MESSAGES,
  ONE_COLUMN_BREAKPOINT_PX,
  PRICE_MINIMUM_DECIMALS,
  REDUCED_MOTION_MS,
  SERVICE_WINDOW_CSS_VARIABLES,
  VERTICAL_RESERVE_PX,
  WINDOW_MAX_WIDTH_PX,
  WINDOW_SUBLINE,
  WINDOW_TITLE,
  WINDOW_WIDTH_CAP_PERCENT,
  formatAgentCount,
  formatAtomicAmount,
  formatPriceLabel,
} from './service-window-maths';

describe("the window's measurements", () => {
  it('are the figures the brief states', () => {
    expect(WINDOW_MAX_WIDTH_PX).toBe(860);
    expect(WINDOW_WIDTH_CAP_PERCENT).toBe(92);
    expect(EDGE_PADDING_PX).toBe(16);
    expect(BOTTOM_KEPT_FREE_PX).toBe(140);
    expect(BACKDROP_DIM_ALPHA).toBe(0.6);
    expect(BACKDROP_BLUR_PX).toBe(2);
    expect(ENTRANCE_MS).toBe(220);
    expect(ENTRANCE_SCALE).toBe(0.96);
    expect(ENTRANCE_LIFT_PX).toBe(8);
    expect(ENTRANCE_CURVE).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)');
    expect(REDUCED_MOTION_MS).toBe(1);
    expect(CARD_TRANSITION_MS).toBe(140);
    expect(ONE_COLUMN_BREAKPOINT_PX).toBe(760);
  });

  it("reserves the brief's 156 px by adding the two edges, not by repeating it", () => {
    expect(VERTICAL_RESERVE_PX).toBe(156);
    expect(VERTICAL_RESERVE_PX).toBe(EDGE_PADDING_PX + BOTTOM_KEPT_FREE_PX);
  });

  it('leaves a window of 860 px at 1440 wide and shrinks it at 900', () => {
    // The brief's own two observations: `min(860px, 92%)` of the padded area.
    const padded = (viewport: number): number => viewport - EDGE_PADDING_PX * 2;
    const width = (viewport: number): number =>
      Math.min(WINDOW_MAX_WIDTH_PX, (padded(viewport) * WINDOW_WIDTH_CAP_PERCENT) / 100);

    expect(width(1440)).toBe(860);
    expect(Math.round(width(900))).toBe(799);
  });
});

describe('the CSS custom properties', () => {
  it('carry every measurement the stylesheet needs, with its unit', () => {
    expect(SERVICE_WINDOW_CSS_VARIABLES).toStrictEqual({
      '--vg-sw-max-width': '860px',
      '--vg-sw-width-cap': '92%',
      '--vg-sw-edge': '16px',
      '--vg-sw-bottom': '140px',
      '--vg-sw-vertical-reserve': '156px',
      '--vg-sw-dim': '0.6',
      '--vg-sw-blur': '2px',
      '--vg-sw-entrance-ms': '220ms',
      '--vg-sw-entrance-scale': '0.96',
      '--vg-sw-entrance-lift': '8px',
      '--vg-sw-entrance-curve': 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      '--vg-sw-reduced-motion-ms': '1ms',
      '--vg-sw-card-transition-ms': '140ms',
    });
  });

  it('names each one once, under the window’s own prefix', () => {
    const names = Object.keys(SERVICE_WINDOW_CSS_VARIABLES);

    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name.startsWith('--vg-sw-')).toBe(true);
    }
  });

  it('does not carry the breakpoint, which a media query cannot read', () => {
    // Decision 3 of `design.md`: `@media (max-width: var(--x))` is not a thing,
    // so 760 stays a module constant and the source test pins the literal.
    const values = Object.values(SERVICE_WINDOW_CSS_VARIABLES);

    expect(values.some((value) => value.includes('760'))).toBe(false);
  });

  it('is frozen, so nothing can rewrite a number the tests just checked', () => {
    expect(Object.isFrozen(SERVICE_WINDOW_CSS_VARIABLES)).toBe(true);
  });
});

describe('a price', () => {
  it('reads 0.25 EUDemo for the real figure of 250000 at 6 decimals', () => {
    expect(formatAtomicAmount('250000', 6)).toBe('0.25');
    expect(formatPriceLabel('250000', 6, 'EUDemo')).toBe('from 0.25 EUDemo');
  });

  it('keeps two decimal places rather than none', () => {
    // Where this parts company with the agent's `wholeTokens`, which gives '1'.
    expect(formatAtomicAmount('1000000', 6)).toBe('1.00');
    expect(formatAtomicAmount('0', 6)).toBe('0.00');
    expect(formatAtomicAmount('2500000', 6)).toBe('2.50');
    expect(PRICE_MINIMUM_DECIMALS).toBe(2);
  });

  it('keeps every significant decimal beyond the second', () => {
    expect(formatAtomicAmount('1234567', 6)).toBe('1.234567');
    expect(formatAtomicAmount('100', 6)).toBe('0.0001');
    expect(formatAtomicAmount('1', 6)).toBe('0.000001');
  });

  it('adds no thousands separator', () => {
    expect(formatAtomicAmount('1234567890000', 6)).toBe('1234567.89');
  });

  it('refuses anything that is not digits', () => {
    // The failing direction: a price is the figure a player might act on, so a
    // silent NaN in its place is worse than nothing at all.
    expect(() => formatAtomicAmount('0.25', 6)).toThrow(/digits only/);
    expect(() => formatAtomicAmount('', 6)).toThrow(/digits only/);
    expect(() => formatAtomicAmount('-250000', 6)).toThrow(/digits only/);
    expect(() => formatAtomicAmount('250000n', 6)).toThrow(/digits only/);
    expect(() => formatAtomicAmount('250000', -1)).toThrow(/decimal places/);
    expect(() => formatAtomicAmount('250000', 1.5)).toThrow(/decimal places/);
  });
});

describe('an agent count', () => {
  it('agrees in number with itself', () => {
    expect(formatAgentCount(1)).toBe('1 agent available');
    expect(formatAgentCount(3)).toBe('3 agents available');
    expect(formatAgentCount(0)).toBe('0 agents available');
  });

  it('is the figure the catalogue holds, not one of the window’s own', () => {
    expect(formatAgentCount(2)).toBe('2 agents available');
    expect(formatAgentCount(12)).toBe('12 agents available');
  });

  it('refuses a count that is not a whole number of agents', () => {
    expect(() => formatAgentCount(-1)).toThrow(/number of agents/);
    expect(() => formatAgentCount(1.5)).toThrow(/number of agents/);
    expect(() => formatAgentCount(Number.NaN)).toThrow(/number of agents/);
  });
});

describe("the window's words", () => {
  it('are the brief’s, to the letter', () => {
    expect(WINDOW_TITLE).toBe('Choose a service');
    expect(WINDOW_SUBLINE).toBe(
      'Agents step out of the gate to offer it. Your agent checks them before you pay.',
    );
    expect(CLOSE_BUTTON_LABEL).toBe('Close without choosing');
    expect(COMING_SOON_PILL).toBe('Coming soon');
  });

  it('carry the four messages the caption bar will show', () => {
    expect(MESSAGES.opened).toBe('You opened the gate. Choose a service.');
    expect(MESSAGES.closedWithoutChoosing).toBe('Closed without choosing a service.');
    expect(MESSAGES.chose('Market data report')).toBe(
      'You asked for: Market data report. Looking for agents…',
    );
    expect(MESSAGES.notAvailable('Product order')).toBe('Product order: Not available yet.');
  });

  it('ends the chosen message with a real ellipsis, not three dots', () => {
    // The brief writes "Looking for agents…". Three dots would be a different
    // string, and the caption bar change would inherit the wrong one.
    expect(MESSAGES.chose('x')).toContain('…');
    expect(MESSAGES.chose('x')).not.toContain('...');
  });
});
