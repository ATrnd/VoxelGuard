/**
 * The agent card: the panel that opens beside a selected robot.
 *
 * Built from `docs/visual-spec/07-agent-card.md`. Plain TypeScript and plain
 * CSS, no framework and no three — `eslint.config.mjs` does not let the `ui`
 * layer see `scene` at all, so this module knows nothing about the robot it
 * sits beside. It is handed an already-projected anchor and renders a view
 * model; the page is where the two meet.
 *
 * **It decides nothing.** Every word, pill, row and button comes from
 * `agent-card-view.ts`, and where the card goes comes from
 * `agent-card-maths.ts`. That is what lets the whole state table be checked
 * without a browser, and it is why this file has no idea what a verdict means.
 *
 * The one thing it owns is the follow: it keeps the eased position between
 * frames, because that is state about a thing on screen and nothing else needs
 * it.
 */

import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './agent-card.css';

import type { AgentId } from '../game/index';

import {
  AGENT_CARD_CSS_VARIABLES,
  followFactor,
  shouldSnap,
  type CardPlacement,
  type CardSize,
} from './agent-card-maths';
import { ROW_STATE_WORDS, type CheckRow, type RowState } from './agent-card-verdict';
import type { CardButton, CardTitle, CardViewModel } from './agent-card-view';
import { guardScrolling } from './scroll-guard';

/** Why the card stopped being shown. Sending away is not one of these. */
export type AgentCardHideReason = 'close-button' | 'escape';

export interface AgentCardOptions {
  /** Where the card is mounted. `document.body` unless a test says otherwise. */
  readonly host?: HTMLElement;
  /** Whether to skip every animation. Read from the browser unless given. */
  readonly reducedMotion?: boolean;
  readonly onVerify?: (id: AgentId) => void;
  readonly onPay?: (id: AgentId) => void;
  readonly onTryAgain?: (id: AgentId) => void;
  readonly onCheckAgain?: (id: AgentId) => void;
  /** Open the delivery panel for this agent's delivered order. Pays nothing. */
  readonly onOpenReport?: (id: AgentId) => void;
  readonly onSendAway?: (id: AgentId) => void;
  /** × or Escape. The agent stays; only the card goes. */
  readonly onHidden?: (id: AgentId, reason: AgentCardHideReason) => void;
}

export interface AgentCard {
  /** Show this agent's card, or move the card to it if it is already shown. */
  showFor(id: AgentId, model: CardViewModel): void;
  /** Redraw the agent already shown. Does nothing if that agent is not shown. */
  update(id: AgentId, model: CardViewModel): void;
  /**
   * Move towards a placement. `null` means there is no anchor, so the card
   * hides rather than parking anywhere.
   */
  follow(target: CardPlacement | null, dtMs: number): void;
  /** Stop showing it. The agent is untouched. */
  hide(reason?: AgentCardHideReason): boolean;
  isShown(): boolean;
  shownAgent(): AgentId | null;
  /** Its measured size, for the placement rule. */
  size(): CardSize;
  element(): HTMLElement;
  dispose(): void;
}

const TITLE_ID = 'vg-ac-title';
const CLOSE_LABEL = 'Close';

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

function svgFrom(markup: string): Element {
  const template = document.createElement('template');
  template.innerHTML = markup.trim();

  return template.content.firstElementChild as Element;
}

/** The brief's icons: a 16-unit box, no fill, `currentColor`, round caps. */
function icon(path: string, strokeWidth: string): Element {
  return svgFrom(
    `<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor"` +
      ` stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"` +
      ` aria-hidden="true" focusable="false">${path}</svg>`,
  );
}

const ICONS = {
  tick: () => icon('<path d="M3 8.5l3 3 7-7"/>', '2'),
  cross: () => icon('<path d="M4 4l8 8M12 4l-8 8"/>', '2'),
  dot: () =>
    svgFrom(
      '<svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" focusable="false">' +
        '<circle cx="8" cy="8" r="2" fill="currentColor"/></svg>',
    ),
  close: () => icon('<path d="M4 4l8 8M12 4l-8 8"/>', '1.8'),
} as const;

