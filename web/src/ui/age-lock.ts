/**
 * The 18+ lock on the Age-restricted shop card, and the age check inside it.
 *
 * Built from `docs/visual-spec/11-age-lock.md`. It draws what
 * {@link ageLockView} decides and decides nothing itself: every sentence, every
 * button and every state comes from that function, which is DOM-free and tested
 * without a browser.
 *
 * **It is not a panel.** Decision 2: the area expands inside the service
 * window, in the shop card's own grid cell, directly under the card. It is a
 * sibling of the card rather than a child because the card is a `<button>` and
 * a button may not contain buttons — nesting them is invalid and breaks the
 * keyboard, which is the one thing the brief's own Tab order depends on.
 *
 * **The card is the trigger.** Decision 2 again: clicking the locked card is
 * what expands the area, so in the locked state "Prove I'm 18+" is the card's
 * own call to action rather than a second control inside it.
 *
 * **It takes ports and never reaches a server.** `eslint.config.mjs` does not
 * let this layer import `services`, which is what keeps a card from being able
 * to begin a check on its own; the page wires the flow to these callbacks, as
 * it already does for the agent card and the delivery panel.
 */

import './age-lock.css';

import { AGE_LOCK_CSS_VARIABLES, TEXTS } from './age-lock-maths';
import { ageLockView, type AgeLockSnapshot, type AgeLockView } from './age-lock-view';

/** What the card's controls ask for. The page decides what each one does. */
export type AgeLockPorts = {
  /** Prove I'm 18+ — expand when collapsed, and begin a check when expanded. */
  readonly prove: () => void;
  /** Connect wallet. */
  readonly connect: () => void;
  /** Try again, on the states that offer it. */
  readonly tryAgain: () => void;
  /** Not now — collapse back to the locked card. */
  readonly notNow: () => void;
};

export type AgeLock = {
  /**
   * The grid cell: the shop card with the area under it.
   *
   * Put where the card would have gone, so the two-by-two grid, the stacking
   * breakpoint and the window's own scrolling all keep working unchanged.
   */
  readonly cell: HTMLElement;
  /** Redraw from a snapshot. Cheap enough to call on every change. */
  readonly update: (snapshot: AgeLockSnapshot) => void;
  /**
   * The focusable controls the area is showing, in document order.
   *
   * The window's tab ring is held explicitly, so it has to be told when this
   * changes — see `onControlsChanged`.
   */
  readonly controls: () => HTMLElement[];
  readonly dispose: () => void;
};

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

