/**
 * The panel's figures, against the brief.
 *
 * Every number here is `docs/visual-spec/10-delivery-panel.md`'s Values table,
 * so these assertions are a transcription check: if one of them fails, either
 * somebody changed a figure the brief fixes, or the brief moved and the code
 * did not. The stylesheet's half of this — that it declares none of these and
 * uses all of them — is in `delivery-panel.source.test.ts`, with the stylesheet.
 */

import { describe, expect, it } from 'vitest';

import { REDUCED_MOTION_MS } from './agent-card-maths';
import {
  BOTTOM_RESERVE_PX,
  DELIVERY_PANEL_CSS_VARIABLES,
  DOWNLOADED_MS,
  EDGE_PX,
  ENTRANCE_CURVE,
  ENTRANCE_MS,
  ENTRANCE_SLIDE_PX,
  EXIT_MS,
  NARROW_BREAKPOINT_PX,
  NARROW_SIDE_GAP_PX,
  PADDING_PX,
  PANEL_WIDTH_PX,
  shortenTransaction,
  TRANSACTION_HEAD,
  TRANSACTION_TAIL,
} from './delivery-panel-maths';

describe('the brief`s values', () => {
  it('are the figures the panel is built from', () => {
    expect(PANEL_WIDTH_PX).toBe(440);
    expect(EDGE_PX).toBe(24);
    expect(BOTTOM_RESERVE_PX).toBe(140);
    expect(NARROW_SIDE_GAP_PX).toBe(16);
    expect(NARROW_BREAKPOINT_PX).toBe(900);
    expect(PADDING_PX).toBe(20);
    expect(ENTRANCE_SLIDE_PX).toBe(24);
    expect(ENTRANCE_MS).toBe(220);
    expect(ENTRANCE_CURVE).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)');
    expect(EXIT_MS).toBe(150);
    expect(DOWNLOADED_MS).toBe(1500);
    expect(TRANSACTION_HEAD).toBe(6);
    expect(TRANSACTION_TAIL).toBe(4);
  });

  it('takes reduced motion from the card rather than deciding it again', () => {
    expect(DELIVERY_PANEL_CSS_VARIABLES['--vg-dp-reduced-motion-ms']).toBe(
      `${String(REDUCED_MOTION_MS)}ms`,
    );
  });
});

describe('the custom properties', () => {
  it('carry each figure with its unit', () => {
    expect(DELIVERY_PANEL_CSS_VARIABLES).toEqual({
      '--vg-dp-width': '440px',
      '--vg-dp-edge': '24px',
      '--vg-dp-bottom': '140px',
      '--vg-dp-side-gap': '16px',
      '--vg-dp-padding': '20px',
      '--vg-dp-entrance-slide': '24px',
      '--vg-dp-entrance-ms': '220ms',
      '--vg-dp-entrance-curve': 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      '--vg-dp-exit-ms': '150ms',
      '--vg-dp-reduced-motion-ms': '1ms',
    });
  });

  it('are all the panel`s own, so none can collide with the card`s or the window`s', () => {
    for (const name of Object.keys(DELIVERY_PANEL_CSS_VARIABLES)) {
      expect(name.startsWith('--vg-dp-')).toBe(true);
    }
  });

  it('does not carry the breakpoint, because a media query cannot read one', () => {
    expect(JSON.stringify(DELIVERY_PANEL_CSS_VARIABLES)).not.toContain('900');
  });
});

describe('shortening a transaction', () => {
  it('keeps the first six and the last four', () => {
    const hash = '236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce';

    expect(shortenTransaction(hash)).toBe('236f50…01ce');
  });

  it('is a display rule only, and never the thing a link is built from', () => {
    const hash = '236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce';
    const short = shortenTransaction(hash) ?? '';

    expect(hash).toContain(short.slice(0, 6));
    expect(short.length).toBeLessThan(hash.length);
  });

  it('has nothing to shorten for nothing, an empty value or an absent one', () => {
    expect(shortenTransaction(null)).toBeNull();
    expect(shortenTransaction(undefined)).toBeNull();
    expect(shortenTransaction('')).toBeNull();
  });

  it('returns a short reference whole rather than making it longer', () => {
    expect(shortenTransaction('abc')).toBe('abc');
    expect(shortenTransaction('0123456789')).toBe('0123456789');
  });

  it('shortens as soon as there is more than the two halves', () => {
    expect(shortenTransaction('0123456789a')).toBe('012345…789a');
  });
});
