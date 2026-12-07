/**
 * The four waits, the way out of each, and the one sentence the page must never
 * say.
 *
 * The sentence is "cancelled" with nothing after it. A player who cancels once
 * the request has been recorded has paid a fee that is on the chain for good,
 * and a panel that stopped at "cancelled" would be letting them believe
 * otherwise. Several cases below are about exactly that.
 */

import type { VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome, GateState } from '@voxel-guard/shared-types';
import { describe, expect, it } from 'vitest';

import {
  canCancel,
  createAgePanel,
  describeStep,
  describeStop,
  type AgePanel,
  type AgeStep,
} from './age-panel';
import type { AgeBegun, AgeCheckPort, AgeJudged, AgeState } from '../services/age-check';
import type { ProofAnswer, WalletAbility, WalletConnection, WalletPort } from '../services/wallet';

const SESSION = 'age-20261204-abcdefghij';
const TRANSACTION = 'a'.repeat(64);
const RECORD_HASH = 'b'.repeat(64);

const PASSED: AgeOutcome = {
  outcome: 'passed',
  anchorTransaction: TRANSACTION,
  recordHash: RECORD_HASH,
};
const FAILED: AgeOutcome = { outcome: 'failed', reason: 'the proof did not hold' };
const UNAVAILABLE: AgeOutcome = {
  outcome: 'unavailable',
  reason: 'the chain could not be asked about the proof',
};

const PRESENTATION = {} as VerifiablePresentationV1.Type;
const REQUEST = {} as AgeBegun extends { readonly request: infer R } ? R : never;

