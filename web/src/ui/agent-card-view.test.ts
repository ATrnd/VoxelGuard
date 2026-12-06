/**
 * The whole of the brief's state table, and the sameness it promises.
 *
 * The sameness test is the one that matters most: it is the only check that
 * the card cannot be read to tell who is who before anybody has verified
 * anything. It compares two agents' whole models rather than a list of fields,
 * so a field added later is covered without this file being touched.
 */

import { describe, expect, it } from 'vitest';

import { EUDEMO_DECIMALS, MARKET_DATA_REPORT_PRICE, toRegistryTokenId } from '../game/index';
import type { Price, VerificationResult } from '../game/index';

import {
  cardViewModel,
  formatOffer,
  IMPOSTOR_TITLE,
  NEUTRAL_TITLE,
  PAID_LINE,
  PAYMENT_BLOCKED,
  PAYMENT_BLOCKED_TOOLTIP,
  PASSED_SUB_LINE,
  PAYMENT_PENDING_LINE,
  paymentFailureReason,
  PAY_STEPS,
  positionWord,
  UNKNOWN_SUB_LINE,
  UNKNOWN_TITLE,
  VERIFY_HINT,
  type CardInput,
} from './agent-card-view';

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

const CLAIMED_NOTHING: VerificationResult = {
  outcome: 'failed',
  role: 'stranger',
  tokenId: null,
  checks: [{ name: 'on_chain_agent_found', passed: false }],
  issues: [],
};

const UNAVAILABLE: VerificationResult = {
  outcome: 'unavailable',
  reason: 'the registry could not be reached',
};

const VILLAIN_OFFER: Price = Object.freeze({ amount: '100000', asset: 'EUDemo' });

function input(overrides: Partial<CardInput> = {}): CardInput {
  return {
    slot: 1,
    claimed: true,
    offer: MARKET_DATA_REPORT_PRICE,
    decimals: EUDEMO_DECIMALS,
    phase: 'arrived',
    result: null,
    ...overrides,
  };
}

describe('the position word', () => {
  it.each([
    [0, 'left'],
    [1, 'centre'],
    [2, 'right'],
  ])('calls slot %s %s', (slot, word) => {
    expect(positionWord(slot)).toBe(word);
  });
});

describe('an offer, as a price', () => {
  it('shows two decimals at least, as the service window does', () => {
    expect(formatOffer({ amount: '100000', asset: 'EUDemo' }, EUDEMO_DECIMALS)).toBe('0.10 EUDemo');
    expect(formatOffer({ amount: '250000', asset: 'EUDemo' }, EUDEMO_DECIMALS)).toBe('0.25 EUDemo');
    expect(formatOffer({ amount: '1000000', asset: 'EUDemo' }, EUDEMO_DECIMALS)).toBe(
      '1.00 EUDemo',
    );
  });
});

describe('arrived', () => {
  const model = cardViewModel(input({ slot: 0 }));

  it('is unverified, silver, and says to verify first', () => {
    expect(model.pill).toEqual({ text: 'UNVERIFIED', tone: 'amber' });
    expect(model.chip).toBe('silver');
    expect(model.title).toEqual({ kind: 'neutral', text: NEUTRAL_TITLE });
    expect(model.subLine).toBe('left');
    expect(model.hint).toBe(VERIFY_HINT);
    expect(model.label).toBe('Offers');
  });

  it('names the service and the price, and nothing about the agent', () => {
    expect(model.facts).toEqual([
      { term: 'Service', value: 'Market data report' },
      { term: 'Price', value: '0.25 EUDemo' },
    ]);
    expect(model.rows).toBeNull();
    expect(model.reason).toBeNull();
  });

  it('offers Verify and Send away', () => {
    expect(model.buttons.map((button) => button.kind)).toEqual(['verify', 'send-away']);
    expect(model.buttons.every((button) => button.enabled)).toBe(true);
  });

  it('is named by its position, not by any agent', () => {
    expect(model.accessibleName).toBe('Agent, left');
  });
});

