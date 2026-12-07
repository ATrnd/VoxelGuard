/**
 * The service window: the modal the torii gate opens.
 *
 * Built from `docs/visual-spec/03b-service-window.md`. Plain TypeScript and
 * plain CSS, no framework and no three — `eslint.config.mjs:32` does not let the
 * `ui` layer see `scene` at all, so this module knows nothing about the gate it
 * was opened by. The page is where the two meet, and the page is what tells the
 * scene the gate has gone busy.
 *
 * Every number comes from `service-window-maths.ts` and reaches the stylesheet
 * as a custom property written here on open. Nothing in the CSS declares one.
 *
 * What leaves this module is two plain events — a service chosen, and a service
 * that is not available yet — because decision 10 says so: until the round flow
 * and the caption bar exist, the page only logs them.
 */

import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './service-window.css';

import { SERVICE_ICONS, type ServiceIconName } from '../assets/service-icons';
import { EUDEMO_DECIMALS, GAME_SERVICES, type GameService } from '../game/services';
import type { ServiceId } from '../game/ids';
import { TEXTS as AGE_LOCK_TEXTS, shortenAccount } from './age-lock-maths';
import type { AgeLockSnapshot } from './age-lock-view';
import { createAgeLock, type AgeLock, type AgeLockPorts } from './age-lock';
import {
  CLOSE_BUTTON_LABEL,
  COMING_SOON_PILL,
  SERVICE_WINDOW_CSS_VARIABLES,
  WINDOW_SUBLINE,
  WINDOW_TITLE,
  agentCountParts,
  priceParts,
  serviceAccessibleName,
} from './service-window-maths';
import { guardScrolling } from './scroll-guard';

/** Why a window closed. The page logs a different sentence for each. */
export type ServiceWindowCloseReason = 'close-button' | 'backdrop' | 'escape' | 'chosen';

export interface ServiceWindowOptions {
  /** Where the backdrop is mounted. `document.body` unless a test says otherwise. */
  readonly host?: HTMLElement;
  /** The catalogue to show. The game's own, unless a test substitutes one. */
  readonly services?: readonly GameService[];
  /** A service the player asked for. The window has already closed. */
  readonly onServiceChosen?: (id: ServiceId, name: string) => void;
  /** A coming-soon card was activated. The window is still open. */
  readonly onNotAvailable?: (name: string) => void;
  readonly onOpened?: () => void;
  readonly onClosed?: (reason: ServiceWindowCloseReason) => void;
  /**
   * The age lock, on one of the cards.
   *
   * Given by the page, because the lock's controls need a flow and
   * `eslint.config.mjs` does not let this layer reach one. Absent in the tests
   * that are about the window itself, which is why the lock is optional rather
   * than built here: a window with no lock is the window that existed before
   * `age-lock`, and every one of its own tests still describes it.
   */
  readonly ageLock?: {
    /** Which card carries the lock. */
    readonly serviceId: ServiceId;
    readonly ports: AgeLockPorts;
  };
}

export interface ServiceWindow {
  /** Open it, unless it is already open. Returns whether it opened. */
  open(): boolean;
  /** Close it without choosing. Returns whether it was open. */
  close(reason?: ServiceWindowCloseReason): boolean;
  isOpen(): boolean;
  /**
   * Redraw the age lock, and the header's connected badge with it.
   *
   * Called by the page whenever the flow reports anything. Remembered, so a
   * window closed and reopened mid-check comes back showing where the check got
   * to rather than back at the start — a check that passes while the window is
   * shut is still a pass when it opens again.
   */
  showAgeLock(snapshot: AgeLockSnapshot, account: string | null): void;
  /** Remove it and every listener it added. */
  dispose(): void;
}

const TITLE_ID = 'vg-sw-title';
const SUBLINE_ID = 'vg-sw-subline';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

