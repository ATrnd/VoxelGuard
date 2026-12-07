/**
 * Open report: the one way the delivery panel ever opens.
 *
 * @vitest-environment happy-dom
 *
 * The brief's decision 1 is the whole of this: delivery never pops a panel over
 * the scene. So the button has to appear exactly when the report has arrived
 * and never before, the press has to reach the order once, and it must cost
 * nothing — the payment and delivery ports here throw if they are touched,
 * which is the assertion rather than a comment about one.
 */

import { describe, expect, it, vi } from 'vitest';

import {
  EUDEMO_DECIMALS,
  MARKET_DATA_REPORT_PRICE,
  toAgentId,
  toOrderRef,
  toRegistryTokenId,
  type AgentId,
  type OrderRef,
  type VerificationResult,
} from '../game/index';

import { createAgentCard } from './agent-card';
import { createCardFlow, type CardFlowPorts } from './agent-card-flow';
import type { CardPayment } from './agent-card-payment';
import { cardViewModel, OPEN_REPORT_LABEL, type CardPhase } from './agent-card-view';

const LEGIT = toAgentId('legit');
const ORDER = toOrderRef('ord-7');

const PASSED: VerificationResult = Object.freeze({
  outcome: 'passed',
  role: 'legit',
  tokenId: toRegistryTokenId('1309'),
  checks: [],
  issues: [],
});

function model(phase: CardPhase) {
  return cardViewModel({
    slot: 0,
    claimed: true,
    offer: MARKET_DATA_REPORT_PRICE,
    decimals: EUDEMO_DECIMALS,
    phase,
    result: PASSED,
    transaction: null,
  });
}

function buttonLabels(phase: CardPhase): readonly string[] {
  return model(phase).buttons.map((button) => button.label);
}

describe('the button appears when the report does, and not before', () => {
  it('is offered on the delivered card', () => {
    expect(buttonLabels('paid-delivered')).toContain(OPEN_REPORT_LABEL);
  });

  it('is not offered while the report is still on its way', () => {
    expect(buttonLabels('paid-delivering')).not.toContain(OPEN_REPORT_LABEL);
  });

  it('is not offered when the delivery failed', () => {
    expect(buttonLabels('paid-delivery-failed')).not.toContain(OPEN_REPORT_LABEL);
  });

  it('is offered in no other state at all', () => {
    const phases: readonly CardPhase[] = [
      'arrived',
      'checking',
      'answered',
      'refused',
      'paying',
      'payment-pending',
      'payment-unsure',
      'payment-failed',
      'paid-delivering',
      'paid-delivery-failed',
    ];

    for (const phase of phases) {
      expect(buttonLabels(phase)).not.toContain(OPEN_REPORT_LABEL);
    }
  });

  it('is the delivered card`s primary control, beside Send away', () => {
    const buttons = model('paid-delivered').buttons;

    expect(buttons.map((button) => button.kind)).toEqual(['open-report', 'send-away']);
    expect(buttons[0]?.primary).toBe(true);
    expect(buttons[0]?.enabled).toBe(true);
  });
});