describe('checking', () => {
  const model = cardViewModel(input({ phase: 'checking' }));

  it('says it is checking, and reveals nothing', () => {
    expect(model.pill).toEqual({ text: 'CHECKING', tone: 'amber' });
    expect(model.chip).toBe('silver');
    expect(model.title).toEqual({ kind: 'neutral', text: NEUTRAL_TITLE });
    expect(model.rows).toEqual([{ label: "Checking the agent's record…", state: 'checking' }]);
  });

  it('offers nothing at all, Send away included', () => {
    expect(model.buttons).toEqual([]);
  });
});

describe('a check that could not be completed', () => {
  const model = cardViewModel(input({ phase: 'answered', result: UNAVAILABLE }));

  it('is its own state and never a verdict', () => {
    expect(model.pill).toEqual({ text: 'CHECK UNAVAILABLE', tone: 'muted' });
    expect(model.chip).toBe('silver');
    expect(model.reason).toBe(
      "We couldn't reach the chain to check this agent. Nothing was decided.",
    );
    expect(model.failedBorder).toBe(false);
  });

  it('reveals nothing about the agent', () => {
    expect(model.title).toEqual({ kind: 'neutral', text: NEUTRAL_TITLE });
    expect(model.subLine).toBe('centre');
    expect(model.rows).toBeNull();
    expect(model.tallyLine).toBeNull();
  });

  it('offers Try again and Send away', () => {
    expect(model.buttons.map((button) => button.kind)).toEqual(['try-again', 'send-away']);
  });
});

describe('passed', () => {
  const model = cardViewModel(input({ phase: 'answered', result: PASSED }));

  it('names the agent by the id the registry gave, and says it is listed', () => {
    expect(model.pill).toEqual({ text: 'VERIFIED', tone: 'green' });
    expect(model.chip).toBe('gold');
    expect(model.title).toEqual({ kind: 'named', text: 'Agent #1309' });
    expect(model.subLine).toBe('Listed in the Agent Registry');
    expect(model.accessibleName).toBe('Agent #1309');
  });

  it('shows the four rows passed, and the count over all seven checks', () => {
    expect(model.rows?.map((row) => row.state)).toEqual(['passed', 'passed', 'passed', 'passed']);
    expect(model.tallyLine).toBe('7 of 7 checks passed');
  });

  it('offers Pay at the agent’s own price, and Send away', () => {
    expect(model.buttons.map((button) => button.label)).toEqual(['Pay 0.25 EUDemo', 'Send away']);
    expect(model.buttons[0]).toMatchObject({ enabled: true, note: null });
  });

  it('keeps the neutral title when nobody was named, and still says it is listed', () => {
    const older = cardViewModel(input({ phase: 'answered', result: { ...PASSED, tokenId: null } }));

    expect(older.title).toEqual({ kind: 'neutral', text: NEUTRAL_TITLE });
    // The pass is still a fact about the agent even when no id came with it.
    expect(older.subLine).toBe(PASSED_SUB_LINE);
    expect(older.accessibleName).toBe(NEUTRAL_TITLE);
  });
});

