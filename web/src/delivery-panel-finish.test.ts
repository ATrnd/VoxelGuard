/**
 * The hazard `handoff/next.md` §0a recorded, held open by a test.
 *
 * @vitest-environment happy-dom
 *
 * Nothing on the game page could finish a round, and the reason was precise: a
 * finish calls `flow.reset()`, which clears every card phase and closes the
 * open card **on the same tick** — so a player who had just paid would lose
 * "Paid · report delivered" before reading it, and that line was the only thing
 * on screen saying their money bought something.
 *
 * The answer is not a weaker reset. It is that the panel owns what it shows, and
 * that the finish is only reachable from inside it. This file drives the **real**
 * card flow and the **real** panel together and asserts both halves: the reset
 * still closes the card, and the panel does not notice.
 */

import { describe, expect, it } from 'vitest';

import {
  toAgentId,
  toOrderRef,
  toRegistryTokenId,
  type OrderRef,
  type VerificationResult,
} from './game/index';
import { createCardFlow, type CardFlowPorts } from './ui/agent-card-flow';
import type { CardPayment } from './ui/agent-card-payment';
import { createDeliveryPanel, type DeliveryPanel } from './ui/delivery-panel';
import type { FinishOutcome } from './ui/delivery-panel';
import type { DeliveryPanelSnapshot } from './ui/delivery-panel-view';

const LEGIT = toAgentId('legit');
const ORDER = toOrderRef('ord-20261206-203405-wsczeocerh');
const REPORT = '# Market data report\n\nEUDemo held steady.\n';

const PASSED: VerificationResult = Object.freeze({
  outcome: 'passed',
  role: 'legit',
  tokenId: toRegistryTokenId('1309'),
  checks: [],
  issues: [],
});

const SNAPSHOT: DeliveryPanelSnapshot = Object.freeze({
  serviceName: 'Market data report',
  proof: Object.freeze([
    Object.freeze({
      key: 'paid' as const,
      label: 'Paid',
      value: '0.25 EUDemo',
      link: null,
      copy: null,
    }),
    Object.freeze({
      key: 'order' as const,
      label: 'Order',
      value: ORDER,
      link: null,
      copy: ORDER,
    }),
  ]),
  viewHandle: 'http://127.0.0.1:8787/delivery/view?delivery=ord-1',
  downloadHandle: 'http://127.0.0.1:8787/delivery/download?delivery=ord-1',
});

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

/**
 * The page's own arrangement, minus the renderer: a real card flow whose `show`
 * draws into a node, and a real panel over it.
 */
function build(finishOutcome: FinishOutcome = { finished: true }) {
  const cardHost = document.createElement('div');
  document.body.append(cardHost);

  let shownAgent: string | null = null;
  const payment: CardPayment = {
    phase: 'paid-delivered',
    transaction: null,
    reason: null,
    order: ORDER,
  };
  const opened: OrderRef[] = [];
  let finishes = 0;

  let panel: DeliveryPanel | null = null;

  const ports: CardFlowPorts = {
    now: () => 0,
    later: () => (): void => undefined,
    canSelect: () => true,
    pick: () => undefined,
    findingFor: () => PASSED,
    verify: () => null,
    sendAway: () => undefined,
    paymentFor: () => payment,
    pay: () => null,
    checkPayment: () => undefined,
    retryDelivery: () => undefined,
    openReport: (order) => {
      opened.push(order);
      panel?.open(SNAPSHOT);
    },
    show: (id) => {
      shownAgent = id;
      cardHost.textContent = 'Paid · report delivered';
    },
    hide: () => {
      shownAgent = null;
      cardHost.textContent = '';
    },
    setVerdict: () => undefined,
    setSelected: () => undefined,
  };

  const flow = createCardFlow(ports);

  panel = createDeliveryPanel({
    ports: {
      readReport: () => Promise.resolve({ markdown: REPORT }),
      finishRound: () => {
        finishes += 1;

        // What the page does on an accepted ending: the runtime's finished
        // phase reaches the subscriber, which resets the flow and sends the
        // cast home. Done here synchronously, which is the worst case — the
        // card is cleared before the panel has even closed.
        if (finishOutcome.finished) {
          flow.reset();
        }

        return finishOutcome;
      },
    },
  });

  return {
    flow,
    panel,
    cardHost,
    opened,
    finishes: () => finishes,
    cardText: () => cardHost.textContent ?? '',
    shownAgent: () => shownAgent,
    panelText: () => document.querySelector('.vg-dp')?.textContent ?? '',
    cleanup: () => {
      panel?.dispose();
      flow.dispose();
      cardHost.remove();
    },
  };
}