describe('pressing it', () => {
  /**
   * A flow over ports that throw if money or a delivery is touched. Opening a
   * report is a read of something already bought.
   */
  function flowFor(phase: CardPhase) {
    const opened: OrderRef[] = [];
    const payment: CardPayment = { phase, transaction: null, reason: null, order: ORDER };

    const ports: CardFlowPorts = {
      now: () => 0,
      later: () => (): void => undefined,
      canSelect: () => true,
      pick: () => undefined,
      findingFor: () => PASSED,
      verify: () => null,
      sendAway: () => undefined,
      paymentFor: () => payment,
      pay: () => {
        throw new Error('opening a report must never pay');
      },
      checkPayment: () => {
        throw new Error('opening a report must never ask about a payment');
      },
      retryDelivery: () => {
        throw new Error('opening a report must never ask for a delivery');
      },
      openReport: (order) => {
        opened.push(order);
      },
      show: () => undefined,
      hide: () => undefined,
      setVerdict: () => undefined,
      setSelected: () => undefined,
    };

    return { flow: createCardFlow(ports), opened };
  }

  it('reaches that order once, and pays for nothing', () => {
    const { flow, opened } = flowFor('paid-delivered');

    flow.select(LEGIT);
    flow.openReport(LEGIT);

    expect(opened).toEqual([ORDER]);
  });

  it('reports it once per press', () => {
    const { flow, opened } = flowFor('paid-delivered');

    flow.select(LEGIT);
    flow.openReport(LEGIT);
    flow.openReport(LEGIT);

    expect(opened).toEqual([ORDER, ORDER]);
  });

  /**
   * The phase is checked rather than trusted, exactly as `retryDelivery`
   * checks its own: a press on a card whose delivery has since failed must not
   * open a panel over a report that is not there.
   */
  it('does nothing when the report has not arrived', () => {
    const { flow, opened } = flowFor('paid-delivering');

    flow.select(LEGIT);
    flow.openReport(LEGIT);

    expect(opened).toEqual([]);
  });

  it('does nothing when the delivery failed', () => {
    const { flow, opened } = flowFor('paid-delivery-failed');

    flow.select(LEGIT);
    flow.openReport(LEGIT);

    expect(opened).toEqual([]);
  });

  it('does nothing for an agent with no payment at all', () => {
    const opened: OrderRef[] = [];
    const flow = createCardFlow({
      now: () => 0,
      later: () => (): void => undefined,
      canSelect: () => true,
      pick: () => undefined,
      findingFor: () => PASSED,
      verify: () => null,
      sendAway: () => undefined,
      paymentFor: () => null,
      pay: () => null,
      checkPayment: () => undefined,
      retryDelivery: () => undefined,
      openReport: (order: OrderRef) => opened.push(order),
      show: () => undefined,
      hide: () => undefined,
      setVerdict: () => undefined,
      setSelected: () => undefined,
    });

    flow.select(LEGIT);
    flow.openReport(LEGIT);

    expect(opened).toEqual([]);
  });
});

describe('the card reports the press', () => {
  it('calls onOpenReport with that agent, and nothing else', () => {
    const host = document.createElement('div');
    document.body.append(host);

    const onOpenReport = vi.fn();
    const onSendAway = vi.fn();
    const onPay = vi.fn();
    const card = createAgentCard({ host, onOpenReport, onSendAway, onPay });

    card.showFor(LEGIT, model('paid-delivered'));
    card
      .element()
      .querySelector<HTMLButtonElement>('.vg-ac__button[data-kind="open-report"]')
      ?.click();

    expect(onOpenReport.mock.calls).toEqual([[LEGIT]]);
    expect(onSendAway).not.toHaveBeenCalled();
    expect(onPay).not.toHaveBeenCalled();

    card.dispose();
    host.remove();
  });

  it('reads Open report', () => {
    const host = document.createElement('div');
    document.body.append(host);

    const card = createAgentCard({ host });
    card.showFor(LEGIT, model('paid-delivered'));

    expect(
      card.element().querySelector('.vg-ac__button[data-kind="open-report"]')?.textContent,
    ).toBe(OPEN_REPORT_LABEL);

    card.dispose();
    host.remove();
  });
});

/**
 * Hide and send away keep their own rule. A card that offers Open report also
 * offers Send away, because a delivered payment is not money in flight.
 */
describe('it changes nothing about Send away', () => {
  it('is offered beside it on the delivered card', () => {
    expect(buttonLabels('paid-delivered')).toContain('Send away');
  });

  it('is still withheld while a payment is unresolved', () => {
    for (const phase of ['paying', 'payment-pending', 'payment-unsure'] as const) {
      expect(buttonLabels(phase)).not.toContain('Send away');
    }
  });
});

/** The id the card shows is also what a delivered agent stays named by. */
describe('the delivered card keeps its verdict`s name', () => {
  it('still reads Agent #1309', () => {
    const titled: AgentId = LEGIT;
    void titled;

    expect(model('paid-delivered').title.text).toBe('Agent #1309');
  });
});
