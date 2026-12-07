/**
 * The age lock inside the service window.
 *
 * @vitest-environment happy-dom
 *
 * The lock's own states are tested in `age-lock.test.ts` and its decisions in
 * `age-lock-view.test.ts`. These are about the three things that are only true
 * once the two are put together: that the shop card stops being a coming-soon
 * tile without the other two stopping being ones, that the Market data report
 * is still choosable in every state of a check, and that the area's controls
 * join the window's tab ring in the right place.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TEXTS } from './age-lock-maths';
import type { AgeLockSnapshot } from './age-lock-view';
import { COMING_SOON_PILL } from './service-window-maths';
import { createServiceWindow, type ServiceWindow } from './service-window';
import { GAME_SERVICES } from '../game/services';
import { toServiceId } from '../game/ids';

const SHOP = toServiceId('age-restricted-shop');
const ACCOUNT = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';

function snapshot(over: Partial<AgeLockSnapshot> = {}): AgeLockSnapshot {
  return {
    expanded: false,
    connected: false,
    gateUnlocked: null,
    answer: { answer: 'idle', libraryReady: true },
    ...over,
  };
}

let window_: ServiceWindow | null = null;
let asked: string[] = [];
let chosen: string[] = [];
let notAvailable: string[] = [];

function build(): ServiceWindow {
  asked = [];
  chosen = [];
  notAvailable = [];
  const built = createServiceWindow({
    services: GAME_SERVICES,
    onServiceChosen: (id) => chosen.push(id),
    onNotAvailable: (name) => notAvailable.push(name),
    ageLock: {
      serviceId: SHOP,
      ports: {
        prove: () => asked.push('prove'),
        connect: () => asked.push('connect'),
        tryAgain: () => asked.push('try-again'),
        notNow: () => asked.push('not-now'),
      },
    },
  });
  window_ = built;
  built.open();
  return built;
}

function shopCard(): HTMLElement {
  const node = document.querySelector(`.vg-al .vg-sw-card[data-service-id="${SHOP}"]`);
  if (node === null) {
    throw new Error('the shop card is not in the window');
  }
  return node as HTMLElement;
}

function marketCard(): HTMLElement {
  return document.querySelector('[data-service-id="market-data"]') as HTMLElement;
}

function controls(): string[] {
  return [...document.querySelectorAll('.vg-al__button')].map(
    (one) => (one as HTMLElement).dataset.ageLock ?? '',
  );
}

beforeEach(() => {
  document.body.replaceChildren();
});

afterEach(() => {
  window_?.dispose();
  window_ = null;
});

describe('the shop card is locked, not coming soon', () => {
  it('carries the 18+ pill and Prove, and no coming-soon pill', () => {
    build();
    const card = shopCard();
    expect(card.textContent).toContain('18+');
    expect(card.textContent).toContain(TEXTS.proveLabel);
    expect(card.textContent).not.toContain(COMING_SOON_PILL);
    expect(card.classList.contains('vg-sw-card--coming-soon')).toBe(false);
  });

  it('opens the age check rather than reporting the service unavailable', () => {
    build();
    shopCard().click();
    expect(asked).toEqual(['prove']);
    expect(notAvailable).toEqual([]);
    expect(window_?.isOpen()).toBe(true);
  });

  it('leaves the other two coming-soon cards exactly as they were', () => {
    build();
    const muted = [...document.querySelectorAll('.vg-sw-card--coming-soon')];
    expect(muted).toHaveLength(2);
    for (const card of muted) {
      expect(card.textContent).toContain(COMING_SOON_PILL);
      expect(card.getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('still reports those two as not available when pressed', () => {
    build();
    (document.querySelector('[data-service-id="product-order"]') as HTMLElement).click();
    expect(notAvailable).toEqual(['Product order']);
    expect(window_?.isOpen()).toBe(true);
  });
});

describe('the Market data report stays choosable', () => {
  const states: ReadonlyArray<{ readonly name: string; readonly over: Partial<AgeLockSnapshot> }> =
    [
      { name: 'locked', over: {} },
      { name: 'explaining', over: { expanded: true } },
      {
        name: 'connecting',
        over: { expanded: true, answer: { answer: 'waiting', wait: 'connecting' } },
      },
      {
        name: 'recording on chain',
        over: { expanded: true, answer: { answer: 'waiting', wait: 'recording' } },
      },
      {
        name: 'waiting for the wallet',
        over: { expanded: true, answer: { answer: 'waiting', wait: 'wallet' } },
      },
      {
        name: 'unlocked',
        over: { expanded: true, answer: { answer: 'passed', transaction: 'a'.repeat(64) } },
      },
      { name: 'a message', over: { expanded: true, answer: { answer: 'unavailable' } } },
    ];

  it.each(states)('is chosen once and closes the window while $name', ({ over }) => {
    const built = build();
    built.showAgeLock(snapshot(over), null);

    marketCard().click();

    expect(chosen).toEqual(['market-data']);
    expect(built.isOpen()).toBe(false);
  });
});

describe('the connected badge', () => {
  it('is absent until the wallet connects', () => {
    build();
    expect((document.querySelector('.vg-sw-badge') as HTMLElement).hidden).toBe(true);
  });

  it('shows the account shortened, and never the whole of it', () => {
    const built = build();
    built.showAgeLock(snapshot({ connected: true }), ACCOUNT);
    const shown = document.querySelector('.vg-sw-badge') as HTMLElement;
    expect(shown.hidden).toBe(false);
    expect(shown.textContent).toBe('4JPY…rCsG');
    expect(document.body.innerHTML).not.toContain(ACCOUNT);
  });

  it('is still there when the window is closed and reopened', () => {
    const built = build();
    built.showAgeLock(snapshot({ connected: true }), ACCOUNT);
    built.close();
    built.open();
    expect((document.querySelector('.vg-sw-badge') as HTMLElement).textContent).toBe('4JPY…rCsG');
  });
});

describe('a check that runs behind a closed window', () => {
  it('is still where it got to when the window opens again', () => {
    const built = build();
    built.showAgeLock(
      snapshot({ expanded: true, answer: { answer: 'waiting', wait: 'wallet' } }),
      ACCOUNT,
    );
    built.close();

    // The wallet answered and the server passed it while the window was shut.
    built.showAgeLock(
      snapshot({ expanded: true, answer: { answer: 'passed', transaction: 'a'.repeat(64) } }),
      ACCOUNT,
    );
    built.open();

    expect(document.querySelector('.vg-al')?.getAttribute('data-state')).toBe('unlocked');
    expect(document.querySelector('.vg-al__body')?.textContent).toBe(TEXTS.unlockedBody);
  });

  it('loses no pass to a close, which is the one thing it must not do', () => {
    const built = build();
    built.showAgeLock(
      snapshot({ expanded: true, answer: { answer: 'passed', transaction: 'a'.repeat(64) } }),
      ACCOUNT,
    );
    built.close();
    built.open();
    expect(document.querySelector('.vg-al')?.getAttribute('data-state')).toBe('unlocked');
  });
});

describe('the tab ring', () => {
  function tab(shift = false): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift }));
  }

  it('walks the four cards and the close button when the area is shut', () => {
    build();
    const seen: string[] = [];
    for (let at = 0; at < 5; at += 1) {
      tab();
      const active = document.activeElement as HTMLElement;
      seen.push(active.dataset.serviceId ?? active.className);
    }
    expect(seen).toEqual([
      'market-data',
      'product-order',
      'age-restricted-shop',
      'travel-booking',
      'vg-sw-close',
    ]);
  });

  it("puts the area's controls straight after the card they belong to", () => {
    const built = build();
    built.showAgeLock(snapshot({ expanded: true }), null);
    expect(controls()).toEqual(['connect', 'not-now']);

    const seen: string[] = [];
    for (let at = 0; at < 7; at += 1) {
      tab();
      const active = document.activeElement as HTMLElement;
      seen.push(active.dataset.serviceId ?? active.dataset.ageLock ?? active.className);
    }
    expect(seen).toEqual([
      'market-data',
      'product-order',
      'age-restricted-shop',
      'connect',
      'not-now',
      'travel-booking',
      'vg-sw-close',
    ]);
  });

  it('adds nothing to the ring in a state with no controls', () => {
    const built = build();
    built.showAgeLock(
      snapshot({ expanded: true, answer: { answer: 'waiting', wait: 'wallet' } }),
      null,
    );
    expect(controls()).toEqual([]);

    const seen: string[] = [];
    for (let at = 0; at < 5; at += 1) {
      tab();
      const active = document.activeElement as HTMLElement;
      seen.push(active.dataset.serviceId ?? active.className);
    }
    expect(seen).toEqual([
      'market-data',
      'product-order',
      'age-restricted-shop',
      'travel-booking',
      'vg-sw-close',
    ]);
  });

  it('walks backwards through the same ring', () => {
    const built = build();
    built.showAgeLock(snapshot({ expanded: true }), null);

    tab(true);
    expect((document.activeElement as HTMLElement).className).toContain('vg-sw-close');
    tab(true);
    expect((document.activeElement as HTMLElement).dataset.serviceId).toBe('travel-booking');
    tab(true);
    expect((document.activeElement as HTMLElement).dataset.ageLock).toBe('not-now');
  });

  it('still closes on Escape with the area open', () => {
    const built = build();
    built.showAgeLock(snapshot({ expanded: true }), null);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(built.isOpen()).toBe(false);
  });
});

describe('a window with no lock configured', () => {
  it('draws the shop card exactly as it did before this change', () => {
    const built = createServiceWindow({ services: GAME_SERVICES });
    window_ = built;
    built.open();

    const card = document.querySelector(`[data-service-id="${SHOP}"]`) as HTMLElement;
    expect(card.classList.contains('vg-sw-card--coming-soon')).toBe(true);
    expect(card.textContent).toContain(COMING_SOON_PILL);
    expect(document.querySelector('.vg-al')).toBeNull();
  });
});
