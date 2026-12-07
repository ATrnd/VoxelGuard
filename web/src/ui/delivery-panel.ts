/**
 * The delivery panel: where the bought report arrives.
 *
 * Built from `docs/visual-spec/10-delivery-panel.md`. It opens only because the
 * player pressed Open report on the paid card — delivery never pops a panel over
 * the scene — and it is where a round is finished, which is the first thing on
 * the player-facing page that may end one.
 *
 * **It is told what to show; it does not go and find out.** The constructor
 * takes a snapshot and three ports and imports no runtime, no services and no
 * scene. That is what lets the whole states table, the proof block and the
 * renderer be probed without a browser, and it is the lesson
 * `agent-card-payment` paid for: the decision that hid both of `agent-card`'s
 * by-hand bugs was the one written into the page instead of into a module.
 *
 * **It owns its content, which is what answers `handoff/next.md` §0a.** The
 * proof and the rendered report are the panel's own nodes, taken from the
 * snapshot it was opened with and never re-read from the card, the flow or the
 * runtime. So a finish calling `flow.reset()` — which clears every card phase
 * and closes the open card on the same tick — cannot blank what the player is
 * looking at. A test holds that rather than a comment.
 *
 * The report is untrusted text: it comes from the selling agent and carries an
 * AI-written summary. `delivery-panel-markdown.ts` is the only thing that
 * renders it, into nodes, and nothing here ever hands it to `innerHTML`.
 */

import type { ReportTextPort } from '../shared/index';

import { DELIVERY_PANEL_CSS_VARIABLES, DOWNLOADED_MS } from './delivery-panel-maths';
import { buildReport, parseReport } from './delivery-panel-markdown';
import {
  CLOSE_LABEL,
  COPIED_LABEL,
  COPY_LABEL,
  DELIVERED_PILL,
  panelViewModel,
  type DeliveryPanelSnapshot,
  type PanelButton,
  type PanelState,
  type ProofLine,
} from './delivery-panel-view';
import { guardScrolling } from './scroll-guard';

export type { DeliveryPanelSnapshot };

import './delivery-panel.css';

/**
 * What finishing a round answered.
 *
 * Ending is all-or-none (`round-runtime`), so a refusal means nothing changed —
 * and a panel that closed anyway would be claiming a round had ended when it
 * had not.
 */
export type FinishOutcome =
  { readonly finished: true } | { readonly finished: false; readonly reason: string };

export type DeliveryPanelPorts = {
  /** Read the report's text. The panel never knows where the server is. */
  readonly readReport: ReportTextPort['read'];
  /** End the round. Called once per press, and its answer decides what happens. */
  readonly finishRound: () => FinishOutcome;
  /** × or Escape. The round, the robots and the paid card all stay. */
  readonly onClosed?: (reason: DeliveryPanelCloseReason) => void;
  readonly onFinished?: () => void;
};

export type DeliveryPanelCloseReason = 'close-button' | 'escape' | 'finished' | 'disposed';

export interface DeliveryPanel {
  /** Open it for one delivered order. `false` if it is already open. */
  open(snapshot: DeliveryPanelSnapshot): boolean;
  close(reason?: DeliveryPanelCloseReason): boolean;
  isOpen(): boolean;
  dispose(): void;
}

export type DeliveryPanelOptions = {
  readonly host?: HTMLElement;
  readonly ports: DeliveryPanelPorts;
};

const HEADING_ID = 'vg-dp-heading';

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

/** The × , drawn the way the service window draws its own. */
function closeIcon(): Element {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  for (const path of ['M6 6l12 12', 'M18 6L6 18']) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', path);
    svg.append(line);
  }

  return svg;
}