describe('a caught impostor', () => {
  const model = cardViewModel(input({ phase: 'answered', result: CAUGHT }));

  it('is titled Impostor, and says what it claimed to be', () => {
    expect(model.pill).toEqual({ text: 'FAILED', tone: 'red' });
    expect(model.chip).toBe('red');
    expect(model.failedBorder).toBe(true);
    expect(model.title).toEqual({ kind: 'impostor', text: IMPOSTOR_TITLE });
    expect(model.subLine).toBe('Claims to be #1484');
    expect(model.accessibleName).toBe(IMPOSTOR_TITLE);
  });

  it('claims nothing in its sub line when even the claim was never confirmed', () => {
    // A claimed token the registry has no record of: an impostor by its claim,
    // with no confirmed id to name in the sub line.
    const unconfirmed = cardViewModel(
      input({
        phase: 'answered',
        result: {
          outcome: 'failed',
          role: 'stranger',
          tokenId: null,
          checks: [{ name: 'on_chain_agent_found', passed: false }],
          issues: [],
        },
      }),
    );

    expect(unconfirmed.title).toEqual({ kind: 'impostor', text: IMPOSTOR_TITLE });
    expect(unconfirmed.subLine).toBeNull();
  });

  it('gives the brief’s reason', () => {
    expect(model.reason).toBe("Its Agent Card doesn't match its record on the chain.");
  });

  it('shows Pay disabled, saying why', () => {
    const [pay] = model.buttons;

    expect(pay).toMatchObject({
      kind: 'pay',
      enabled: false,
      note: PAYMENT_BLOCKED,
      tooltip: PAYMENT_BLOCKED_TOOLTIP,
    });
    expect(model.buttons.map((button) => button.kind)).toEqual(['pay', 'send-away']);
  });
});

describe('an agent that claimed nothing', () => {
  const model = cardViewModel(
    input({ claimed: false, phase: 'answered', result: CLAIMED_NOTHING }),
  );

  it('is an unknown agent, in no registry', () => {
    expect(model.title).toEqual({ kind: 'unknown', text: UNKNOWN_TITLE });
    expect(model.subLine).toBe(UNKNOWN_SUB_LINE);
    expect(model.accessibleName).toBe(UNKNOWN_TITLE);
    expect(model.pill).toEqual({ text: 'FAILED', tone: 'red' });
    expect(model.reason).toBe("This agent isn't in the Agent Registry, so nobody vouches for it.");
  });

  it('shows its one failing row and three never reached', () => {
    expect(model.rows?.map((row) => row.state)).toEqual([
      'failed',
      'not-checked',
      'not-checked',
      'not-checked',
    ]);
  });
});

describe('refused', () => {
  it('changes the pill and nothing else', () => {
    const failed = cardViewModel(input({ phase: 'answered', result: CAUGHT }));
    const refused = cardViewModel(input({ phase: 'refused', result: CAUGHT }));

    expect(refused.pill).toEqual({ text: 'REFUSED', tone: 'red' });
    expect({ ...refused, pill: failed.pill }).toEqual(failed);
  });
});

describe('the payment states', () => {
  it('shows paying, with its step and no way out', () => {
    const model = cardViewModel(
      input({ phase: 'paying', result: PASSED, payStep: PAY_STEPS[1] ?? null }),
    );

    expect(model.pill).toEqual({ text: 'PAYING', tone: 'amber' });
    expect(model.payStepLine).toBe('Paying · signing…');
    expect(model.buttons.map((button) => button.kind)).toEqual(['paying']);
    expect(model.buttons[0]?.enabled).toBe(false);
  });

  it('shows a payment pending, with Check again', () => {
    const model = cardViewModel(input({ phase: 'payment-pending', result: PASSED }));

    expect(model.pill).toEqual({ text: 'PAYMENT PENDING', tone: 'amber' });
    expect(model.reason).toBe(PAYMENT_PENDING_LINE);
    expect(model.buttons.map((button) => button.kind)).toEqual(['check-again']);
  });

  it('keeps VERIFIED when only the payment failed', () => {
    const model = cardViewModel(
      input({ phase: 'payment-failed', result: PASSED, paymentError: 'the chain rejected it' }),
    );

    expect(model.pill).toEqual({ text: 'VERIFIED', tone: 'green' });
    expect(model.chip).toBe('gold');
    expect(model.reason).toBe('Payment failed: the chain rejected it. You can try again.');
    expect(model.buttons.map((button) => button.label)).toEqual([
      'Retry · 0.25 EUDemo',
      'Send away',
    ]);
  });

  it('shows paid, and only Send away', () => {
    const model = cardViewModel(input({ phase: 'paid', result: PASSED }));

    expect(model.pill).toEqual({ text: 'PAID', tone: 'green' });
    expect(model.doneLine).toBe(PAID_LINE);
    expect(model.buttons.map((button) => button.kind)).toEqual(['send-away']);
  });

  it('keeps the rows and the facts through every payment state', () => {
    for (const phase of ['paying', 'payment-pending', 'payment-failed', 'paid'] as const) {
      const model = cardViewModel(input({ phase, result: PASSED }));

      expect(model.rows, phase).not.toBeNull();
      expect(model.facts, phase).not.toBeNull();
    }
  });
});

