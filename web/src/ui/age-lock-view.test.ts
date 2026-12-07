/**
 * Every state of the age lock, and every answer that can produce one.
 *
 * DOM-free: this is the decision layer, and the point of having it is that the
 * whole of decision 5 can be put to it without a browser, a wallet or a server.
 */

import { describe, expect, it } from 'vitest';

import { INSTALL_URL, MESSAGES, STEP_LINES, TEXTS } from './age-lock-maths';
import { ageLockView, type AgeLockSnapshot, type AgeLockView } from './age-lock-view';
import { shortenTransaction } from './delivery-panel-maths';
import { explorerTransactionUrl } from './explorer-link';
import type { AgeAnswer, AgeStopCause, AgeWait } from '../shared/index';

const TRANSACTION = 'd1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad';

function view(over: Partial<AgeLockSnapshot> = {}): AgeLockView {
  return ageLockView({
    expanded: true,
    connected: false,
    gateUnlocked: true,
    answer: { answer: 'idle', libraryReady: true },
    ...over,
  });
}

function kinds(shown: AgeLockView): readonly string[] {
  return shown.buttons.map((one) => one.kind);
}

const WAITS: readonly AgeWait[] = ['preparing', 'connecting', 'recording', 'wallet', 'checking'];

/** Every cause, so a new one fails this file rather than slipping through. */
const CAUSES: readonly AgeStopCause[] = [
  'cancelled',
  'library',
  'wallet-absent',
  'wallet-too-old',
  'connect-declined',
  'connect-no-answer',
  'prompt-open',
  'proof-declined',
  'proof-no-answer',
  'begin-refused',
  'begin-unreachable',
  'judge-unreadable',
  'judge-unreachable',
];

/** The answers that are somebody or something being unable, not a refusal. */
const OUTAGES: readonly AgeStopCause[] = [
  'library',
  'begin-refused',
  'begin-unreachable',
  'judge-unreadable',
  'judge-unreachable',
];

/** The answers that are a wallet or a player saying no. */
const REFUSALS: readonly AgeStopCause[] = [
  'connect-declined',
  'connect-no-answer',
  'proof-declined',
  'proof-no-answer',
];