export function createAgeLock(parts: {
  /** The card the window already built for this service. */
  readonly card: HTMLElement;
  readonly ports: AgeLockPorts;
  /** Told when the area's controls change, so the ring can be rebuilt. */
  readonly onControlsChanged?: () => void;
}): AgeLock {
  const { card, ports } = parts;

  const cell = element('div', 'vg-al');
  for (const [name, value] of Object.entries(AGE_LOCK_CSS_VARIABLES)) {
    // The figures arrive from the module the tests read, as the window's and
    // the card's do. The stylesheet declares none of them.
    cell.style.setProperty(name, value);
  }

  // The card stops being a coming-soon tile: it is locked, which is a different
  // thing. `service-window`'s own requirement now says so.
  card.classList.remove('vg-sw-card--coming-soon');
  card.classList.add('vg-al__card');
  card.removeAttribute('aria-disabled');

  const facts = card.querySelector('.vg-sw-card__facts');
  const pill = element('span', 'vg-sw-pill vg-al__pill');
  const note = element('span', 'vg-sw-card__fact vg-sw-card__fact--note');
  if (facts !== null) {
    facts.replaceChildren(pill, note);
  }

  const area = element('div', 'vg-al__area');
  const body = element('p', 'vg-al__body');
  const dot = element('span', 'vg-al__dot');
  dot.setAttribute('aria-hidden', 'true');
  const record = element('p', 'vg-al__record');
  const recordLink = document.createElement('a');
  recordLink.className = 'vg-al__link';
  // Opened in a new tab with no access to this page, as the card's payment link
  // already is. `noopener` is the half that matters; `noreferrer` keeps the
  // explorer from learning where the player came from.
  recordLink.target = '_blank';
  recordLink.rel = 'noopener noreferrer';
  const installLine = element('p', 'vg-al__install');
  const installLink = document.createElement('a');
  installLink.className = 'vg-al__link';
  installLink.target = '_blank';
  installLink.rel = 'noopener noreferrer';
  installLine.append(installLink);
  const comingSoon = element('p', 'vg-al__coming-soon');
  const controlRow = element('div', 'vg-al__controls');

  area.append(body, record, installLine, comingSoon, controlRow);
  cell.append(card, area);

  let shown: HTMLElement[] = [];
  let disposed = false;

  const cardPressed = (): void => {
    if (disposed) {
      return;
    }
    ports.prove();
  };
  card.addEventListener('click', cardPressed);

  function buttonFor(view: AgeLockView['buttons'][number]): HTMLButtonElement {
    const node = element(
      'button',
      view.primary ? 'vg-al__button vg-al__button--primary' : 'vg-al__button',
      view.label,
    );
    node.type = 'button';
    node.dataset.ageLock = view.kind;
    node.addEventListener('click', (event) => {
      // The card is the click target behind this one, and a press on a control
      // inside the cell must not also read as a press on the card.
      event.stopPropagation();
      if (disposed) {
        return;
      }
      switch (view.kind) {
        case 'prove':
          ports.prove();
          return;
        case 'connect':
          ports.connect();
          return;
        case 'try-again':
          ports.tryAgain();
          return;
        case 'not-now':
          ports.notNow();
          return;
      }
    });
    return node;
  }

  function update(snapshot: AgeLockSnapshot): void {
    if (disposed) {
      return;
    }
    const view = ageLockView(snapshot);

    cell.dataset.state = view.state;
    pill.textContent = view.pill?.label ?? '';
    pill.classList.toggle('vg-al__pill--green', view.pill?.tone === 'green');
    pill.hidden = view.pill === null;

    // Locked is the only state where the card itself is the control, so it is
    // the only one whose call to action reads on the card.
    note.textContent = view.state === 'locked' ? TEXTS.proveLabel : '';
    card.setAttribute(
      'aria-label',
      view.state === 'locked'
        ? `${TEXTS.name}. ${TEXTS.lockedBody} ${TEXTS.proveLabel}`
        : `${TEXTS.name}. ${view.body}`,
    );
    card.setAttribute('aria-expanded', view.state === 'locked' ? 'false' : 'true');

    area.hidden = view.state === 'locked';

    body.replaceChildren(document.createTextNode(view.body));
    if (view.dot) {
      body.append(dot);
    }

    if (view.record === null) {
      record.hidden = true;
      record.replaceChildren();
    } else {
      record.hidden = false;
      recordLink.href = view.record.href;
      recordLink.textContent = `${view.record.shortened} ${view.record.label}`;
      record.replaceChildren(recordLink);
    }

    if (view.install === null) {
      installLine.hidden = true;
    } else {
      installLine.hidden = false;
      installLink.href = view.install.href;
      installLink.textContent = view.install.label;
    }

    comingSoon.hidden = view.comingSoon === null;
    comingSoon.textContent = view.comingSoon ?? '';

    // The locked state's one button is the card itself — decision 2 — so the
    // area builds none at all. Building one and hiding it would leave a control
    // in the document that the window's tab ring could still be handed.
    const next = view.state === 'locked' ? [] : view.buttons.map((one) => buttonFor(one));
    const changed =
      next.length !== shown.length ||
      next.some((node, at) => node.dataset.ageLock !== shown[at]?.dataset.ageLock);
    controlRow.replaceChildren(...next);
    shown = next;
    if (changed) {
      parts.onControlsChanged?.();
    }
  }

  update({
    expanded: false,
    connected: false,
    gateUnlocked: null,
    answer: { answer: 'idle', libraryReady: false },
  });

  return {
    cell,
    update,
    controls: () => [...shown],
    dispose(): void {
      card.removeEventListener('click', cardPressed);
      shown = [];
      disposed = true;
    },
  };
}