describe('the card is cleared by a finish, as it always was', () => {
  it('still closes the open card on the same tick', async () => {
    const page = build();
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    expect(page.shownAgent()).toBe(LEGIT);

    document.querySelector<HTMLElement>('[data-action="finish"]')?.click();

    expect(page.shownAgent()).toBeNull();
    expect(page.cardText()).toBe('');

    page.cleanup();
  });
});

/**
 * And this is the half that makes that acceptable. The panel was handed its
 * proof and its report when it opened; it reads nothing from the card or the
 * flow afterwards, so there is nothing for a reset to take away.
 */
describe('the panel keeps what the player is reading', () => {
  it('still shows its proof and its report after the flow is reset', async () => {
    const page = build({ finished: false, reason: 'refused: not yet' });
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    expect(page.panelText()).toContain('0.25 EUDemo');
    expect(page.panelText()).toContain('EUDemo held steady.');

    page.flow.reset();

    expect(page.panelText()).toContain('0.25 EUDemo');
    expect(page.panelText()).toContain(ORDER);
    expect(page.panelText()).toContain('EUDemo held steady.');

    page.cleanup();
  });

  it('is still open, and still the player`s, after a reset', async () => {
    const page = build({ finished: false, reason: 'refused: not yet' });
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    page.flow.reset();

    expect(page.panel.isOpen()).toBe(true);
    expect(document.querySelector('[data-action="download"]')).not.toBeNull();
    expect(document.querySelector('[data-action="finish"]')).not.toBeNull();

    page.cleanup();
  });

  it('keeps the report through a refused finish, which resets nothing', async () => {
    const page = build({ finished: false, reason: 'refused: a payment is still running' });
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    document.querySelector<HTMLElement>('[data-action="finish"]')?.click();

    expect(page.finishes()).toBe(1);
    expect(page.panel.isOpen()).toBe(true);
    expect(page.panelText()).toContain('EUDemo held steady.');
    expect(page.panelText()).toContain('a payment is still running');
    // Nothing changed, so the card is exactly where it was.
    expect(page.shownAgent()).toBe(LEGIT);

    page.cleanup();
  });
});

describe('the order of a finish', () => {
  it('ends the round before the panel goes, so a refusal changes nothing', async () => {
    const page = build({ finished: false, reason: 'refused: not yet' });
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    document.querySelector<HTMLElement>('[data-action="finish"]')?.click();

    expect(page.finishes()).toBe(1);
    expect(page.panel.isOpen()).toBe(true);

    page.cleanup();
  });

  it('closes the panel once the round agreed', async () => {
    const page = build({ finished: true });
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    document.querySelector<HTMLElement>('[data-action="finish"]')?.click();

    expect(page.panel.isOpen()).toBe(false);
    expect(document.querySelector('.vg-dp')).toBeNull();

    page.cleanup();
  });

  it('is the only thing that ends a round — closing does not', async () => {
    const page = build({ finished: true });
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    page.panel.close();

    expect(page.finishes()).toBe(0);
    expect(page.shownAgent()).toBe(LEGIT);

    page.cleanup();
  });
});

describe('Open report reaches the order', () => {
  it('opens the panel for the order the card is showing', async () => {
    const page = build();
    page.flow.select(LEGIT);
    page.flow.openReport(LEGIT);
    await flush();

    expect(page.opened).toEqual([ORDER]);
    expect(page.panel.isOpen()).toBe(true);

    page.cleanup();
  });
});