/** A promise a test releases by hand, so a step can be observed mid-wait. */
function held<T>(): { readonly promise: Promise<T>; readonly release: (value: T) => void } {
  let release!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

type Script = {
  readonly prepare?: boolean | Promise<boolean>;
  readonly ability?: WalletAbility;
  readonly connected?: boolean;
  readonly connect?: WalletConnection | Promise<WalletConnection>;
  readonly begun?: AgeBegun | Promise<AgeBegun>;
  readonly proof?: ProofAnswer | Promise<ProofAnswer>;
  readonly judged?: AgeJudged;
  readonly state?: GateState;
};

/** Everything the panel talks to, answering a script and recording its calls. */
function panelFor(script: Script): {
  readonly panel: AgePanel;
  readonly calls: readonly string[];
  readonly changes: () => number;
  /** Every step the panel passed through, in order, including transient ones. */
  readonly history: () => readonly AgeStep['step'][];
} {
  const calls: string[] = [];
  const history: AgeStep['step'][] = [];
  let changes = 0;

  const checks: AgeCheckPort = {
    prepare: () => {
      calls.push('prepare');
      return Promise.resolve(script.prepare ?? true);
    },
    begin: () => {
      calls.push('begin');
      return Promise.resolve(script.begun ?? { begun: 'yes', session: SESSION, request: REQUEST });
    },
    finish: (session, presentation) => {
      calls.push(
        `finish:${session}:${presentation === PRESENTATION ? 'the-proof' : 'something-else'}`,
      );
      return Promise.resolve(script.judged ?? { judged: 'yes', outcome: PASSED });
    },
    state: (session): Promise<AgeState> => {
      calls.push(`state:${session}`);
      return Promise.resolve({ known: 'yes', state: script.state ?? 'unlocked' });
    },
  };

  const wallet: WalletPort = {
    ability: () => {
      calls.push('ability');
      return Promise.resolve(script.ability ?? 'able');
    },
    // The harness shows no account; the lock's badge is what that is for.
    account: () => Promise.resolve(null),
    connected: () => {
      calls.push('connected');
      return Promise.resolve(script.connected ?? true);
    },
    connect: () => {
      calls.push('connect');
      return Promise.resolve(script.connect ?? 'connected');
    },
    requestProof: () => {
      calls.push('requestProof');
      return Promise.resolve(script.proof ?? { answered: 'proof', presentation: PRESENTATION });
    },
  };

  // Declared before the callback that reads it, because the callback fires
  // during construction — `const` with a reference inside its own initialiser.
  const panel: AgePanel = createAgePanel({
    checks,
    wallet,
    changed: () => {
      changes += 1;
      // Recorded from the callback rather than sampled between awaits: a step
      // the panel passes straight through is still a step it showed, and
      // counting microtasks to catch one is a test that breaks whenever the
      // number of awaits changes.
      const step = panel.step().step;
      if (history.at(-1) !== step) {
        history.push(step);
      }
    },
  });

  return { panel, calls, changes: () => changes, history: () => history };
}

describe('opening the panel', () => {
  it('loads the proof library', async () => {
    const { panel, calls } = panelFor({});

    await panel.open();

    expect(calls).toContain('prepare');
  });

  it('begins no session and spends nothing', async () => {
    const { panel, calls } = panelFor({});

    await panel.open();

    // The whole point of the head start: opening a panel costs the facilitator
    // nothing, so a visitor who opens it and closes it again has spent no fee.
    expect(calls).toEqual(['prepare']);
    expect(calls).not.toContain('begin');
    expect(calls).not.toContain('state');
  });

  it('says the library is ready once it has loaded', async () => {
    const { panel } = panelFor({});

    await panel.open();

    expect(panel.step()).toEqual({ step: 'ready', libraryReady: true });
    expect(describeStep(panel.step())).toContain('press begin');
  });

  it('says so when the library did not load, rather than looking ready', async () => {
    const { panel } = panelFor({ prepare: false });

    await panel.open();

    expect(panel.step()).toEqual({ step: 'ready', libraryReady: false });
    expect(describeStep(panel.step())).toContain('still loading');
  });

  it('does not put a check already running back to ready', async () => {
    // The race the head start creates: a press that arrives while the library
    // is still downloading. Overwriting the step would show `ready` in the
    // middle of a check.
    const loading = held<boolean>();
    const { panel } = panelFor({ prepare: loading.promise, begun: held<AgeBegun>().promise });

    const opening = panel.open();
    const running = panel.begin();
    loading.release(true);
    await opening;

    expect(panel.step().step).not.toBe('ready');
    panel.cancel();
    await running;
  });
});

describe('the four waits', () => {
  it('shows each one, in order', async () => {
    const { panel, history } = panelFor({ connected: false, connect: 'connected' });

    await panel.begin();

    // The four waits, in order, then the verdict. Connecting sits before
    // recording because that order is what stops an unconnected wallet costing
    // an anchor.
    expect(history()).toEqual([
      'preparing',
      'connecting',
      'recording',
      'wallet',
      'checking',
      'done',
    ]);
    expect(panel.step()).toEqual({ step: 'done', outcome: PASSED });
  });

  it('shows the connecting step even when the site is already connected', async () => {
    const { panel, history } = panelFor({ connected: true });

    await panel.begin();

    // Named either way, so the sequence a player sees is the same every time
    // rather than one step shorter on a second check.
    expect(history()).toContain('connecting');
  });

  it('names the preparing step even when the library is already there', async () => {
    const seen: AgeStep['step'][] = [];
    const begun = held<AgeBegun>();
    const { panel } = panelFor({ begun: begun.promise });

    await panel.open();
    const running = panel.begin();
    seen.push(panel.step().step);

    // The same sequence every time, rather than one step shorter when a cache
    // happened to be warm.
    expect(seen).toEqual(['preparing']);
    panel.cancel();
    begun.release({ begun: 'refused', reason: 'no' });
    await running;
  });

  it('says what each wait is waiting on, and never nothing', () => {
    const every: readonly AgeStep[] = [
      { step: 'ready', libraryReady: true },
      { step: 'ready', libraryReady: false },
      { step: 'preparing' },
      { step: 'connecting' },
      { step: 'recording' },
      { step: 'wallet' },
      { step: 'checking' },
      { step: 'done', outcome: PASSED },
      { step: 'done', outcome: FAILED },
      { step: 'done', outcome: UNAVAILABLE },
      {
        step: 'stopped',
        cause: 'cancelled',
        detail: null,
        why: 'you cancelled the age check',
        spend: 'yes',
        cancelled: true,
      },
    ];

    for (const step of every) {
      const said = describeStep(step);
      expect(said.trim(), `${step.step} must say something`).not.toBe('');
      expect(said.length).toBeGreaterThan(10);
    }
  });

  it('says the chain is what the long wait is, not the page', () => {
    // The step that looks exactly like a frozen page if it is not named.
    const said = describeStep({ step: 'recording' });

    expect(said).toContain('chain');
    expect(said).toContain('several seconds');
  });

  it('tells a failed check apart from one that could not be run', () => {
    expect(describeStep({ step: 'done', outcome: FAILED })).toContain('failed');
    expect(describeStep({ step: 'done', outcome: UNAVAILABLE })).toContain('could not be checked');
    expect(describeStep({ step: 'done', outcome: UNAVAILABLE })).not.toContain('failed');
  });
});

describe('cancel is offered before the proof is sent, and not after', () => {
  it('is offered at every wait before the proof goes', () => {
    // Listed rather than derived, so adding a fifth wait without deciding
    // whether it is cancellable fails here instead of defaulting to "no".
    const before: readonly AgeStep[] = [
      { step: 'preparing' },
      { step: 'connecting' },
      { step: 'recording' },
      { step: 'wallet' },
    ];

    for (const step of before) {
      expect(canCancel(step), `${step.step} must be cancellable`).toBe(true);
    }
  });

  it('is not offered once the proof has gone to the server', () => {
    // From here the server is judging and an answer is coming whatever the
    // page does, so a Cancel control would be a button that does nothing.
    expect(canCancel({ step: 'checking' })).toBe(false);
  });

  it('is not offered before anything has begun, or after it is over', () => {
    expect(canCancel({ step: 'ready', libraryReady: true })).toBe(false);
    expect(canCancel({ step: 'done', outcome: PASSED })).toBe(false);
    expect(
      canCancel({
        step: 'stopped',
        cause: 'cancelled',
        detail: null,
        why: 'no',
        spend: 'nothing',
        cancelled: true,
      }),
    ).toBe(false);
  });

  it('stops the flow when pressed while waiting for the wallet', async () => {
    const proof = held<ProofAnswer>();
    const { panel, calls } = panelFor({ proof: proof.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(panel.step().step).toBe('wallet');

    panel.cancel();
    proof.release({ answered: 'proof', presentation: PRESENTATION });
    await running;

    // The answer arrived after the press and was dropped: the player said stop.
    expect(calls).not.toContain(`finish:${SESSION}:the-proof`);
    expect(panel.step().step).toBe('stopped');
  });

  it('submits nothing even when the wallet answers after the press', async () => {
    const proof = held<ProofAnswer>();
    const { panel, calls } = panelFor({ proof: proof.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    panel.cancel();
    proof.release({ answered: 'proof', presentation: PRESENTATION });
    await running;

    expect(calls.filter((call) => call.startsWith('finish'))).toEqual([]);
  });

  it('does nothing at all once the proof has been sent', async () => {
    const { panel } = panelFor({});

    await panel.begin();
    const before = panel.step();
    panel.cancel();

    // Not an error, and not a no-op that looks like one: the check is over and
    // the step is unchanged.
    expect(panel.step()).toEqual(before);
    expect(panel.step().step).toBe('done');
  });

  it('says at once that it was pressed, rather than at the next wait', async () => {
    const begun = held<AgeBegun>();
    const { panel } = panelFor({ begun: begun.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    panel.cancel();

    // Immediately, so the panel never looks as though it ignored the press.
    expect(panel.step().step).toBe('stopped');
    begun.release({ begun: 'refused', reason: 'no' });
    await running;
  });
});

describe('what a cancelled check claims, and what it must not', () => {
  it('never says a recorded request was undone', () => {
    const stopped: Extract<AgeStep, { readonly step: 'stopped' }> = {
      step: 'stopped',
      cause: 'cancelled',
      detail: null,
      why: 'you cancelled the age check',
      spend: 'yes',
      cancelled: true,
    };

    const said = describeStop(stopped);

    // The one claim the UI must never make. Note what is *allowed*: "cannot be
    // undone" is the honest phrasing, so the forbidden list is about claims of
    // reversal and about false reassurance, not about the word itself.
    expect(said).toContain('cannot be undone');
    for (const lie of [
      'refund',
      'reversed',
      'was undone',
      'has been undone',
      'nothing was spent',
    ]) {
      expect(said.toLowerCase(), `must not claim ${lie}`).not.toContain(lie);
    }
  });

  it('says the session is abandoned and expires on its own', () => {
    const said = describeStop({
      step: 'stopped',
      cause: 'cancelled',
      detail: null,
      why: 'you cancelled the age check',
      spend: 'yes',
      cancelled: true,
    });

    expect(said).toContain('abandoned');
    expect(said).toContain('expire');
  });

  it('says nothing was spent only when nothing was', () => {
    const said = describeStop({
      step: 'stopped',
      cause: 'cancelled',
      detail: null,
      why: 'you cancelled the age check',
      spend: 'nothing',
      cancelled: true,
    });

    expect(said).toContain('Nothing was recorded on chain');
  });

  it('says "may already" for the wait it cannot see the end of', () => {
    // The server submits the anchor and then waits for it; a cancel in the
    // middle cannot know which side of the submission it landed on. Saying
    // `nothing` would be a false reassurance and `yes` a false alarm.
    const said = describeStop({
      step: 'stopped',
      cause: 'cancelled',
      detail: null,
      why: 'you cancelled the age check',
      spend: 'possibly',
      cancelled: true,
    });

    expect(said).toContain('may already have been recorded');
  });

  it('reports nothing spent when cancelled before the server was asked', async () => {
    const prepare = held<boolean>();
    const { panel, calls } = panelFor({ prepare: prepare.promise });

    const running = panel.begin();
    expect(panel.step().step).toBe('preparing');
    panel.cancel();
    prepare.release(true);
    await running;

    const step = panel.step();
    if (step.step !== 'stopped') {
      throw new Error('it should have stopped');
    }
    expect(step.spend).toBe('nothing');
    expect(calls).not.toContain('begin');
  });

  it('says possibly at once when cancelled during the recording', async () => {
    const begun = held<AgeBegun>();
    const { panel } = panelFor({ begun: begun.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(panel.step().step).toBe('recording');

    panel.cancel();

    // Answered immediately, with the most it can honestly say at that moment:
    // the server has been asked and this side cannot see whether the anchor
    // was submitted before the press landed.
    const atOnce = panel.step();
    expect(atOnce.step === 'stopped' && atOnce.spend).toBe('possibly');

    begun.release({ begun: 'yes', session: SESSION, request: REQUEST });
    await running;
  });

  it('sharpens possibly to yes once it learns the anchor was written', async () => {
    const begun = held<AgeBegun>();
    const { panel } = panelFor({ begun: begun.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    panel.cancel();
    begun.release({ begun: 'yes', session: SESSION, request: REQUEST });
    await running;

    // The `begin` in flight came back successful, which means the anchor is on
    // the chain and final. Knowing more, the panel says more — and it is still
    // the player's cancel that stopped the check.
    const after = panel.step();
    expect(after.step === 'stopped' && after.spend).toBe('yes');
    expect(after.step === 'stopped' && after.cancelled).toBe(true);
    expect(describeStep(after)).toContain('cannot be undone');
  });

  it('never softens a spend claim it has already made', async () => {
    const begun = held<AgeBegun>();
    const { panel } = panelFor({ begun: begun.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    panel.cancel();
    // The server then says it never began — which would be `possibly` on its
    // own, and must not walk the claim back from one already made.
    begun.release({ begun: 'refused', reason: 'no' });
    await running;

    const after = panel.step();
    expect(after.step === 'stopped' && after.spend).toBe('possibly');
    expect(describeStep(after)).not.toContain('Nothing was recorded');
  });

  it('reports the fee as spent when cancelled while the wallet was open', async () => {
    const proof = held<ProofAnswer>();
    const { panel } = panelFor({ proof: proof.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(panel.step().step).toBe('wallet');
    panel.cancel();
    proof.release({ answered: 'declined' });
    await running;

    const step = panel.step();
    expect(step.step === 'stopped' && step.spend).toBe('yes');
    expect(describeStep(panel.step())).toContain('cannot be undone');
  });
});

describe('a wallet that will not do it', () => {
  it('is found out before a fee is spent', async () => {
    const { panel, calls } = panelFor({ ability: 'absent' });

    await panel.begin();

    // Asked before the server is, so somebody with no extension never pays
    // for an anchor they cannot use.
    expect(calls).not.toContain('begin');
    const step = panel.step();
    expect(step.step === 'stopped' && step.spend).toBe('nothing');
  });

  it('tells no extension apart from one too old', async () => {
    const absent = panelFor({ ability: 'absent' });
    await absent.panel.begin();
    const old = panelFor({ ability: 'too-old' });
    await old.panel.begin();

    const first = absent.panel.step();
    const second = old.panel.step();
    expect(first.step === 'stopped' && first.why).not.toBe(second.step === 'stopped' && second.why);
  });

  it('reports a declined prompt as declined, not as a failed check', async () => {
    const { panel } = panelFor({ proof: { answered: 'declined' } });

    await panel.begin();

    const step = panel.step();
    expect(step.step).toBe('stopped');
    expect(step.step === 'stopped' && step.why).toContain('declined');
    expect(describeStep(step)).not.toContain('did not hold');
  });

  it('does not call a declined prompt a cancel', async () => {
    const { panel } = panelFor({ proof: { answered: 'declined' } });

    await panel.begin();

    // Both stop the check and they are not the same thing: one is a wallet
    // prompt refused, the other is this page's own control.
    const step = panel.step();
    expect(step.step === 'stopped' && step.cancelled).toBe(false);
  });
});

describe('the gate', () => {
  it('is asked of the server after a pass, never derived from the outcome', async () => {
    const { panel, calls } = panelFor({ state: 'unlocked' });

    await panel.begin();

    expect(calls).toContain(`state:${SESSION}`);
    expect(panel.gate()).toBe('unlocked');
  });

  it('shows locked when the server says locked, even after a pass', async () => {
    // What a restarted server looks like. A panel that trusted the outcome it
    // had just seen would show unlocked against a server that says locked.
    const { panel } = panelFor({ state: 'locked' });

    await panel.begin();

    expect(panel.step()).toEqual({ step: 'done', outcome: PASSED });
    expect(panel.gate()).toBe('locked');
  });

  it('knows nothing about a gate before a session exists', async () => {
    const { panel, calls } = panelFor({});

    await panel.refreshGate();

    expect(panel.gate()).toBeNull();
    expect(calls).toEqual([]);
  });

  it('is not asked after a check that stopped', async () => {
    const { panel, calls } = panelFor({ ability: 'absent' });

    await panel.begin();

    expect(calls.filter((call) => call.startsWith('state'))).toEqual([]);
  });
});

describe('the panel never throws, whatever happens', () => {
  it('survives every way a check can end', async () => {
    const ways: readonly Script[] = [
      {},
      { prepare: false },
      { ability: 'absent' },
      { ability: 'too-old' },
      { begun: { begun: 'refused', reason: 'no' } },
      { begun: { begun: 'unreachable', reason: 'no server' } },
      { proof: { answered: 'declined' } },
      { proof: { answered: 'no-answer', reason: 'the wallet did not answer' } },
      { proof: { answered: 'absent' } },
      { proof: { answered: 'too-old' } },
      { judged: { judged: 'unreadable', reason: 'nonsense' } },
      { judged: { judged: 'unreachable', reason: 'no server' } },
      { judged: { judged: 'yes', outcome: FAILED } },
      { judged: { judged: 'yes', outcome: UNAVAILABLE } },
    ];

    for (const script of ways) {
      const { panel } = panelFor(script);
      await expect(panel.begin()).resolves.toBeUndefined();
      expect(['done', 'stopped']).toContain(panel.step().step);
    }
  });

  it('reports every change, so a page always has something to redraw', async () => {
    const { panel, changes } = panelFor({});

    await panel.begin();

    // One per step at least: a page that was not told could show a stale wait.
    expect(changes()).toBeGreaterThanOrEqual(4);
  });
});

describe('the wallet is connected before the server is asked', () => {
  /**
   * The finding from the by-hand round on 2026-12-04, at the cost of an anchor.
   *
   * An extension that is installed and able never opens for a site it has not
   * been connected to. The page sees silence, which is indistinguishable from a
   * wallet that did not answer — and by then the server has already written and
   * paid for a request anchor. So every case here is about the *order*.
   */
  it('sends no begin request until the wallet is connected', async () => {
    const { panel, calls } = panelFor({ connected: false, connect: 'connected' });

    await panel.begin();

    // The order is the whole fix: connecting comes before beginning.
    expect(calls.indexOf('connect')).toBeLessThan(calls.indexOf('begin'));
    expect(calls.indexOf('connect')).toBeGreaterThanOrEqual(0);
  });

  it('sends no begin request at all when the connection is declined', async () => {
    const { panel, calls } = panelFor({ connected: false, connect: 'declined' });

    await panel.begin();

    // The anchor that the by-hand round wasted. Not spent any more.
    expect(calls).not.toContain('begin');
  });

  it('spends nothing when the connection is declined', async () => {
    const { panel } = panelFor({ connected: false, connect: 'declined' });

    await panel.begin();

    const step = panel.step();
    expect(step.step).toBe('stopped');
    expect(step.step === 'stopped' && step.spend).toBe('nothing');
    expect(describeStep(step)).toContain('Nothing was recorded on chain');
  });

  it('treats a declined connection as declined, not as an age result', async () => {
    const { panel } = panelFor({ connected: false, connect: 'declined' });

    await panel.begin();

    const step = panel.step();
    expect(step.step === 'stopped' && step.why).toBe('the wallet was not connected to this site');
    // Refusing to connect a site says nothing whatever about anybody's age.
    const said = describeStep(step);
    expect(said).not.toContain('failed');
    expect(said).not.toContain('too young');
    expect(said).not.toContain('did not hold');
  });

  it('does not call a declined connection a cancel', async () => {
    const { panel } = panelFor({ connected: false, connect: 'declined' });

    await panel.begin();

    const step = panel.step();
    expect(step.step === 'stopped' && step.cancelled).toBe(false);
  });

  it('reports a connection that never answers as its own thing', async () => {
    const { panel, calls } = panelFor({ connected: false, connect: 'no-answer' });

    await panel.begin();

    const step = panel.step();
    expect(step.step === 'stopped' && step.why).toBe(
      'the wallet did not answer the request to connect',
    );
    expect(step.step === 'stopped' && step.spend).toBe('nothing');
    expect(calls).not.toContain('begin');
  });
});

/**
 * The second finding of the by-hand round on 2026-12-04.
 *
 * A previous check's extension window was still open, showing its own success,
 * and the extension then refused every new prompt with `Another prompt is
 * already open`. The console said so; the page said only that the wallet had
 * not answered — true, and leaving the player with an open window two
 * centimetres away and no reason to think closing it was the remedy.
 *
 * It is the only stop in the panel with an instruction rather than a
 * description, because it is the only one with a remedy the player controls.
 */
describe('a wallet that already has a window open', () => {
  const SAYS =
    'the wallet already has a window open and would not show another — close the open Concordium Wallet window, then try again';

  it('says what to do about it when connecting', async () => {
    const { panel } = panelFor({ connected: false, connect: 'prompt-open' });

    await panel.begin();

    const step = panel.step();
    expect(step.step === 'stopped' && step.why).toBe(SAYS);
    expect(describeStep(step)).toContain('close the open Concordium Wallet window');
  });

  it('spends nothing and begins nothing when connecting is blocked', async () => {
    const { panel, calls } = panelFor({ connected: false, connect: 'prompt-open' });

    await panel.begin();

    // Connecting happens before the server is asked, which is what makes this
    // free — the whole value of §4.1a's reordering.
    expect(calls).not.toContain('begin');
    const step = panel.step();
    expect(step.step === 'stopped' && step.spend).toBe('nothing');
    expect(describeStep(step)).toContain('Nothing was recorded on chain');
  });

  it('says what to do about it when the proof prompt is blocked', async () => {
    const { panel } = panelFor({ proof: { answered: 'prompt-open' } });

    await panel.begin();

    const step = panel.step();
    expect(step.step === 'stopped' && step.why).toBe(SAYS);
  });

  it('admits the anchor is spent when the proof prompt is blocked', async () => {
    const { panel } = panelFor({ proof: { answered: 'prompt-open' } });

    await panel.begin();

    const step = panel.step();
    // By this point the request anchor is written and final. Saying otherwise
    // is the one claim the panel must never make.
    expect(step.step === 'stopped' && step.spend).toBe('yes');
    expect(describeStep(step)).toContain('cannot be undone');
  });

  it('is never an age result, on either path', async () => {
    for (const script of [
      { connected: false, connect: 'prompt-open' as const },
      { proof: { answered: 'prompt-open' as const } },
    ]) {
      const { panel } = panelFor(script);

      await panel.begin();

      const said = describeStep(panel.step());
      expect(said).not.toContain('failed');
      expect(said).not.toContain('too young');
      expect(said).not.toContain('did not hold');
      expect(said).not.toContain('unlocked');
    }
  });

  it('is not called a cancel', async () => {
    const { panel } = panelFor({ proof: { answered: 'prompt-open' } });

    await panel.begin();

    const step = panel.step();
    expect(step.step === 'stopped' && step.cancelled).toBe(false);
  });

  it('submits no proof, so the server judges nothing', async () => {
    const { panel, calls } = panelFor({ proof: { answered: 'prompt-open' } });

    await panel.begin();

    expect(calls.some((call) => call.startsWith('finish'))).toBe(false);
  });

  it('asks for no connection when the site is already connected', async () => {
    const { panel, calls } = panelFor({ connected: true });

    await panel.begin();

    // Already connected: no prompt, so a second check does not pester anybody.
    expect(calls).not.toContain('connect');
    expect(calls).toContain('begin');
  });

  it('shows connecting as its own labelled step', async () => {
    const connecting = held<WalletConnection>();
    const { panel } = panelFor({ connected: false, connect: connecting.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(panel.step().step).toBe('connecting');
    expect(describeStep(panel.step())).toContain('connect your wallet');

    connecting.release('connected');
    await running;
  });

  it('offers cancel while connecting, and spends nothing if pressed', async () => {
    const connecting = held<WalletConnection>();
    const { panel, calls } = panelFor({ connected: false, connect: connecting.promise });

    const running = panel.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(canCancel(panel.step())).toBe(true);

    panel.cancel();
    connecting.release('connected');
    await running;

    const step = panel.step();
    expect(step.step === 'stopped' && step.spend).toBe('nothing');
    expect(calls).not.toContain('begin');
  });

  it('checks the connection after the wallet ability, so an absent one is cheaper still', async () => {
    const { panel, calls } = panelFor({ ability: 'absent' });

    await panel.begin();

    // No extension at all: not even a connection is attempted.
    expect(calls).not.toContain('connected');
    expect(calls).not.toContain('connect');
    expect(calls).not.toContain('begin');
  });
});