/**
 * The drawing, parsed from the markup the brief delivered.
 *
 * The file's own root attributes carry the stroke, so the markup is used whole
 * rather than rebuilt. What is added here is about the page and not the drawing:
 * a card's name already says what it is, so the icon is hidden from assistive
 * technology, and `focusable` keeps older engines from putting it in the tab
 * ring.
 */
function iconElement(name: ServiceIconName): Element | null {
  const template = document.createElement('template');
  template.innerHTML = SERVICE_ICONS[name].trim();

  const svg = template.content.firstElementChild;

  if (svg === null) {
    return null;
  }

  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  return svg;
}

/** The × on the close button: 18 px at stroke 1.8, per the brief. */
function closeIcon(): Element {
  const template = document.createElement('template');
  template.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"' +
    ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' +
    ' focusable="false"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg>';

  return template.content.firstElementChild as Element;
}

function factsRow(service: GameService): HTMLElement {
  const facts = element('span', 'vg-sw-card__facts');

  if (service.available) {
    if (service.price === undefined || service.agentCount === undefined) {
      throw new Error(
        `[voxel-guard/web] ${service.name} is available but states no price or no agent count`,
      );
    }

    const price = priceParts(service.price.amount, EUDEMO_DECIMALS, service.price.asset);
    const priceFact = element('span', 'vg-sw-card__fact');
    priceFact.append(
      element('span', 'vg-sw-card__fact-lead', price.lead),
      document.createTextNode(' '),
      element('span', 'vg-sw-card__fact-figure', price.figure),
    );

    const count = agentCountParts(service.agentCount);
    const agentsFact = element('span', 'vg-sw-card__fact vg-sw-card__fact--agents');
    agentsFact.append(
      element('span', 'vg-sw-card__fact-count', count.figure),
      document.createTextNode(' '),
      element('span', 'vg-sw-card__fact-label', count.label),
    );

    facts.append(priceFact, element('span', 'vg-sw-card__fact', service.delivery), agentsFact);

    return facts;
  }

  // Decision 8 and the brief's coming-soon row: the amber pill first, its note
  // pushed to the right.
  facts.append(
    element('span', 'vg-sw-pill', COMING_SOON_PILL),
    element('span', 'vg-sw-card__fact vg-sw-card__fact--note', service.delivery),
  );

  return facts;
}

function cardElement(service: GameService): HTMLButtonElement {
  const card = element('button', 'vg-sw-card');
  card.type = 'button';
  card.dataset.serviceId = service.id;

  if (!service.available) {
    card.classList.add('vg-sw-card--coming-soon');
    // Not `disabled`: decision 8 keeps these focusable and clickable so they can
    // answer "Not available yet." A disabled button says nothing and cannot be
    // reached by the keyboard at all.
    card.setAttribute('aria-disabled', 'true');
  }

  card.setAttribute('aria-label', serviceAccessibleName(service, EUDEMO_DECIMALS));

  const tile = element('span', 'vg-sw-card__tile');
  const icon = iconElement(service.icon);

  if (icon !== null) {
    tile.append(icon);
  }

  card.append(
    tile,
    element('span', 'vg-sw-card__name', service.name),
    element('span', 'vg-sw-card__description', service.description),
    factsRow(service),
  );

  return card;
}