function rowIcon(state: RowState): Element {
  if (state === 'passed') return ICONS.tick();
  if (state === 'failed') return ICONS.cross();
  if (state === 'checking') return ICONS.dot();

  // Not checked: an empty box, so the rows stay aligned without implying
  // anything happened.
  return svgFrom(
    '<svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" focusable="false"></svg>',
  );
}

function titleNode(title: CardTitle): HTMLElement {
  const node = element('div', 'vg-ac__title', title.text);

  // Marked rather than styled by its words: a test asks what kind of title
  // this is, and the stylesheet can reach it without matching on text.
  node.dataset['kind'] = title.kind;

  return node;
}

function rowNode(row: CheckRow): HTMLElement {
  const node = element('li', 'vg-ac__row');
  node.dataset['state'] = row.state;

  const box = element('span', 'vg-ac__row-icon');
  box.append(rowIcon(row.state));

  node.append(box, element('span', 'vg-ac__row-label', row.label));

  // The state in words, for a screen reader. Visible only where the brief
  // prints it — "not checked" — and read in every case.
  if (row.state === 'not-checked') {
    node.append(element('span', 'vg-ac__row-note', ROW_STATE_WORDS[row.state]));
  } else {
    const spoken = element('span', 'vg-ac__sr', ROW_STATE_WORDS[row.state]);
    spoken.style.position = 'absolute';
    spoken.style.width = '1px';
    spoken.style.height = '1px';
    spoken.style.overflow = 'hidden';
    spoken.style.clip = 'rect(0 0 0 0)';
    spoken.style.whiteSpace = 'nowrap';
    node.append(spoken);
  }

  return node;
}

function buttonNode(button: CardButton): HTMLButtonElement {
  const node = element(
    'button',
    `vg-ac__button vg-ac__button--${button.primary ? 'primary' : 'secondary'}`,
    button.label,
  );
  node.type = 'button';
  node.dataset['kind'] = button.kind;
  node.disabled = !button.enabled;

  if (button.tooltip !== null) {
    node.title = button.tooltip;
  }

  return node;
}

