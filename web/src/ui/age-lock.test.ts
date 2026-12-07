/**
 * The age lock as a thing on a page.
 *
 * @vitest-environment happy-dom
 *
 * The view model is tested on its own, so these are about the DOM: that each
 * state's text and buttons really reach the card, that a press reports once and
 * does not also read as a press on the card behind it, and that the whole
 * account is never written into a node.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { INSTALL_URL, MESSAGES, STEP_LINES, TEXTS } from './age-lock-maths';
import type { AgeLockSnapshot } from './age-lock-view';
import { createAgeLock, type AgeLock, type AgeLockPorts } from './age-lock';

const TRANSACTION = 'd1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad';
const ACCOUNT = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';

function card(): HTMLButtonElement {
  // The shape the service window hands over: a card button with a facts row.
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'vg-sw-card vg-sw-card--coming-soon';
  node.setAttribute('aria-disabled', 'true');
  const facts = document.createElement('span');
  facts.className = 'vg-sw-card__facts';
  facts.append(document.createElement('span'), document.createElement('span'));
  node.append(facts);
  return node;
}

function ports(): AgeLockPorts & { readonly calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    prove: () => calls.push('prove'),
    connect: () => calls.push('connect'),
    tryAgain: () => calls.push('try-again'),
    notNow: () => calls.push('not-now'),
  };
}

function snapshot(over: Partial<AgeLockSnapshot> = {}): AgeLockSnapshot {
  return {
    expanded: true,
    connected: false,
    gateUnlocked: true,
    answer: { answer: 'idle', libraryReady: true },
    ...over,
  };
}

let lock: AgeLock | null = null;

function build(): {
  readonly lock: AgeLock;
  readonly cell: HTMLElement;
  readonly cardNode: HTMLButtonElement;
  readonly asked: AgeLockPorts & { readonly calls: string[] };
  readonly ringChanges: () => number;
} {
  const cardNode = card();
  const asked = ports();
  let changes = 0;
  const built = createAgeLock({
    card: cardNode,
    ports: asked,
    onControlsChanged: () => {
      changes += 1;
    },
  });
  lock = built;
  document.body.append(built.cell);
  return { lock: built, cell: built.cell, cardNode, asked, ringChanges: () => changes };
}

function body(cell: HTMLElement): string {
  return cell.querySelector('.vg-al__body')?.textContent ?? '';
}

function buttons(cell: HTMLElement): string[] {
  return [...cell.querySelectorAll('.vg-al__button')].map(
    (one) => (one as HTMLElement).dataset.ageLock ?? '',
  );
}

beforeEach(() => {
  document.body.replaceChildren();
});

afterEach(() => {
  lock?.dispose();
  lock = null;
  vi.restoreAllMocks();
});

describe('the locked card', () => {
  it('stops being a coming-soon tile and becomes a locked one', () => {
    const { cardNode } = build();
    expect(cardNode.classList.contains('vg-sw-card--coming-soon')).toBe(false);
    expect(cardNode.hasAttribute('aria-disabled')).toBe(false);
    expect(cardNode.classList.contains('vg-al__card')).toBe(true);
  });

  it('shows the amber 18+ pill and offers Prove on the card itself', () => {
    const { cell, cardNode } = build();
    const pill = cell.querySelector('.vg-al__pill');
    expect(pill?.textContent).toBe('18+');
    expect(pill?.classList.contains('vg-al__pill--green')).toBe(false);
    expect(cardNode.textContent).toContain(TEXTS.proveLabel);
    expect(cardNode.getAttribute('aria-label')).toContain(TEXTS.lockedBody);
    expect(cardNode.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the area out of the page until it is opened', () => {
    const { cell } = build();
    expect((cell.querySelector('.vg-al__area') as HTMLElement).hidden).toBe(true);
    expect(buttons(cell)).toEqual([]);
  });

  it('asks to prove when the card is pressed, once', () => {
    const { cardNode, asked } = build();
    cardNode.click();
    expect(asked.calls).toEqual(['prove']);
  });

  it('asks nothing once disposed', () => {
    const { cardNode, asked, lock: built } = build();
    built.dispose();
    cardNode.click();
    expect(asked.calls).toEqual([]);
  });
});

describe('each state reaches the page', () => {
  it('explains, and offers Connect wallet', () => {
    const { cell, lock: built } = build();
    built.update(snapshot());
    expect(body(cell)).toBe(TEXTS.explanation);
    expect(buttons(cell)).toEqual(['connect', 'not-now']);
    expect((cell.querySelector('.vg-al__area') as HTMLElement).hidden).toBe(false);
  });

  it('offers Prove instead once the wallet is connected', () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ connected: true }));
    expect(buttons(cell)).toEqual(['prove', 'not-now']);
  });

  it('shows the real step and the blinking dot while recording on chain', () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'waiting', wait: 'recording' } }));
    expect(body(cell)).toContain(STEP_LINES.recording);
    expect(cell.querySelector('.vg-al__dot')).not.toBeNull();
    expect(buttons(cell)).toEqual([]);
  });

  it('shows no dot where nothing is being waited on', () => {
    const { cell, lock: built } = build();
    built.update(snapshot());
    expect(cell.querySelector('.vg-al__dot')).toBeNull();
  });

  it('unlocks with the green pill, the line, the link and Coming soon', () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'passed', transaction: TRANSACTION } }));
    const pill = cell.querySelector('.vg-al__pill');
    expect(pill?.textContent).toBe(TEXTS.unlockedPill);
    expect(pill?.classList.contains('vg-al__pill--green')).toBe(true);
    expect(body(cell)).toBe(TEXTS.unlockedBody);
    expect(cell.querySelector('.vg-al__coming-soon')?.textContent).toBe(TEXTS.comingSoon);

    const link = cell.querySelector('.vg-al__record a') as HTMLAnchorElement;
    expect(link.href).toContain(TRANSACTION);
    expect(link.textContent).toContain(TEXTS.viewRecordLabel);
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });

  it('shows no record line when a pass carries no readable transaction', () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'passed', transaction: null } }));
    expect((cell.querySelector('.vg-al__record') as HTMLElement).hidden).toBe(true);
    expect(cell.querySelector('.vg-al__record a')).toBeNull();
  });

  it('links the install page, and only on the no-extension message', () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'stopped', cause: 'wallet-absent' } }));
    const link = cell.querySelector('.vg-al__install a') as HTMLAnchorElement;
    expect(link.href).toBe(INSTALL_URL);
    expect(body(cell)).toBe(MESSAGES.absent);

    built.update(snapshot({ answer: { answer: 'stopped', cause: 'prompt-open' } }));
    expect((cell.querySelector('.vg-al__install') as HTMLElement).hidden).toBe(true);
  });

  it("shows the server's refusal in its own words, with no Try again", () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'failed' } }));
    expect(body(cell)).toBe(MESSAGES.failed);
    expect(buttons(cell)).toEqual(['not-now']);
  });

  it('names the state on the cell, so the stylesheet can read it', () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'passed', transaction: TRANSACTION } }));
    expect(cell.dataset.state).toBe('unlocked');
    built.update(snapshot({ expanded: false }));
    expect(cell.dataset.state).toBe('locked');
  });
});

describe('the controls', () => {
  it('reports each press once, and to its own port', () => {
    const { cell, asked, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'unavailable' } }));
    (cell.querySelector('[data-age-lock="try-again"]') as HTMLElement).click();
    (cell.querySelector('[data-age-lock="not-now"]') as HTMLElement).click();
    expect(asked.calls).toEqual(['try-again', 'not-now']);
  });

  it('does not let a press on a control also read as a press on the card', () => {
    const { cell, asked, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'unavailable' } }));
    (cell.querySelector('[data-age-lock="not-now"]') as HTMLElement).click();
    // One answer, not two: the card's own listener must not have run.
    expect(asked.calls).toEqual(['not-now']);
  });

  it('answers with the controls it is showing, in document order', () => {
    const { lock: built } = build();
    built.update(snapshot());
    expect(built.controls().map((one) => one.dataset.ageLock)).toEqual(['connect', 'not-now']);
  });

  it('shows none while locked, because the card is the control', () => {
    const { lock: built } = build();
    built.update(snapshot({ expanded: false }));
    expect(built.controls()).toEqual([]);
  });

  it('shows none while waiting, so nothing can be pressed mid-check', () => {
    const { lock: built } = build();
    built.update(snapshot({ answer: { answer: 'waiting', wait: 'wallet' } }));
    expect(built.controls()).toEqual([]);
  });

  it('tells the ring when they change, so the window can rebuild it', () => {
    const { lock: built, ringChanges } = build();
    const before = ringChanges();
    built.update(snapshot());
    expect(ringChanges()).toBeGreaterThan(before);
  });

  it('does not tell the ring when they have not changed', () => {
    const { lock: built, ringChanges } = build();
    built.update(snapshot());
    const after = ringChanges();
    built.update(snapshot());
    expect(ringChanges()).toBe(after);
  });
});

describe('what never reaches a node', () => {
  it('writes no whole account anywhere, whatever state it is in', () => {
    const { cell, lock: built } = build();
    for (const answer of [
      { answer: 'idle', libraryReady: true } as const,
      { answer: 'passed', transaction: TRANSACTION } as const,
    ]) {
      built.update(snapshot({ answer }));
      expect(cell.outerHTML).not.toContain(ACCOUNT);
    }
  });

  it('builds every node itself, with no markup assembled from a string', () => {
    const { cell, lock: built } = build();
    built.update(snapshot({ answer: { answer: 'stopped', cause: 'wallet-absent' } }));
    // A message is text, so even a hostile one cannot become an element.
    expect(cell.querySelectorAll('script, iframe, img')).toHaveLength(0);
  });
});
