/**
 * The service window, in a DOM, against `docs/visual-spec/03b-service-window.md`.
 *
 * @vitest-environment happy-dom
 *
 * A stand-in and the real thing can disagree about what decides an answer, so
 * none of this replaces the by-hand round — what a browser alone can settle is
 * the look. What it can settle here is the structure, the words, the events and
 * the focus ring, and those are the parts a screenshot cannot judge at all.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { GAME_SERVICES } from '../game/services';
import { createServiceWindow, type ServiceWindowCloseReason } from './service-window';
import { CLOSE_BUTTON_LABEL, WINDOW_SUBLINE, WINDOW_TITLE } from './service-window-maths';

function openWindow(options: Parameters<typeof createServiceWindow>[0] = {}) {
  const window_ = createServiceWindow(options);

  window_.open();

  const backdrop = document.querySelector<HTMLElement>('.vg-sw-backdrop');
  const dialog = document.querySelector<HTMLElement>('.vg-sw-window');
  const cards = [...document.querySelectorAll<HTMLButtonElement>('.vg-sw-card')];
  const closeButton = document.querySelector<HTMLButtonElement>('.vg-sw-close');

  if (backdrop === null || dialog === null || closeButton === null) {
    throw new Error('the window did not mount');
  }

  return { window_, backdrop, dialog, cards, closeButton };
}

function press(target: EventTarget, type: 'pointerdown' | 'pointerup'): void {
  target.dispatchEvent(new Event(type, { bubbles: true }));
}

function key(name: string, shiftKey = false): void {
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true }),
  );
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('opening', () => {
  it('mounts a labelled modal dialog', () => {
    const { dialog } = openWindow();

    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.tabIndex).toBe(-1);

    const title = document.getElementById(dialog.getAttribute('aria-labelledby') ?? '');
    const subline = document.getElementById(dialog.getAttribute('aria-describedby') ?? '');

    expect(title?.textContent).toBe(WINDOW_TITLE);
    expect(subline?.textContent).toBe(WINDOW_SUBLINE);
  });

  it('puts focus on the window itself and on no card', () => {
    // Decision 6: opened with the mouse, because the gate is in the canvas. A
    // ring on a card would read as a selection.
    const { dialog, cards } = openWindow();

    expect(document.activeElement).toBe(dialog);
    for (const card of cards) {
      expect(document.activeElement).not.toBe(card);
    }
  });

  it('writes the module’s measurements onto the backdrop', () => {
    const { backdrop } = openWindow();

    expect(backdrop.style.getPropertyValue('--vg-sw-max-width')).toBe('860px');
    expect(backdrop.style.getPropertyValue('--vg-sw-bottom')).toBe('140px');
    expect(backdrop.style.getPropertyValue('--vg-sw-entrance-ms')).toBe('220ms');
  });

  it('opens once, not twice', () => {
    const { window_ } = openWindow();

    expect(window_.open()).toBe(false);
    expect(document.querySelectorAll('.vg-sw-backdrop')).toHaveLength(1);
  });

  it('tells the page it opened', () => {
    const onOpened = vi.fn();

    openWindow({ onOpened });

    expect(onOpened).toHaveBeenCalledTimes(1);
  });
});

describe('the cards', () => {
  it('are the catalogue’s four, in its order', () => {
    const { cards } = openWindow();

    expect(cards).toHaveLength(4);
    expect(cards.map((card) => card.querySelector('.vg-sw-card__name')?.textContent)).toStrictEqual(
      ['Market data report', 'Product order', 'Age-restricted shop', 'Travel booking'],
    );
  });

  it('mark exactly the three coming-soon ones as disabled, without disabling them', () => {
    const { cards } = openWindow();
    const marked = cards.filter((card) => card.getAttribute('aria-disabled') === 'true');

    expect(marked).toHaveLength(3);
    expect(cards[0]?.getAttribute('aria-disabled')).toBeNull();
    // Decision 8: still clickable, so they can say "Not available yet."
    for (const card of marked) {
      expect(card.disabled).toBe(false);
    }
  });

  it('show the price and the count the catalogue holds, formatted', () => {
    const { cards } = openWindow();
    const facts = cards[0]?.querySelector('.vg-sw-card__facts');

    expect(facts?.textContent).toContain('from 0.25 EUDemo');
    expect(facts?.textContent).toContain('Instant');
    expect(facts?.textContent).toContain('3 agents available');
  });

  it('sets the figure and its words in separate elements, as the brief types them', () => {
    const { cards } = openWindow();

    expect(cards[0]?.querySelector('.vg-sw-card__fact-figure')?.textContent).toBe('0.25 EUDemo');
    expect(cards[0]?.querySelector('.vg-sw-card__fact-count')?.textContent).toBe('3');
    expect(cards[0]?.querySelector('.vg-sw-card__fact-label')?.textContent).toBe(
      'agents available',
    );
  });

  it('puts an amber pill first on each coming-soon card, with its note after', () => {
    const { cards } = openWindow();

    for (const card of cards.slice(1)) {
      const facts = card.querySelector('.vg-sw-card__facts');

      expect(facts?.firstElementChild?.className).toBe('vg-sw-pill');
      expect(facts?.firstElementChild?.textContent).toBe('Coming soon');
      expect(facts?.children).toHaveLength(2);
    }

    expect(cards[2]?.querySelector('.vg-sw-card__facts')?.textContent).toContain(
      'Unlocks with the gatekeeper',
    );
  });

  it('reads as one sentence run to a screen reader', () => {
    const { cards } = openWindow();

    expect(cards[0]?.getAttribute('aria-label')).toBe(
      "Market data report. A JSON report of today's prices, delivered instantly." +
        ' From 0.25 EUDemo, Instant, 3 agents available.',
    );
    expect(cards[1]?.getAttribute('aria-label')).toBe(
      'Product order. A physical item, shipped to you. Coming soon.',
    );
  });

  it('hides each icon from assistive technology, because the name already says it', () => {
    const { cards } = openWindow();

    for (const card of cards) {
      const icon = card.querySelector('.vg-sw-card__tile > *');

      expect(icon?.getAttribute('aria-hidden')).toBe('true');
      expect(icon?.getAttribute('focusable')).toBe('false');
      expect(icon?.getAttribute('viewBox')).toBe('0 0 24 24');
    }
  });

  it('draws the padlocked ID card on the age-restricted shop', () => {
    const { cards } = openWindow();

    expect(cards[2]?.querySelector('.vg-sw-card__tile')?.innerHTML).toContain(
      'M15.8 13v-1.2a1.2 1.2 0 0 1 2.4 0V13',
    );
  });
});

describe('the close button', () => {
  it('is named for what it does', () => {
    const { closeButton } = openWindow();

    expect(closeButton.getAttribute('aria-label')).toBe(CLOSE_BUTTON_LABEL);
    expect(closeButton.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('takes the window and the dim away at once', () => {
    const onClosed = vi.fn<(reason: ServiceWindowCloseReason) => void>();
    const { closeButton, window_ } = openWindow({ onClosed });

    closeButton.click();

    // Decision 5: no exit animation, so there is nothing left behind to wait on.
    expect(document.querySelector('.vg-sw-backdrop')).toBeNull();
    expect(window_.isOpen()).toBe(false);
    expect(onClosed).toHaveBeenCalledWith('close-button');
  });
});

describe('closing without choosing', () => {
  it('closes on Esc, and swallows the key', () => {
    const onClosed = vi.fn<(reason: ServiceWindowCloseReason) => void>();

    openWindow({ onClosed });
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.querySelector('.vg-sw-backdrop')).toBeNull();
    expect(onClosed).toHaveBeenCalledWith('escape');
  });

  it('closes on a full click outside', () => {
    const onClosed = vi.fn<(reason: ServiceWindowCloseReason) => void>();
    const { backdrop } = openWindow({ onClosed });

    press(backdrop, 'pointerdown');
    press(backdrop, 'pointerup');

    expect(document.querySelector('.vg-sw-backdrop')).toBeNull();
    expect(onClosed).toHaveBeenCalledWith('backdrop');
  });

  it('stays open for a drag that starts outside and ends inside', () => {
    // Decision 7. The same press-and-release reasoning the gate uses to tell a
    // click from an orbit.
    const { backdrop, dialog, window_ } = openWindow();

    press(backdrop, 'pointerdown');
    press(dialog, 'pointerup');

    expect(window_.isOpen()).toBe(true);
  });

  it('stays open for a drag that starts inside and ends outside', () => {
    const { backdrop, dialog, window_ } = openWindow();

    press(dialog, 'pointerdown');
    press(backdrop, 'pointerup');

    expect(window_.isOpen()).toBe(true);
  });

  it('stays open for a press and release on the window itself', () => {
    const { dialog, window_ } = openWindow();

    press(dialog, 'pointerdown');
    press(dialog, 'pointerup');

    expect(window_.isOpen()).toBe(true);
  });

  it('gives focus back to whatever had it before', () => {
    const opener = document.createElement('button');
    opener.type = 'button';
    document.body.append(opener);
    opener.focus();

    expect(document.activeElement).toBe(opener);

    const { closeButton } = openWindow();
    closeButton.click();

    expect(document.activeElement).toBe(opener);
  });
});

describe('the focus ring', () => {
  it('sends the first Tab to the first card', () => {
    const { cards } = openWindow();

    key('Tab');

    expect(document.activeElement).toBe(cards[0]);
  });

  it('runs cards, then close, then back to the first card', () => {
    // The order the brief states, and the reason the trap has to be explicit:
    // the close button sits in the header, so it comes earlier in the document
    // than every card and the browser's own order would reach it first.
    const { cards, closeButton } = openWindow();
    const seen: Element[] = [];

    for (let index = 0; index < 6; index += 1) {
      key('Tab');
      seen.push(document.activeElement as Element);
    }

    expect(seen).toStrictEqual([cards[0], cards[1], cards[2], cards[3], closeButton, cards[0]]);
  });

  it('walks the same ring backwards with Shift+Tab', () => {
    const { cards, closeButton } = openWindow();

    key('Tab');
    expect(document.activeElement).toBe(cards[0]);

    const seen: Element[] = [];

    for (let index = 0; index < 5; index += 1) {
      key('Tab', true);
      seen.push(document.activeElement as Element);
    }

    expect(seen).toStrictEqual([closeButton, cards[3], cards[2], cards[1], cards[0]]);
  });

  it('never leaves the window, however long the player holds Tab', () => {
    const { cards, closeButton, dialog } = openWindow();
    const inside = new Set<Element>([...cards, closeButton]);

    for (let index = 0; index < 40; index += 1) {
      key('Tab');
      expect(inside.has(document.activeElement as Element)).toBe(true);
    }

    expect(document.activeElement).not.toBe(dialog);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('swallows the Tab so the browser cannot move focus as well', () => {
    openWindow();
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });
});

describe('choosing a service', () => {
  it('closes and reports the id once', () => {
    const onServiceChosen = vi.fn<(id: string, name: string) => void>();
    const { cards, window_ } = openWindow({ onServiceChosen });

    cards[0]?.click();

    expect(onServiceChosen).toHaveBeenCalledTimes(1);
    expect(onServiceChosen).toHaveBeenCalledWith(GAME_SERVICES[0]?.id, 'Market data report');
    expect(window_.isOpen()).toBe(false);
    expect(document.querySelector('.vg-sw-backdrop')).toBeNull();
  });

  it('reports a close as chosen, so the page can log the right sentence', () => {
    const onClosed = vi.fn<(reason: ServiceWindowCloseReason) => void>();
    const { cards } = openWindow({ onClosed });

    cards[0]?.click();

    expect(onClosed).toHaveBeenCalledWith('chosen');
  });

  it('reports nothing when a second click lands after it closed', () => {
    const onServiceChosen = vi.fn();
    const { cards } = openWindow({ onServiceChosen });

    cards[0]?.click();
    cards[0]?.click();

    // The node is detached by then, but a listener on a detached node still
    // runs — so this is the guard that a double press cannot order twice.
    expect(onServiceChosen).toHaveBeenCalledTimes(1);
  });
});

describe('a coming-soon card', () => {
  it('keeps the window open and says it is not available', () => {
    const onNotAvailable = vi.fn<(name: string) => void>();
    const onServiceChosen = vi.fn();
    const { cards, window_ } = openWindow({ onNotAvailable, onServiceChosen });

    cards[2]?.click();

    expect(onNotAvailable).toHaveBeenCalledTimes(1);
    expect(onNotAvailable).toHaveBeenCalledWith('Age-restricted shop');
    expect(onServiceChosen).not.toHaveBeenCalled();
    expect(window_.isOpen()).toBe(true);
  });

  it('can be pressed more than once, because nothing has happened', () => {
    const onNotAvailable = vi.fn<(name: string) => void>();
    const { cards, window_ } = openWindow({ onNotAvailable });

    cards[1]?.click();
    cards[3]?.click();
    cards[1]?.click();

    expect(onNotAvailable.mock.calls.map(([name]) => name)).toStrictEqual([
      'Product order',
      'Travel booking',
      'Product order',
    ]);
    expect(window_.isOpen()).toBe(true);
  });
});

describe('disposal', () => {
  it('takes the window away and refuses to open again', () => {
    const { window_ } = openWindow();

    window_.dispose();

    expect(document.querySelector('.vg-sw-backdrop')).toBeNull();
    expect(window_.open()).toBe(false);
  });

  it('stops answering the keyboard once closed', () => {
    const onClosed = vi.fn();
    const { closeButton } = openWindow({ onClosed });

    closeButton.click();
    expect(onClosed).toHaveBeenCalledTimes(1);

    // The document-level listener must be gone, or Esc would keep "closing" a
    // window that is not there and the page would log a close per key press.
    key('Escape');
    key('Tab');

    expect(onClosed).toHaveBeenCalledTimes(1);
  });
});