export function createAgentCard(options: AgentCardOptions = {}): AgentCard {
  const host = options.host ?? document.body;
  const reducedMotion =
    options.reducedMotion ??
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const root = element('div', 'vg-ac');
  // A wheel or a touch over the card is not a camera move. It cannot reach the
  // camera from here — `OrbitControls` is on the canvas and the card is mounted
  // outside it — so this turns a property of the mounting into a property of
  // the component, and makes it assertable. See `scroll-guard.ts`. The listener
  // lives as long as this node does, which `dispose` removes.
  guardScrolling(root);
  root.setAttribute('role', 'dialog');
  // Not modal: the player may still orbit the scene behind it.
  root.setAttribute('aria-modal', 'false');
  root.tabIndex = -1;

  const tail = element('span', 'vg-ac__tail');
  const close = element('button', 'vg-ac__close');
  close.type = 'button';
  close.setAttribute('aria-label', CLOSE_LABEL);
  close.append(ICONS.close());

  const heading = element('div', 'vg-ac__heading');
  const pill = element('span', 'vg-ac__pill');
  const chip = element('span', 'vg-ac__chip');
  const head = element('div', 'vg-ac__head');
  head.append(heading, pill, chip, close);

  const body = element('div', 'vg-ac__body');
  const actions = element('div', 'vg-ac__actions');

  root.append(tail, head, body, actions);

  for (const [name, value] of Object.entries(AGENT_CARD_CSS_VARIABLES)) {
    root.style.setProperty(name, value);
  }

  let shown: AgentId | null = null;
  let placed = false;
  let position = { x: 0, y: 0 };
  let lastSize: CardSize = { width: 0, height: 0 };
  let announced: string | null = null;
  let disposed = false;

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && shown !== null) {
      event.preventDefault();
      hide('escape');
    }
  }

  function writeTransform(): void {
    root.style.transform = `translate3d(${position.x.toFixed(1)}px, ${position.y.toFixed(1)}px, 0)`;
  }

  function render(model: CardViewModel): void {
    // Who had focus, so a button that removes itself does not take the focus
    // ring to the page body with it.
    const active = document.activeElement;
    const focusedKind =
      active instanceof HTMLElement && root.contains(active)
        ? (active.dataset['kind'] ?? (active === close ? 'close' : null))
        : null;

    heading.replaceChildren(titleNode(model.title));
    if (model.subLine !== null) {
      heading.append(element('div', 'vg-ac__sub', model.subLine));
    }
    heading.querySelector('.vg-ac__title')?.setAttribute('id', TITLE_ID);
    root.setAttribute('aria-label', model.accessibleName);

    pill.textContent = model.pill.text;
    pill.dataset['tone'] = model.pill.tone;
    chip.dataset['chip'] = model.chip;
    root.dataset['failed'] = model.failedBorder ? '1' : '0';

    body.replaceChildren();

    if (model.label !== null) {
      body.append(element('div', 'vg-ac__label', model.label));
    }

    if (model.rows !== null) {
      const list = element('ul', 'vg-ac__rows');
      for (const row of model.rows) {
        list.append(rowNode(row));
      }
      body.append(list);
    }

    if (model.tallyLine !== null) {
      body.append(element('div', 'vg-ac__tally', model.tallyLine));
    }

    if (model.facts !== null) {
      const facts = element('dl', 'vg-ac__facts');
      for (const fact of model.facts) {
        facts.append(element('dt', 'vg-ac__fact-term', fact.term));
        facts.append(element('dd', 'vg-ac__fact-value', fact.value));
      }
      body.append(facts);
    }

    if (model.reason !== null) {
      const reason = element('div', 'vg-ac__reason', model.reason);
      // Announced once: re-rendering the same reason must not say it again.
      if (model.reason !== announced) {
        reason.setAttribute('role', 'alert');
        announced = model.reason;
      }
      body.append(reason);
    } else {
      announced = null;
    }

    if (model.payingLine !== null) {
      body.append(element('div', 'vg-ac__step', model.payingLine));
    }

    if (model.doneLine !== null) {
      body.append(element('div', 'vg-ac__done', model.doneLine));
    }

    if (model.busyDot) {
      // The brief's blinking dot. Marked as decoration so a screen reader is
      // not told "bullet" between two lines that already say what is going on.
      const dot = element('span', 'vg-ac__dot');
      dot.setAttribute('aria-hidden', 'true');
      body.append(dot);
    }

    if (model.link !== null) {
      const link = element('a', 'vg-ac__link', model.link.label);
      link.setAttribute('href', model.link.href);
      link.setAttribute('target', '_blank');
      // Both halves on purpose: `noopener` stops the explorer reaching back
      // through `window.opener`, and `noreferrer` keeps it from being told
      // which page sent the player. Neither is implied by the other in every
      // browser this might run in.
      link.setAttribute('rel', 'noopener noreferrer');
      body.append(link);
    }

    if (model.hint !== null) {
      body.append(element('div', 'vg-ac__hint', model.hint));
    }

    actions.replaceChildren();
    for (const button of model.buttons) {
      actions.append(buttonNode(button));
      if (button.note !== null) {
        actions.append(element('span', 'vg-ac__note', button.note));
      }
    }

    // The focused control is gone: take the focus to the card, never to the
    // page body, and never into the card when it was not there already.
    if (focusedKind !== null && focusedKind !== 'close') {
      const stillThere = actions.querySelector(`[data-kind="${focusedKind}"]:not(:disabled)`);
      if (stillThere instanceof HTMLElement) {
        stillThere.focus();
      } else {
        root.focus();
      }
    }
  }

  function hide(reason: AgentCardHideReason = 'close-button'): boolean {
    if (shown === null) {
      return false;
    }

    const was = shown;
    shown = null;
    placed = false;
    announced = null;
    root.dataset['shown'] = '0';
    root.dataset['placed'] = '0';
    root.remove();
    document.removeEventListener('keydown', onKeyDown);
    options.onHidden?.(was, reason);

    return true;
  }

  close.addEventListener('click', () => {
    hide('close-button');
  });

  actions.addEventListener('click', (event) => {
    const target = event.target;

    if (!(target instanceof HTMLElement)) {
      return;
    }

    const button = target.closest('.vg-ac__button');

    // The listener still runs for a node already detached, which is how the
    // service window reported a second choice from one double press. The
    // identity check is what makes a press after the card has gone a no-op.
    if (!(button instanceof HTMLButtonElement) || button.disabled || shown === null) {
      return;
    }

    const id = shown;
    const kind = button.dataset['kind'];

    if (kind === 'verify') options.onVerify?.(id);
    else if (kind === 'pay' || kind === 'retry') options.onPay?.(id);
    else if (kind === 'try-again') options.onTryAgain?.(id);
    else if (kind === 'check-again') options.onCheckAgain?.(id);
    else if (kind === 'open-report') options.onOpenReport?.(id);
    else if (kind === 'send-away') options.onSendAway?.(id);
  });

  return {
    showFor: (id, model) => {
      if (disposed) {
        return;
      }

      const moving = shown !== null && shown !== id;
      const fresh = shown === null;

      shown = id;

      if (fresh) {
        host.append(root);
        document.addEventListener('keydown', onKeyDown);
        // Focus is deliberately not moved into the card on open.
        root.dataset['placed'] = '0';
        placed = false;
        announced = null;
      }

      if (moving) {
        // The same card moves to the other robot, with no new fade and no
        // easing across the gap between them.
        placed = false;
        root.dataset['placed'] = '0';
      }

      render(model);
      root.dataset['shown'] = '1';
    },

    update: (id, model) => {
      if (shown === id) {
        render(model);
      }
    },

    follow: (target, dtMs) => {
      if (shown === null) {
        return;
      }

      if (target === null) {
        // No anchor: hidden rather than parked, so it never points at nothing.
        root.dataset['placed'] = '0';
        placed = false;
        return;
      }

      const size = { width: root.offsetWidth, height: root.offsetHeight };
      const sizeChanged = size.width !== lastSize.width || size.height !== lastSize.height;
      const snap = shouldSnap(position, target, {
        first: !placed,
        newCard: false,
        missingAnchor: false,
        sizeChanged,
        reducedMotion,
      });

      if (snap) {
        position = { x: target.x, y: target.y };
      } else {
        const k = followFactor(dtMs);
        position = {
          x: position.x + (target.x - position.x) * k,
          y: position.y + (target.y - position.y) * k,
        };
      }

      lastSize = size;
      placed = true;
      root.dataset['placed'] = '1';
      root.dataset['side'] = target.side;
      root.dataset['tail'] = target.tailX === null ? '0' : '1';

      if (target.tailX !== null) {
        // Corrected for where the card actually is, not where it is going, or
        // the tail would lag behind the panel it belongs to.
        root.style.setProperty(
          '--vg-ac-tail-x',
          `${(target.tailX + target.x - position.x).toFixed(1)}px`,
        );
      }

      writeTransform();
    },

    hide,
    isShown: () => shown !== null,
    shownAgent: () => shown,
    size: () => ({ width: root.offsetWidth, height: root.offsetHeight }),
    element: () => root,
    dispose: () => {
      hide();
      disposed = true;
      root.remove();
      document.removeEventListener('keydown', onKeyDown);
    },
  };
}