export function createDeliveryPanel(options: DeliveryPanelOptions): DeliveryPanel {
  const host = options.host ?? document.body;
  const ports = options.ports;

  let root: HTMLElement | null = null;
  let snapshot: DeliveryPanelSnapshot | null = null;
  let state: PanelState = 'loading';
  let markdown: string | null = null;
  let refusal: string | null = null;
  let disposed = false;

  /**
   * Which opening a pending read belongs to.
   *
   * A report that arrives after the panel was closed, or after it was reopened
   * for a different order, must not be drawn. Counting the openings is cheaper
   * and harder to get wrong than cancelling the read.
   */
  let generation = 0;

  let downloadTimer: ReturnType<typeof setTimeout> | null = null;
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  /** The nodes that are rebuilt as the state changes. */
  let bodyHost: HTMLElement | null = null;
  let actions: HTMLElement | null = null;
  let refusalLine: HTMLElement | null = null;
  let heading: HTMLElement | null = null;

  /** What focus goes back to on close. */
  let restoreFocusTo: Element | null = null;

  /** Everything focusable inside the panel, in document order. */
  function ring(): HTMLElement[] {
    if (root === null) {
      return [];
    }

    return [...root.querySelectorAll<HTMLElement>('a[href], button')];
  }

  function clearTimers(): void {
    if (downloadTimer !== null) {
      clearTimeout(downloadTimer);
      downloadTimer = null;
    }

    if (copyTimer !== null) {
      clearTimeout(copyTimer);
      copyTimer = null;
    }
  }

  function proofBlock(lines: readonly ProofLine[]): HTMLElement {
    const block = element('div', 'vg-dp__proof');

    for (const line of lines) {
      const row = element('div', 'vg-dp__proof-line');
      row.dataset.proof = line.key;
      row.append(
        element('span', 'vg-dp__proof-label', line.label),
        element('span', 'vg-dp__proof-value', line.value),
      );

      if (line.link !== null) {
        const link = element('a', 'vg-dp__link', line.link.label);
        link.href = line.link.url;
        link.target = '_blank';
        // Opening the explorer must not be able to reach back into this page —
        // the same rule the card's own payment link follows.
        link.rel = 'noopener noreferrer';
        row.append(link);
      }

      if (line.copy !== null) {
        const copy = element('button', 'vg-dp__copy', COPY_LABEL);
        copy.type = 'button';
        copy.dataset.copy = line.key;
        copy.addEventListener('click', () => {
          copyToClipboard(copy, line.copy ?? '');
        });
        row.append(copy);
      }

      block.append(row);
    }

    return block;
  }

  /**
   * Copy, with a fallback that is useful rather than decorative.
   *
   * `navigator.clipboard` needs a secure context. `127.0.0.1` is one, so this
   * works in the dev browser — but where it is missing or refused, selecting the
   * reference lets the player copy it by hand, which is strictly better than a
   * button that appears to do nothing. The label only changes on a real success.
   */
  function copyToClipboard(button: HTMLElement, value: string): void {
    const selectInstead = (): void => {
      const row = button.closest('.vg-dp__proof-line');
      const target = row?.querySelector('.vg-dp__proof-value');

      if (target === null || target === undefined) {
        return;
      }

      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    };

    const confirmed = (): void => {
      button.textContent = COPIED_LABEL;

      if (copyTimer !== null) {
        clearTimeout(copyTimer);
      }

      copyTimer = setTimeout(() => {
        copyTimer = null;

        if (button.isConnected) {
          button.textContent = COPY_LABEL;
        }
      }, DOWNLOADED_MS);
    };

    const clipboard: Clipboard | undefined = navigator.clipboard;

    if (clipboard === undefined) {
      selectInstead();

      return;
    }

    void clipboard.writeText(value).then(confirmed, selectInstead);
  }

  function bodyFor(): HTMLElement {
    const model = panelViewModel(state);

    if (model.body.kind === 'waiting') {
      const waiting = element('p', 'vg-dp__waiting', model.body.line);
      waiting.append(element('span', 'vg-dp__dot'));

      return waiting;
    }

    if (model.body.kind === 'problem') {
      return element('p', 'vg-dp__problem', model.body.line);
    }

    const report = element('div', 'vg-dp__report');
    report.append(buildReport(document, parseReport(markdown ?? '')));

    return report;
  }

  function controlFor(button: PanelButton): HTMLElement {
    const style = button.primary ? 'vg-dp__button--primary' : 'vg-dp__button--secondary';

    if (button.kind === 'download') {
      // A link, not a `fetch` into a blob: the server already sends
      // `content-disposition: attachment` with the filename it chose, and that
      // header is what saves the file. **No `download` attribute** — it is
      // ignored cross-origin, so it would read as the thing that saves the file
      // while doing nothing at all.
      const link = element('a', `vg-dp__button ${style}`, button.label);
      link.href = snapshot?.downloadHandle ?? '';
      link.dataset.action = 'download';
      link.addEventListener('click', () => {
        markDownloaded();
      });

      return link;
    }

    const control = element('button', `vg-dp__button ${style}`, button.label);
    control.type = 'button';
    control.dataset.action = button.kind;
    control.disabled = !button.enabled;

    if (button.kind === 'finish') {
      control.addEventListener('click', () => {
        finish();
      });
    }

    if (button.kind === 'try-again') {
      control.addEventListener('click', () => {
        void load();
      });
    }

    if (button.kind === 'close') {
      control.addEventListener('click', () => {
        close('close-button');
      });
    }

    return control;
  }

  function draw(): void {
    if (root === null || bodyHost === null || actions === null || refusalLine === null) {
      return;
    }

    bodyHost.replaceChildren(bodyFor());

    const model = panelViewModel(state);
    // The × is built here with the rest, but it lives in the header and is
    // positioned by CSS, so document order puts it last in the tab ring.
    actions.replaceChildren(
      ...model.buttons.filter((button) => button.kind !== 'close').map(controlFor),
    );

    refusalLine.textContent = refusal ?? '';
  }

  function markDownloaded(): void {
    if (state === 'could-not-load' || state === 'loading') {
      // The file does not wait for the view, so Download works in every state —
      // but only the showing row has a label to swap.
      return;
    }

    state = 'downloaded';
    draw();

    if (downloadTimer !== null) {
      clearTimeout(downloadTimer);
    }

    downloadTimer = setTimeout(() => {
      downloadTimer = null;

      if (root !== null && state === 'downloaded') {
        state = 'showing';
        draw();
      }
    }, DOWNLOADED_MS);
  }

  async function load(): Promise<void> {
    const current = snapshot;

    if (current === null) {
      return;
    }

    const mine = generation;
    refusal = null;
    state = 'loading';
    markdown = null;
    draw();

    const result = await ports.readReport(current.viewHandle);

    // A late answer belongs to an opening that has gone. Drawing it would put
    // one order's report under another order's proof.
    if (mine !== generation || root === null) {
      return;
    }

    if ('markdown' in result) {
      markdown = result.markdown;
      state = 'showing';
    } else {
      state = 'could-not-load';
    }

    draw();
  }

  /**
   * Finish the round — the one thing on the game page that ends one.
   *
   * The round is ended **first** and the panel closes only if that was
   * accepted. Ending is all-or-none, so a refusal means nothing changed, and
   * closing anyway would tell the player their round had ended when it had not.
   */
  function finish(): void {
    if (root === null) {
      return;
    }

    const outcome = ports.finishRound();

    if (!outcome.finished) {
      refusal = outcome.reason;
      draw();

      return;
    }

    close('finished');
    ports.onFinished?.();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (root === null) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      close('escape');

      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const focusable = ring();

    if (focusable.length === 0) {
      return;
    }

    // Trapped, per the brief's decision 8: Tab stays inside the panel while it
    // is open. Document order is kept rather than overridden — the brief states
    // no order of its own, and the × is positioned by CSS so it comes last
    // without one being invented.
    event.preventDefault();
    const step = event.shiftKey ? -1 : 1;
    const at = focusable.indexOf(document.activeElement as HTMLElement);
    const next =
      at === -1
        ? step === 1
          ? 0
          : focusable.length - 1
        : (at + step + focusable.length) % focusable.length;

    focusable[next]?.focus();
  }

  function close(reason: DeliveryPanelCloseReason = 'close-button'): boolean {
    if (root === null) {
      return false;
    }

    clearTimers();
    document.removeEventListener('keydown', onKeyDown, true);

    const going = root;
    root = null;
    bodyHost = null;
    actions = null;
    refusalLine = null;
    heading = null;
    snapshot = null;
    markdown = null;
    refusal = null;
    generation += 1;

    going.dataset.shown = '0';
    going.dataset.closing = '1';
    // Removed on the next frame rather than after the fade: a transition that
    // never fires — a hidden tab, reduced motion — must not leave the panel on
    // the page for good, and nothing behind it needs the node to linger.
    going.remove();

    const target = restoreFocusTo;
    restoreFocusTo = null;

    if (target !== null && target.isConnected && target instanceof HTMLElement) {
      target.focus();
    }

    ports.onClosed?.(reason);

    return true;
  }

  function open(next: DeliveryPanelSnapshot): boolean {
    if (disposed || root !== null) {
      return false;
    }

    restoreFocusTo = document.activeElement;
    snapshot = next;
    state = 'loading';
    markdown = null;
    refusal = null;
    generation += 1;

    const panel = element('aside', 'vg-dp');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', HEADING_ID);

    for (const [name, value] of Object.entries(DELIVERY_PANEL_CSS_VARIABLES)) {
      panel.style.setProperty(name, value);
    }

    const header = element('header', 'vg-dp__header');
    heading = element('h2', 'vg-dp__heading', next.serviceName);
    heading.id = HEADING_ID;
    // Focus lands on the heading when the panel opens, per decision 8. It takes
    // a tab index to be focusable and keeps it out of the tab ring, which is
    // built from links and buttons.
    heading.tabIndex = -1;

    const closeButton = element('button', 'vg-dp__close');
    closeButton.type = 'button';
    closeButton.dataset.action = 'close';
    closeButton.setAttribute('aria-label', CLOSE_LABEL);
    closeButton.append(closeIcon());
    closeButton.addEventListener('click', () => {
      close('close-button');
    });

    header.append(heading, element('span', 'vg-dp__pill', DELIVERED_PILL));

    bodyHost = element('div', 'vg-dp__body');
    actions = element('div', 'vg-dp__actions');
    refusalLine = element('p', 'vg-dp__refusal');

    // A footer of its own, so the controls are a block that never gives: the
    // report is the only part of the column allowed to shrink or scroll. A
    // player reported Download and Finish round off the bottom of the screen,
    // which is what a shrinkable footer under an unbounded body looks like.
    const footer = element('footer', 'vg-dp__footer');
    footer.append(refusalLine, actions);

    // The × is **last in the document** and put at the top right by CSS, which
    // is the arrangement that gets the brief's placement without inventing a
    // tab order. The service window had to override the browser's order for
    // exactly this reason — its brief named one. This brief names none, so
    // document order is kept and the close button is simply not first in it.
    panel.append(header, proofBlock(next.proof), bodyHost, footer, closeButton);

    // A wheel, a trackpad or a touch over the panel scrolls the report and
    // nothing else. It cannot reach the camera today for a structural reason —
    // `OrbitControls` is attached to the canvas, and the panel is mounted
    // outside it — but that is a fact about where this is mounted rather than
    // a rule, and the `host` option lets a caller change it. Stopping the
    // event here makes it a rule. **`preventDefault` is deliberately not
    // called**: that would be the thing that stops the report scrolling.
    guardScrolling(panel);

    document.addEventListener('keydown', onKeyDown, true);
    host.append(panel);
    root = panel;

    draw();
    heading.focus();

    // One frame at the start position, so the slide and the fade actually run.
    requestAnimationFrame(() => {
      if (root === panel) {
        panel.dataset.shown = '1';
      }
    });

    void load();

    return true;
  }

  return {
    open,

    close(reason: DeliveryPanelCloseReason = 'close-button'): boolean {
      return close(reason);
    },

    isOpen(): boolean {
      return root !== null;
    },

    dispose(): void {
      close('disposed');
      disposed = true;
    },
  };
}