export function createServiceWindow(options: ServiceWindowOptions = {}): ServiceWindow {
  const host = options.host ?? document.body;
  const services = options.services ?? GAME_SERVICES;

  let backdrop: HTMLElement | null = null;
  let pressedOutside = false;
  let restoreFocusTo: Element | null = null;
  let disposed = false;

  /**
   * The tab ring, in the brief's order: the four cards, then the close button,
   * then round again.
   *
   * Held explicitly because the browser's own order is wrong here — the close
   * button sits in the header and so comes **earlier** in the document than any
   * card, which would make the first Tab land on it.
   */
  let ring: HTMLElement[] = [];

  /**
   * The age lock, and the last thing the page said about it.
   *
   * The snapshot outlives the window so that closing and reopening shows where
   * the check got to. It starts as the collapsed card, which is also what a
   * window with no lock configured shows.
   */
  let lock: AgeLock | null = null;
  let lockedCard: HTMLElement | null = null;
  let badge: HTMLElement | null = null;
  let account: string | null = null;
  let ageSnapshot: AgeLockSnapshot = {
    expanded: false,
    connected: false,
    gateUnlocked: null,
    answer: { answer: 'idle', libraryReady: false },
  };

  /** The cards in reading order, and the close button at the ring's end. */
  let cardsInOrder: HTMLElement[] = [];
  let closeControl: HTMLElement | null = null;

  /**
   * The ring, rebuilt from what is on screen now.
   *
   * The age-check area's controls come and go as the check moves, and the ring
   * is held explicitly — so it has to be rebuilt rather than captured once. They
   * sit immediately after the card they belong to, which is the document order
   * a player would expect and the order the brief's own Tab scenario describes.
   */
  function rebuildRing(): void {
    if (closeControl === null) {
      return;
    }
    const next: HTMLElement[] = [];
    for (const card of cardsInOrder) {
      next.push(card);
      if (lock !== null && card === lockedCard) {
        next.push(...lock.controls());
      }
    }
    next.push(closeControl);
    ring = next;
  }

  function paintBadge(): void {
    if (badge === null) {
      return;
    }
    const shortened = shortenAccount(account);
    badge.hidden = shortened === null;
    badge.textContent = shortened ?? '';
  }

  function focusRing(from: Element | null, step: 1 | -1): void {
    if (ring.length === 0) {
      return;
    }

    const at = from === null ? -1 : ring.indexOf(from as HTMLElement);
    // Focus on the window itself rather than in the ring: forwards goes to the
    // first card, which is what decision 6 asks for, and backwards wraps to the
    // close button at the ring's end.
    const next =
      at === -1 ? (step === 1 ? 0 : ring.length - 1) : (at + step + ring.length) % ring.length;

    ring[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // The brief prevents the default: some browsers treat Esc as "cancel the
      // current gesture" and we want it to mean this and nothing else.
      event.preventDefault();
      close('escape');

      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      focusRing(document.activeElement, event.shiftKey ? -1 : 1);
    }
  }

  function onPointerDown(event: Event): void {
    pressedOutside = event.target === backdrop;
  }

  function onPointerUp(event: Event): void {
    // Decision 7: a full click, both ends outside. A drag that starts on the dim
    // and finishes on the window — or the other way about — leaves it open,
    // which is the same press-and-release reasoning the gate uses to tell a
    // click from an orbit.
    const releasedOutside = event.target === backdrop;

    if (pressedOutside && releasedOutside) {
      close('backdrop');
    }

    pressedOutside = false;
  }

  function close(reason: ServiceWindowCloseReason): boolean {
    if (backdrop === null) {
      return false;
    }

    document.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    backdrop = null;
    ring = [];
    // The lock's nodes go with the window; its snapshot does not, so the next
    // open shows where the check got to rather than the start of it.
    lock?.dispose();
    lock = null;
    lockedCard = null;
    badge = null;
    cardsInOrder = [];
    closeControl = null;
    pressedOutside = false;

    // Decision 5: no exit animation. The window and the dim go at once.
    const target = restoreFocusTo;
    restoreFocusTo = null;

    if (target !== null && target.isConnected && target instanceof HTMLElement) {
      target.focus();
    }

    options.onClosed?.(reason);

    return true;
  }

  function open(): boolean {
    if (disposed || backdrop !== null) {
      return false;
    }

    restoreFocusTo = document.activeElement;

    const next = element('div', 'vg-sw-backdrop');

    for (const [name, value] of Object.entries(SERVICE_WINDOW_CSS_VARIABLES)) {
      // Decision 13: every figure the stylesheet uses arrives here, from the
      // module the tests read. The CSS declares none of them itself.
      next.style.setProperty(name, value);
    }

    const dialog = element('div', 'vg-sw-window');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', TITLE_ID);
    dialog.setAttribute('aria-describedby', SUBLINE_ID);
    // Decision 6: focus lands here on open, and with no ring, because the window
    // was opened with the mouse — a ring on a mouse open reads as a selection.
    dialog.tabIndex = -1;

    const header = element('header', 'vg-sw-header');
    const heading = element('div', 'vg-sw-heading');
    const title = element('h2', 'vg-sw-title', WINDOW_TITLE);
    title.id = TITLE_ID;
    const subline = element('p', 'vg-sw-subline', WINDOW_SUBLINE);
    subline.id = SUBLINE_ID;
    heading.append(title, subline);

    const closeButton = element('button', 'vg-sw-close');
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', CLOSE_BUTTON_LABEL);
    closeButton.append(closeIcon());
    closeButton.addEventListener('click', () => {
      close('close-button');
    });

    // The connected account, once there is one. Between the heading and the
    // close button, so it reads as a property of the window rather than of any
    // one card — the connection belongs to the page session.
    const connected = element('span', 'vg-sw-badge');
    connected.hidden = true;
    connected.setAttribute('aria-label', AGE_LOCK_TEXTS.connectedBadgeLabel);
    badge = connected;
    paintBadge();

    header.append(heading, connected, closeButton);

    const grid = element('div', 'vg-sw-grid');
    const cards: HTMLElement[] = [];

    for (const service of services) {
      const card = cardElement(service);

      if (options.ageLock !== undefined && options.ageLock.serviceId === service.id) {
        // The lock owns this card's press, so the window adds no listener of
        // its own: a locked card does not report "not available", because it is
        // not coming soon — it is locked, and pressing it opens the age check.
        const built = createAgeLock({
          card,
          ports: options.ageLock.ports,
          onControlsChanged: rebuildRing,
        });
        built.update(ageSnapshot);
        lock = built;
        lockedCard = card;
        cards.push(card);
        grid.append(built.cell);

        continue;
      }

      card.addEventListener('click', () => {
        // A detached node still runs its listeners, so a second press landing
        // after the window closed would report a second choice. This project has
        // paid twice for an order once already; one closed window is one answer.
        if (backdrop === null) {
          return;
        }

        if (service.available) {
          close('chosen');
          options.onServiceChosen?.(service.id, service.name);

          return;
        }

        // The window stays open. There is nowhere else for the player to be
        // told, until the caption bar exists.
        options.onNotAvailable?.(service.name);
      });

      cards.push(card);
      grid.append(card);
    }

    dialog.append(header, grid);
    next.append(dialog);

    next.addEventListener('pointerdown', onPointerDown);
    next.addEventListener('pointerup', onPointerUp);
    // A wheel or a touch over the dimmed window is not a camera move. It
    // cannot reach the camera from here — `OrbitControls` is on the canvas and
    // the backdrop is mounted outside it — so this makes a property of the
    // mounting into a property of the component. See `scroll-guard.ts`.
    guardScrolling(next);
    // Captured on the document so Esc and Tab are answered wherever focus is,
    // including on the window itself, which is where it starts.
    document.addEventListener('keydown', onKeyDown, true);

    host.append(next);
    backdrop = next;
    cardsInOrder = cards;
    closeControl = closeButton;
    rebuildRing();
    dialog.focus();

    options.onOpened?.();

    return true;
  }

  return {
    open,

    close(reason: ServiceWindowCloseReason = 'close-button'): boolean {
      return close(reason);
    },

    isOpen(): boolean {
      return backdrop !== null;
    },

    showAgeLock(snapshot: AgeLockSnapshot, next: string | null): void {
      ageSnapshot = snapshot;
      account = next;
      // Remembered even while shut, so a check that finished behind a closed
      // window is still finished when it opens.
      lock?.update(snapshot);
      paintBadge();
      rebuildRing();
    },

    dispose(): void {
      close('close-button');
      disposed = true;
    },
  };
}