describe('a payment error is said once', () => {
  it.each([
    ['the chain rejected it', 'Payment failed: the chain rejected it. You can try again.'],
    ['the chain rejected it.', 'Payment failed: the chain rejected it. You can try again.'],
    ['it went wrong...', 'Payment failed: it went wrong. You can try again.'],
    ['  padded.  ', 'Payment failed: padded. You can try again.'],
  ])('reads %s with one full stop', (error, expected) => {
    expect(paymentFailureReason(error)).toBe(expected);
  });
});

describe('Send away is offered exactly where the brief says', () => {
  it.each([
    ['arrived', input({ phase: 'arrived' }), true],
    ['checking', input({ phase: 'checking' }), false],
    ['unavailable', input({ phase: 'answered', result: UNAVAILABLE }), true],
    ['passed', input({ phase: 'answered', result: PASSED }), true],
    ['failed', input({ phase: 'answered', result: CAUGHT }), true],
    ['refused', input({ phase: 'refused', result: CAUGHT }), true],
    ['paying', input({ phase: 'paying', result: PASSED }), false],
    ['paid', input({ phase: 'paid', result: PASSED }), true],
  ])('%s', (_label, given, offered) => {
    const kinds = cardViewModel(given).buttons.map((button) => button.kind);

    expect(kinds.includes('send-away')).toBe(offered);
  });
});

describe('the sameness every agent’s card promises', () => {
  /** The three of them, as they really differ: slot, claim and offer. */
  const legit = input({ slot: 0, claimed: true, offer: MARKET_DATA_REPORT_PRICE });
  const villain = input({ slot: 1, claimed: true, offer: VILLAIN_OFFER });
  const stranger = input({ slot: 2, claimed: false, offer: MARKET_DATA_REPORT_PRICE });

  it.each(['arrived', 'checking'] as const)(
    'differs in nothing but the position word and the price, in %s',
    (phase) => {
      const models = [legit, villain, stranger].map((agent) => cardViewModel({ ...agent, phase }));

      // Levelled to one position and one price, the three are identical —
      // including the claim, which is public but must not be shown.
      const levelled = models.map((model) => ({
        ...model,
        subLine: 'LEVELLED',
        accessibleName: 'LEVELLED',
        facts: model.facts?.map((fact) => ({ ...fact, value: 'LEVELLED' })) ?? null,
      }));

      expect(levelled[1]).toEqual(levelled[0]);
      expect(levelled[2]).toEqual(levelled[0]);
    },
  );

  it('has nowhere to put a name, an id or a claim before a verdict', () => {
    const model = cardViewModel({ ...villain, phase: 'arrived' });
    const written = JSON.stringify(model);

    expect(model.title).toEqual({ kind: 'neutral', text: NEUTRAL_TITLE });
    expect(written).not.toContain('1484');
    expect(written).not.toContain('1309');
    expect(written).not.toContain('claimed');
    expect(written).not.toContain(IMPOSTOR_TITLE);
    expect(written).not.toContain(UNKNOWN_TITLE);
  });

  it('tells the three apart only once each has been verified', () => {
    const verified = cardViewModel({ ...legit, phase: 'answered', result: PASSED });
    const caught = cardViewModel({ ...villain, phase: 'answered', result: CAUGHT });
    const unknown = cardViewModel({ ...stranger, phase: 'answered', result: CLAIMED_NOTHING });

    expect(verified.title.kind).toBe('named');
    expect(caught.title.kind).toBe('impostor');
    expect(unknown.title.kind).toBe('unknown');
  });
});