describe("the six states of the brief's table", () => {
  it('is locked until the player opens it, whatever the flow says', () => {
    for (const answer of [
      { answer: 'idle', libraryReady: true } as AgeAnswer,
      { answer: 'waiting', wait: 'recording' } as AgeAnswer,
      { answer: 'passed', transaction: TRANSACTION } as AgeAnswer,
    ]) {
      const shown = view({ expanded: false, answer });
      expect(shown.state).toBe('locked');
      expect(shown.body).toBe(TEXTS.lockedBody);
      expect(shown.pill).toEqual({ label: '18+', tone: 'amber' });
      expect(kinds(shown)).toEqual(['prove']);
    }
  });

  it('explains, and offers Connect wallet when the wallet is not connected', () => {
    const shown = view({ connected: false });
    expect(shown.state).toBe('explaining');
    expect(shown.body).toBe(TEXTS.explanation);
    expect(kinds(shown)).toEqual(['connect', 'not-now']);
    expect(shown.dot).toBe(false);
  });

  it('explains, and offers Prove when it is connected already', () => {
    const shown = view({ connected: true });
    expect(shown.state).toBe('explaining');
    expect(kinds(shown)).toEqual(['prove', 'not-now']);
  });

  it('is its own state while the wallet is being connected, with no buttons', () => {
    const shown = view({ answer: { answer: 'waiting', wait: 'connecting' } });
    expect(shown.state).toBe('connecting');
    expect(shown.body).toBe(TEXTS.connectingBody);
    expect(shown.dot).toBe(true);
    expect(shown.buttons).toEqual([]);
  });

  it('shows each of the other four waits as proving, with the dot and no buttons', () => {
    for (const wait of WAITS.filter((one) => one !== 'connecting')) {
      const shown = view({ answer: { answer: 'waiting', wait } });
      expect(shown.state, wait).toBe('proving');
      expect(shown.body, wait).toBe(STEP_LINES[wait]);
      expect(shown.dot, wait).toBe(true);
      expect(shown.buttons, wait).toEqual([]);
    }
  });

  it('unlocks on a pass, with the pill, the line, the link and Coming soon', () => {
    const shown = view({ answer: { answer: 'passed', transaction: TRANSACTION } });
    expect(shown.state).toBe('unlocked');
    expect(shown.pill).toEqual({ label: TEXTS.unlockedPill, tone: 'green' });
    expect(shown.body).toBe(TEXTS.unlockedBody);
    expect(shown.comingSoon).toBe(TEXTS.comingSoon);
    expect(shown.buttons).toEqual([]);
    expect(shown.record).toEqual({
      shortened: shortenTransaction(TRANSACTION),
      href: explorerTransactionUrl(TRANSACTION),
      label: TEXTS.viewRecordLabel,
    });
  });

  it('shows a message with its own sentence and a way on', () => {
    const shown = view({ answer: { answer: 'unavailable' } });
    expect(shown.state).toBe('message');
    expect(shown.body).toBe(MESSAGES.unavailable);
    expect(kinds(shown)).toEqual(['try-again', 'not-now']);
  });

  it('never shows an empty body, in any state', () => {
    const every: AgeAnswer[] = [
      { answer: 'idle', libraryReady: true },
      { answer: 'idle', libraryReady: false },
      ...WAITS.map((wait): AgeAnswer => ({ answer: 'waiting', wait })),
      { answer: 'passed', transaction: TRANSACTION },
      { answer: 'passed', transaction: null },
      { answer: 'failed' },
      { answer: 'unavailable' },
      ...CAUSES.map((cause): AgeAnswer => ({ answer: 'stopped', cause })),
    ];
    for (const answer of every) {
      for (const expanded of [true, false]) {
        const shown = view({ answer, expanded });
        expect(shown.body.trim(), JSON.stringify(answer)).not.toBe('');
      }
    }
  });

  it('shows at most one primary button, so nothing competes', () => {
    for (const answer of [
      { answer: 'idle', libraryReady: true } as AgeAnswer,
      { answer: 'unavailable' } as AgeAnswer,
      { answer: 'failed' } as AgeAnswer,
      { answer: 'passed', transaction: TRANSACTION } as AgeAnswer,
    ]) {
      const shown = view({ answer });
      expect(shown.buttons.filter((one) => one.primary).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('the link to the request anchor', () => {
  it('is built from the whole hash and shown shortened', () => {
    const shown = view({ answer: { answer: 'passed', transaction: TRANSACTION } });
    expect(shown.record?.href).toContain(TRANSACTION);
    expect(shown.record?.shortened).toBe('d1cc70…51ad');
    expect(shown.record?.shortened.length).toBeLessThan(TRANSACTION.length);
  });

  it("is the one explorer helper's address and names no host of its own", () => {
    const shown = view({ answer: { answer: 'passed', transaction: TRANSACTION } });
    expect(shown.record?.href).toBe(explorerTransactionUrl(TRANSACTION));
  });

  it('hides its line rather than linking to nothing', () => {
    for (const transaction of [null, '', 'not-a-hash', `${TRANSACTION}/extra`]) {
      const shown = view({ answer: { answer: 'passed', transaction } });
      expect(shown.state, String(transaction)).toBe('unlocked');
      expect(shown.record, String(transaction)).toBeNull();
    }
  });

  it('shows the record hash nowhere, because a player cannot check one', () => {
    const shown = view({ answer: { answer: 'passed', transaction: TRANSACTION } });
    expect(JSON.stringify(shown)).not.toContain('b'.repeat(64));
  });
});

describe('every stop maps to exactly one message', () => {
  it.each(CAUSES.map((cause) => ({ cause })))('maps $cause', ({ cause }) => {
    const shown = view({ answer: { answer: 'stopped', cause } });
    if (cause === 'cancelled') {
      // The card offers no Cancel, so this is unreachable from it; collapsing
      // to locked invents no sentence for a control that is not there.
      expect(shown.state).toBe('locked');
      return;
    }
    expect(shown.state).toBe('message');
    expect(Object.values(MESSAGES)).toContain(shown.body);
  });

  it("says install, and links Concordium's own page, only for no extension", () => {
    const absent = view({ answer: { answer: 'stopped', cause: 'wallet-absent' } });
    expect(absent.body).toBe(MESSAGES.absent);
    expect(absent.install?.href).toBe(INSTALL_URL);

    for (const cause of CAUSES.filter((one) => one !== 'wallet-absent')) {
      expect(view({ answer: { answer: 'stopped', cause } }).install, cause).toBeNull();
    }
  });

  it('says update for an extension that cannot answer', () => {
    expect(view({ answer: { answer: 'stopped', cause: 'wallet-too-old' } }).body).toBe(
      MESSAGES.tooOld,
    );
  });

  it('says to close the open window, with the remedy', () => {
    expect(view({ answer: { answer: 'stopped', cause: 'prompt-open' } }).body).toBe(
      MESSAGES.promptOpen,
    );
  });

  it('says the wallet did not connect for both ways of not connecting', () => {
    for (const cause of ['connect-declined', 'connect-no-answer'] as const) {
      expect(view({ answer: { answer: 'stopped', cause } }).body, cause).toBe(
        MESSAGES.notConnected,
      );
    }
  });

  it('says no proof was shared for both ways of not getting one', () => {
    for (const cause of ['proof-declined', 'proof-no-answer'] as const) {
      expect(view({ answer: { answer: 'stopped', cause } }).body, cause).toBe(MESSAGES.noProof);
    }
  });
});

describe('an outage is never a refusal, and nothing is ever a failure', () => {
  it('lands every outage on the sentence that says nothing was decided', () => {
    for (const cause of OUTAGES) {
      expect(view({ answer: { answer: 'stopped', cause } }).body, cause).toBe(MESSAGES.unavailable);
    }
    expect(view({ answer: { answer: 'unavailable' } }).body).toBe(MESSAGES.unavailable);
  });

  it('lands no refusal on that sentence', () => {
    for (const cause of REFUSALS) {
      expect(view({ answer: { answer: 'stopped', cause } }).body, cause).not.toBe(
        MESSAGES.unavailable,
      );
    }
  });

  it('lands no outage on a message that says somebody refused', () => {
    for (const cause of OUTAGES) {
      const body = view({ answer: { answer: 'stopped', cause } }).body;
      expect(body, cause).not.toBe(MESSAGES.notConnected);
      expect(body, cause).not.toBe(MESSAGES.noProof);
      expect(body, cause).not.toBe(MESSAGES.failed);
    }
  });

  it('shows the word failed nowhere, in any state', () => {
    const every: AgeAnswer[] = [
      { answer: 'idle', libraryReady: true },
      ...WAITS.map((wait): AgeAnswer => ({ answer: 'waiting', wait })),
      { answer: 'passed', transaction: TRANSACTION },
      { answer: 'failed' },
      { answer: 'unavailable' },
      ...CAUSES.map((cause): AgeAnswer => ({ answer: 'stopped', cause })),
    ];
    for (const answer of every) {
      const shown = view({ answer });
      expect(JSON.stringify(shown).toLowerCase(), JSON.stringify(answer)).not.toContain('fail');
    }
  });
});

describe('Try again is offered where trying again can help', () => {
  it('offers it on every outage, because nothing was decided', () => {
    for (const cause of OUTAGES) {
      expect(kinds(view({ answer: { answer: 'stopped', cause } })), cause).toContain('try-again');
    }
  });

  it('offers it where the message itself says to try again', () => {
    for (const cause of ['wallet-absent', 'wallet-too-old', 'prompt-open'] as const) {
      expect(kinds(view({ answer: { answer: 'stopped', cause } })), cause).toContain('try-again');
    }
  });

  it('offers it when the wallet did not connect, which spent nothing', () => {
    for (const cause of ['connect-declined', 'connect-no-answer'] as const) {
      expect(kinds(view({ answer: { answer: 'stopped', cause } })), cause).toContain('try-again');
    }
  });

  it('does not offer it on a declined proof, which was a choice', () => {
    const shown = view({ answer: { answer: 'stopped', cause: 'proof-declined' } });
    expect(kinds(shown)).toEqual(['not-now']);
  });

  it('does not offer it on a proof the server judged and refused', () => {
    const shown = view({ answer: { answer: 'failed' } });
    expect(shown.body).toBe(MESSAGES.failed);
    expect(kinds(shown)).toEqual(['not-now']);
  });

  it('offers a way on from every message, so nothing is a dead end', () => {
    for (const cause of CAUSES.filter((one) => one !== 'cancelled')) {
      expect(kinds(view({ answer: { answer: 'stopped', cause } })), cause).toContain('not-now');
    }
  });
});

describe('the server stays the authority on the lock', () => {
  it('unlocks when the server passed it and the gate agrees', () => {
    expect(
      view({ answer: { answer: 'passed', transaction: TRANSACTION }, gateUnlocked: true }).state,
    ).toBe('unlocked');
  });

  it('unlocks on the pass alone when the gate could not be asked', () => {
    // The pass *is* the server's answer; the gate re-read is a confirmation,
    // and an unanswered confirmation is not a contradiction.
    expect(
      view({ answer: { answer: 'passed', transaction: TRANSACTION }, gateUnlocked: null }).state,
    ).toBe('unlocked');
  });

  it('does not claim an unlock the server says is not there', () => {
    const shown = view({
      answer: { answer: 'passed', transaction: TRANSACTION },
      gateUnlocked: false,
    });
    expect(shown.state).toBe('message');
    expect(shown.body).toBe(MESSAGES.unavailable);
    expect(shown.record).toBeNull();
  });

  it('unlocks for no other answer at all', () => {
    const notPasses: AgeAnswer[] = [
      { answer: 'idle', libraryReady: true },
      ...WAITS.map((wait): AgeAnswer => ({ answer: 'waiting', wait })),
      { answer: 'failed' },
      { answer: 'unavailable' },
      ...CAUSES.map((cause): AgeAnswer => ({ answer: 'stopped', cause })),
    ];
    for (const answer of notPasses) {
      expect(view({ answer, gateUnlocked: true }).state, JSON.stringify(answer)).not.toBe(
        'unlocked',
      );
    }
  });
});
