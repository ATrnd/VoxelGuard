/**
 * The card as a thing on a page: what it renders, what it reports, and what it
 * refuses to do.
 *
 * @vitest-environment happy-dom
 *
 * The view model is tested on its own, so these are about the DOM and the
 * events — in particular the two that no pure test could reach: a press on a
 * button whose card has already gone, and focus left on a control that removed
 * itself. A stand-in and the real thing can disagree about what decides an
 * answer, so none of this replaces the by-hand round; what it settles is the
 * structure and the events, which a screenshot cannot judge at all.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  EUDEMO_DECIMALS,
  MARKET_DATA_REPORT_PRICE,
  toAgentId,
  toRegistryTokenId,
} from '../game/index';
import type { VerificationResult } from '../game/index';

import { createAgentCard, type AgentCard } from './agent-card';
import { cardViewModel, type CardInput, type CardPhase } from './agent-card-view';
import type { CardPlacement } from './agent-card-maths';

const LEGIT = toAgentId('agent-legit');
const VILLAIN = toAgentId('agent-villain');

const HEALTHY = [
  'on_chain_agent_found',
  'status_active',
  'has_agent_uri',
  'card_fetched',
  'hash_matches_on_chain',
  'badge_present',
  'badge_well_formed',
] as const;

const PASSED: VerificationResult = {
  outcome: 'passed',
  role: 'legit',
  tokenId: toRegistryTokenId('1309'),
  checks: HEALTHY.map((name) => ({ name, passed: true })),
  issues: [],
};

const CAUGHT: VerificationResult = {
  outcome: 'failed',
  role: 'villain',
  tokenId: toRegistryTokenId('1484'),
  checks: HEALTHY.map((name) => ({ name, passed: name !== 'hash_matches_on_chain' })),
  issues: [],
};

const UNAVAILABLE: VerificationResult = {
  outcome: 'unavailable',
  reason: 'the registry could not be reached',
};

function model(
  phase: CardPhase,
  result: VerificationResult | null = null,
  slot = 0,
  transaction: string | null = null,
) {
  const input: CardInput = {
    slot,
    claimed: true,
    offer: MARKET_DATA_REPORT_PRICE,
    decimals: EUDEMO_DECIMALS,
    phase,
    result,
    transaction,
  };
  return cardViewModel(input);
}

function placement(overrides: Partial<CardPlacement> = {}): CardPlacement {
  return { x: 100, y: 200, side: 'above', tailX: 150, pinned: false, ...overrides };
}

let card: AgentCard;
let host: HTMLElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});

afterEach(() => {
  card?.dispose();
  host.remove();
  vi.restoreAllMocks();
});

function text(): string {
  return card.element().textContent ?? '';
}

function buttons(): string[] {
  return [...card.element().querySelectorAll('.vg-ac__button')].map(
    (node) => node.textContent ?? '',
  );
}

describe('showing and hiding', () => {
  it('is not in the page until it is shown', () => {
    card = createAgentCard({ host });

    expect(card.isShown()).toBe(false);
    expect(host.querySelector('.vg-ac')).toBeNull();
  });

  it('shows a card for an agent, hidden until its first placement', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived'));

    expect(card.isShown()).toBe(true);
    expect(card.shownAgent()).toBe(LEGIT);
    expect(card.element().dataset['placed']).toBe('0');
    expect(card.element().dataset['shown']).toBe('1');
    // Nothing is written before a placement, so it cannot flash at 0, 0.
    expect(card.element().style.transform).toBe('');
  });

  it('is a dialog that is not modal, and does not take focus on open', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived'));

    expect(card.element().getAttribute('role')).toBe('dialog');
    expect(card.element().getAttribute('aria-modal')).toBe('false');
    expect(document.activeElement).not.toBe(card.element());
  });

  it('reports × as a hide, and the agent is untouched', () => {
    const onHidden = vi.fn();
    const onSendAway = vi.fn();
    card = createAgentCard({ host, onHidden, onSendAway });
    card.showFor(LEGIT, model('arrived'));

    card.element().querySelector<HTMLButtonElement>('.vg-ac__close')?.click();

    expect(onHidden).toHaveBeenCalledWith(LEGIT, 'close-button');
    expect(onSendAway).not.toHaveBeenCalled();
    expect(card.isShown()).toBe(false);
  });

  it('hides on Escape, and never sends the agent away', () => {
    const onHidden = vi.fn();
    const onSendAway = vi.fn();
    card = createAgentCard({ host, onHidden, onSendAway });
    card.showFor(LEGIT, model('arrived'));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(onHidden).toHaveBeenCalledWith(LEGIT, 'escape');
    expect(onSendAway).not.toHaveBeenCalled();
  });

  it('stops listening for Escape once hidden', () => {
    const onHidden = vi.fn();
    card = createAgentCard({ host, onHidden });
    card.showFor(LEGIT, model('arrived'));
    card.hide();
    onHidden.mockClear();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(onHidden).not.toHaveBeenCalled();
  });

  it('moves to another agent without fading again', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived', null, 0));
    card.follow(placement(), 16);
    expect(card.element().dataset['placed']).toBe('1');

    card.showFor(VILLAIN, model('arrived', null, 2));

    expect(card.shownAgent()).toBe(VILLAIN);
    // Still shown throughout, so no new entrance; and unplaced, so the jump to
    // the other robot is a snap rather than a glide across the floor.
    expect(card.element().dataset['shown']).toBe('1');
    expect(card.element().dataset['placed']).toBe('0');
    expect(text()).toContain('right');
  });

  it('is one element however many agents it has shown', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived'));
    card.showFor(VILLAIN, model('arrived'));

    expect(host.querySelectorAll('.vg-ac')).toHaveLength(1);
  });
});

describe('what it renders', () => {
  it('shows an arrived agent with no id, no name and no claim', () => {
    card = createAgentCard({ host });
    card.showFor(VILLAIN, model('arrived', null, 1));

    expect(text()).toContain('Agent');
    expect(text()).toContain('centre');
    expect(text()).toContain('0.25 EUDemo');
    expect(text()).toContain('UNVERIFIED');
    expect(text()).not.toContain('1484');
    expect(card.element().querySelector('.vg-ac__chip')?.getAttribute('data-chip')).toBe('silver');
    expect(buttons()).toEqual(['Verify', 'Send away']);
  });

  it('shows a passed agent by the id the registry named', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('answered', PASSED));

    expect(text()).toContain('Agent #1309');
    expect(text()).toContain('Listed in the Agent Registry');
    expect(text()).toContain('VERIFIED');
    expect(text()).toContain('7 of 7 checks passed');
    expect(card.element().querySelector('.vg-ac__chip')?.getAttribute('data-chip')).toBe('gold');
    expect(buttons()).toEqual(['Pay 0.25 EUDemo', 'Send away']);
  });

  it('titles a caught impostor, and says what it claimed to be', () => {
    card = createAgentCard({ host });
    card.showFor(VILLAIN, model('answered', CAUGHT));

    const title = card.element().querySelector('.vg-ac__title');

    expect(title?.textContent).toBe('Impostor');
    expect(title?.getAttribute('data-kind')).toBe('impostor');
    expect(card.element().querySelector('.vg-ac__sub')?.textContent).toBe('Claims to be #1484');
    expect(text()).toContain("Its Agent Card doesn't match its record on the chain.");
    expect(card.element().dataset['failed']).toBe('1');
  });

  it('shows a disabled Pay with the reason it is blocked', () => {
    card = createAgentCard({ host });
    card.showFor(VILLAIN, model('answered', CAUGHT));

    const pay = card.element().querySelector<HTMLButtonElement>('[data-kind="pay"]');

    expect(pay?.disabled).toBe(true);
    expect(pay?.title).toBe('Payment needs a passed verification');
    expect(text()).toContain('payment blocked');
  });

  it('renders the four rows with an icon and a state each', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('answered', PASSED));

    const rows = [...card.element().querySelectorAll('.vg-ac__row')];

    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.getAttribute('data-state')).toBe('passed');
      expect(row.querySelector('svg')).not.toBeNull();
      // The state in words, for a screen reader.
      expect(row.textContent).toContain('passed');
    }
  });

  it('prints "not checked" on a row nothing reached', () => {
    card = createAgentCard({ host });
    const stranger = cardViewModel({
      slot: 2,
      claimed: false,
      offer: MARKET_DATA_REPORT_PRICE,
      decimals: EUDEMO_DECIMALS,
      phase: 'answered',
      result: {
        outcome: 'failed',
        role: 'stranger',
        tokenId: null,
        checks: [{ name: 'on_chain_agent_found', passed: false }],
        issues: [],
      },
    });
    card.showFor(toAgentId('agent-stranger'), stranger);

    expect(text()).toContain('Unknown agent');
    expect(text()).toContain('not in the Agent Registry');
    expect(text()).toContain('not checked');
  });

  it('offers nothing at all while checking', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('checking'));

    expect(buttons()).toEqual([]);
    expect(card.element().querySelector('.vg-ac__row')?.getAttribute('data-state')).toBe(
      'checking',
    );
  });

  it('keeps the silver chip and reveals nothing when a check could not run', () => {
    card = createAgentCard({ host });
    card.showFor(VILLAIN, model('answered', UNAVAILABLE));

    expect(text()).toContain('CHECK UNAVAILABLE');
    expect(card.element().querySelector('.vg-ac__chip')?.getAttribute('data-chip')).toBe('silver');
    expect(text()).not.toContain('1484');
    expect(buttons()).toEqual(['Try again', 'Send away']);
  });

  it('announces a failure reason once, not again on a redraw', () => {
    card = createAgentCard({ host });
    card.showFor(VILLAIN, model('answered', CAUGHT));

    expect(card.element().querySelector('.vg-ac__reason')?.getAttribute('role')).toBe('alert');

    // The same reason, redrawn: announcing it twice would read it out again.
    card.update(VILLAIN, model('refused', CAUGHT));

    expect(card.element().querySelector('.vg-ac__reason')?.getAttribute('role')).toBeNull();
    expect(text()).toContain('REFUSED');
  });

  it('opens the payment link in a new tab, without granting it this page', () => {
    const tx = '53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7';
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('paid-delivered', PASSED, 0, tx));

    const link = card.element().querySelector('.vg-ac__link');
    expect(link?.textContent).toBe('View payment ↗');
    expect(link?.getAttribute('href')).toBe(`https://ccdexplorer.io/testnet/transaction/${tx}`);
    expect(link?.getAttribute('target')).toBe('_blank');
    // Without this the explorer can reach back through `window.opener`.
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('renders no link at all when there is no transaction to show', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('payment-failed', PASSED, 0, null));

    expect(card.element().querySelector('.vg-ac__link')).toBeNull();
  });

  it('shows the blinking dot while something is under way, and not after', () => {
    const tx = '53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7';
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('paid-delivering', PASSED, 0, tx));

    const dot = card.element().querySelector('.vg-ac__dot');
    expect(dot).not.toBeNull();
    // Decoration: the line beside it already says what is happening.
    expect(dot?.getAttribute('aria-hidden')).toBe('true');

    card.update(LEGIT, model('paid-delivered', PASSED, 0, tx));
    expect(card.element().querySelector('.vg-ac__dot')).toBeNull();
  });

  it('names itself by its position before a verdict and by its agent after', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived', null, 0));
    expect(card.element().getAttribute('aria-label')).toBe('Agent, left');

    card.update(LEGIT, model('answered', PASSED, 0));
    expect(card.element().getAttribute('aria-label')).toBe('Agent #1309');
    expect(card.element().querySelector('.vg-ac__title')?.getAttribute('data-kind')).toBe('named');
  });
});

describe('the payment states it is built ready for', () => {
  it.each([
    ['paying', 'PAYING', ['Paying…']],
    ['payment-pending', 'PAYMENT PENDING', ['Check again']],
    ['payment-unsure', 'PAYMENT PENDING', ['Check again']],
    ['paid-delivering', 'PAID', ['Send away']],
    ['paid-delivered', 'PAID', ['Open report', 'Send away']],
    ['paid-delivery-failed', 'PAID', ['Try again', 'Send away']],
  ] as const)('renders %s', (phase, pillText, expected) => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model(phase, PASSED));

    expect(text()).toContain(pillText);
    expect(buttons()).toEqual(expected);
  });

  it('renders a payment failure with its error said once', () => {
    card = createAgentCard({ host });
    card.showFor(
      LEGIT,
      cardViewModel({
        slot: 0,
        claimed: true,
        offer: MARKET_DATA_REPORT_PRICE,
        decimals: EUDEMO_DECIMALS,
        phase: 'payment-failed',
        result: PASSED,
        paymentError: 'the chain rejected it.',
      }),
    );

    expect(text()).toContain('Payment failed: the chain rejected it. You can try again.');
    expect(text()).not.toContain('it.. You');
    expect(buttons()).toEqual(['Retry · 0.25 EUDemo', 'Send away']);
  });
});

describe('what it reports', () => {
  it('reports Verify once per press', () => {
    const onVerify = vi.fn();
    card = createAgentCard({ host, onVerify });
    card.showFor(LEGIT, model('arrived'));

    card.element().querySelector<HTMLButtonElement>('[data-kind="verify"]')?.click();

    expect(onVerify).toHaveBeenCalledExactlyOnceWith(LEGIT);
  });

  it('reports a pay request once, even on a double press', () => {
    const onPay = vi.fn();
    card = createAgentCard({ host, onPay });
    card.showFor(LEGIT, model('answered', PASSED));

    const pay = card.element().querySelector<HTMLButtonElement>('[data-kind="pay"]');
    // The shape `service-window` found: the listener still runs for a node
    // whose card has gone, and a second press would be a second paid order.
    pay?.click();
    card.hide();
    pay?.click();

    expect(onPay).toHaveBeenCalledExactlyOnceWith(LEGIT);
  });

  it('reports nothing from a disabled Pay', () => {
    const onPay = vi.fn();
    card = createAgentCard({ host, onPay });
    card.showFor(VILLAIN, model('answered', CAUGHT));

    card.element().querySelector<HTMLButtonElement>('[data-kind="pay"]')?.click();

    expect(onPay).not.toHaveBeenCalled();
  });

  it('reports Send away once, for the agent shown', () => {
    const onSendAway = vi.fn();
    card = createAgentCard({ host, onSendAway });
    card.showFor(VILLAIN, model('answered', CAUGHT));

    card.element().querySelector<HTMLButtonElement>('[data-kind="send-away"]')?.click();

    expect(onSendAway).toHaveBeenCalledExactlyOnceWith(VILLAIN);
  });

  it('reports Try again and Check again as their own actions', () => {
    const onTryAgain = vi.fn();
    const onCheckAgain = vi.fn();
    card = createAgentCard({ host, onTryAgain, onCheckAgain });

    card.showFor(LEGIT, model('answered', UNAVAILABLE));
    card.element().querySelector<HTMLButtonElement>('[data-kind="try-again"]')?.click();

    card.showFor(LEGIT, model('payment-pending', PASSED));
    card.element().querySelector<HTMLButtonElement>('[data-kind="check-again"]')?.click();

    expect(onTryAgain).toHaveBeenCalledExactlyOnceWith(LEGIT);
    expect(onCheckAgain).toHaveBeenCalledExactlyOnceWith(LEGIT);
  });
});

describe('the keyboard', () => {
  it('puts × before the action buttons in the document', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('answered', PASSED));

    const focusable = [
      ...card
        .element()
        .querySelectorAll<HTMLElement>('.vg-ac__close, .vg-ac__button:not(:disabled)'),
    ];

    expect(focusable[0]?.className).toContain('vg-ac__close');
    expect(focusable.slice(1).map((node) => node.textContent)).toEqual([
      'Pay 0.25 EUDemo',
      'Send away',
    ]);
  });

  it('leaves a disabled button out of the ring', () => {
    card = createAgentCard({ host });
    card.showFor(VILLAIN, model('answered', CAUGHT));

    const reachable = [
      ...card.element().querySelectorAll<HTMLElement>('.vg-ac__button:not(:disabled)'),
    ];

    expect(reachable.map((node) => node.textContent)).toEqual(['Send away']);
  });

  it('moves focus to the card when the focused button removes itself', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived'));

    const verify = card.element().querySelector<HTMLButtonElement>('[data-kind="verify"]');
    verify?.focus();
    expect(document.activeElement).toBe(verify);

    // Verify disappears through its own action: checking offers no buttons.
    card.update(LEGIT, model('checking'));

    expect(document.activeElement).toBe(card.element());
    expect(document.activeElement).not.toBe(document.body);
  });

  it('keeps focus on a button that survives a redraw', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('answered', PASSED));

    const sendAway = card.element().querySelector<HTMLButtonElement>('[data-kind="send-away"]');
    sendAway?.focus();

    card.update(LEGIT, model('refused', PASSED));

    expect(document.activeElement).toBe(card.element().querySelector('[data-kind="send-away"]'));
  });
});

describe('following its robot', () => {
  it('writes a transform to one decimal, with the side and the tail', () => {
    card = createAgentCard({ host, reducedMotion: true });
    card.showFor(LEGIT, model('arrived'));

    card.follow(placement({ x: 100.26, y: 200.74 }), 16);

    expect(card.element().style.transform).toBe('translate3d(100.3px, 200.7px, 0)');
    expect(card.element().dataset['side']).toBe('above');
    expect(card.element().dataset['tail']).toBe('1');
    expect(card.element().dataset['placed']).toBe('1');
  });

  it('marks no tail when the placement has none', () => {
    card = createAgentCard({ host, reducedMotion: true });
    card.showFor(LEGIT, model('arrived'));

    card.follow(placement({ tailX: null }), 16);

    expect(card.element().dataset['tail']).toBe('0');
  });

  it('hides rather than parking anywhere when there is no anchor', () => {
    card = createAgentCard({ host, reducedMotion: true });
    card.showFor(LEGIT, model('arrived'));
    card.follow(placement(), 16);
    expect(card.element().dataset['placed']).toBe('1');

    card.follow(null, 16);

    expect(card.element().dataset['placed']).toBe('0');
    expect(card.isShown()).toBe(true);
  });

  it('writes nothing at all before the card is shown', () => {
    card = createAgentCard({ host, reducedMotion: true });

    card.follow(placement(), 16);

    expect(card.element().style.transform).toBe('');
  });

  it('snaps to the first placement rather than easing in from nowhere', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived'));

    card.follow(placement({ x: 500, y: 300 }), 16);

    expect(card.element().style.transform).toBe('translate3d(500.0px, 300.0px, 0)');
  });

  it('eases a small move rather than jumping', () => {
    card = createAgentCard({ host });
    card.showFor(LEGIT, model('arrived'));
    card.follow(placement({ x: 100, y: 200 }), 16);

    card.follow(placement({ x: 150, y: 200 }), 16.67);

    // A quarter of the 50 px gap, so 112.5 — eased, not arrived.
    expect(card.element().style.transform).toBe('translate3d(112.5px, 200.0px, 0)');
  });

  it('snaps when reduced motion is asked for', () => {
    card = createAgentCard({ host, reducedMotion: true });
    card.showFor(LEGIT, model('arrived'));
    card.follow(placement({ x: 100, y: 200 }), 16);

    card.follow(placement({ x: 150, y: 200 }), 16.67);

    expect(card.element().style.transform).toBe('translate3d(150.0px, 200.0px, 0)');
  });
});

describe('disposing of it', () => {
  it('takes it out of the page and stops listening', () => {
    const onHidden = vi.fn();
    card = createAgentCard({ host, onHidden });
    card.showFor(LEGIT, model('arrived'));

    card.dispose();
    onHidden.mockClear();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(host.querySelector('.vg-ac')).toBeNull();
    expect(onHidden).not.toHaveBeenCalled();
  });
});
