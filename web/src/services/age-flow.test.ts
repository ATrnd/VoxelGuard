/**
 * The lifted flow, driven step by step.
 *
 * The harness's own tests in `web/src/dev/age-panel.test.ts` cover the words it
 * puts on screen and have done since `age-proof-browser`; these cover the
 * machine itself — the order of its five waits, the cause it reports for every
 * stop, and the one thing a view must be able to rely on, which is that nothing
 * here throws.
 *
 * **No test in this file reaches the network, signs or spends.** Both ports are
 * stand-ins, and `outOfOrder` throws if the flow asks anything at a moment it
 * should not.
 */

import type { VerifiablePresentationV1, VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome } from '@voxel-guard/shared-types';
import { describe, expect, it } from 'vitest';

import type { AgeBegun, AgeCheckPort, AgeJudged, AgeState } from './age-check';
import { canCancel, createAgeFlow, whyStopped, type AgeStep, type AgeStopCause } from './age-flow';
import type { ProofAnswer, WalletAbility, WalletConnection, WalletPort } from './wallet';

const ACCOUNT = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';
const REQUEST = { request: 'anchored' } as unknown as VerificationRequestV1.Type;
const PROOF = { presentation: 'real' } as unknown as VerifiablePresentationV1.Type;
const PASSED: AgeOutcome = {
  outcome: 'passed',
  anchorTransaction: 'a'.repeat(64),
  recordHash: 'b'.repeat(64),
};

/** A port call nobody should have made. Loud, so an out-of-order ask is a failure. */
function outOfOrder(what: string): () => never {
  return () => {
    throw new Error(`the flow asked for ${what} and should not have`);
  };
}

function parts(
  over: {
    readonly ability?: WalletAbility;
    readonly connected?: boolean;
    readonly connect?: WalletConnection;
    readonly proof?: ProofAnswer;
    readonly prepare?: boolean;
    readonly begun?: AgeBegun;
    readonly judged?: AgeJudged;
    readonly state?: AgeState;
  } = {},
): {
  readonly checks: AgeCheckPort;
  readonly wallet: WalletPort;
  readonly asked: string[];
  readonly steps: AgeStep[];
  readonly flow: ReturnType<typeof createAgeFlow>;
} {
  const asked: string[] = [];
  const steps: AgeStep[] = [];
  const checks: AgeCheckPort = {
    prepare: () => {
      asked.push('prepare');
      return Promise.resolve(over.prepare ?? true);
    },
    begin: () => {
      asked.push('begin');
      return Promise.resolve<AgeBegun>(
        over.begun ?? { begun: 'yes', session: 'sess-1', request: REQUEST },
      );
    },
    finish: (session, presentation) => {
      asked.push(`finish:${session}:${presentation === PROOF ? 'proof' : 'other'}`);
      return Promise.resolve<AgeJudged>(over.judged ?? { judged: 'yes', outcome: PASSED });
    },
    state: (session) => {
      asked.push(`state:${session}`);
      return Promise.resolve<AgeState>(over.state ?? { known: 'yes', state: 'unlocked' });
    },
  };
  const wallet: WalletPort = {
    ability: () => {
      asked.push('ability');
      return Promise.resolve<WalletAbility>(over.ability ?? 'able');
    },
    account: () => Promise.resolve(over.connected === true ? ACCOUNT : null),
    connected: () => {
      asked.push('connected');
      return Promise.resolve(over.connected ?? false);
    },
    connect: () => {
      asked.push('connect');
      return Promise.resolve<WalletConnection>(over.connect ?? 'connected');
    },
    requestProof: () => {
      asked.push('requestProof');
      return Promise.resolve<ProofAnswer>(over.proof ?? { answered: 'proof', presentation: PROOF });
    },
  };
  const flow = createAgeFlow({
    checks,
    wallet,
    changed: () => steps.push(flow.step()),
  });
  return { checks, wallet, asked, steps, flow };
}

function stopped(step: AgeStep): Extract<AgeStep, { readonly step: 'stopped' }> {
  if (step.step !== 'stopped') {
    throw new Error(`expected a stopped step, got ${step.step}`);
  }
  return step;
}

describe('the five waits, in order', () => {
  it('walks preparing, connecting, recording, wallet, checking and then done', async () => {
    const { flow, steps, asked } = parts();
    await flow.begin();
    expect(steps.map((step) => step.step)).toEqual([
      'preparing',
      'connecting',
      'recording',
      'wallet',
      'checking',
      'done',
      'done',
    ]);
    expect(asked).toEqual([
      'prepare',
      'ability',
      'connected',
      'connect',
      'begin',
      'requestProof',
      'finish:sess-1:proof',
      'state:sess-1',
    ]);
  });

  it('asks the wallet before it asks the server for anything', async () => {
    const { flow, asked } = parts();
    await flow.begin();
    expect(asked.indexOf('connect')).toBeLessThan(asked.indexOf('begin'));
    expect(asked.indexOf('ability')).toBeLessThan(asked.indexOf('begin'));
  });

  it('does not ask to connect when the site is connected already', async () => {
    const { flow, asked } = parts({ connected: true });
    await flow.begin();
    expect(asked).not.toContain('connect');
  });

  it('opens without asking the server or the wallet anything but our own library', async () => {
    const { flow, asked } = parts();
    await flow.open();
    expect(asked).toEqual(['prepare']);
    expect(flow.step()).toEqual({ step: 'ready', libraryReady: true });
    expect(flow.gate()).toBeNull();
  });

  it('takes the lock from the server and never from the outcome it just saw', async () => {
    const { flow } = parts({ state: { known: 'yes', state: 'locked' } });
    await flow.begin();
    expect(flow.step()).toEqual({ step: 'done', outcome: PASSED });
    // The outcome passed and the server still says locked. The server wins.
    expect(flow.gate()).toBe('locked');
  });

  it('reports no lock when the server cannot say', async () => {
    const { flow } = parts({ state: { known: 'no', reason: 'the server could not be reached' } });
    await flow.begin();
    expect(flow.gate()).toBeNull();
  });
});

describe('every stop reports its own cause', () => {
  const cases: ReadonlyArray<{
    readonly name: string;
    readonly over: Parameters<typeof parts>[0];
    readonly cause: AgeStopCause;
    readonly spend: 'nothing' | 'possibly' | 'yes';
    readonly detail: string | null;
    readonly reached: readonly string[];
    readonly notReached: readonly string[];
  }> = [
    {
      name: 'our library will not load',
      over: { prepare: false },
      cause: 'library',
      spend: 'nothing',
      detail: null,
      reached: ['prepare'],
      notReached: ['ability', 'begin'],
    },
    {
      name: 'no extension',
      over: { ability: 'absent' },
      cause: 'wallet-absent',
      spend: 'nothing',
      detail: null,
      reached: ['ability'],
      notReached: ['connect', 'begin'],
    },
    {
      name: 'an extension too old to answer',
      over: { ability: 'too-old' },
      cause: 'wallet-too-old',
      spend: 'nothing',
      detail: null,
      reached: ['ability'],
      notReached: ['connect', 'begin'],
    },
    {
      name: 'the connection declined',
      over: { connect: 'declined' },
      cause: 'connect-declined',
      spend: 'nothing',
      detail: null,
      reached: ['connect'],
      notReached: ['begin'],
    },
    {
      name: 'the connection unanswered',
      over: { connect: 'no-answer' },
      cause: 'connect-no-answer',
      spend: 'nothing',
      detail: null,
      reached: ['connect'],
      notReached: ['begin'],
    },
    {
      name: 'a wallet window already open',
      over: { connect: 'prompt-open' },
      cause: 'prompt-open',
      spend: 'nothing',
      detail: null,
      reached: ['connect'],
      notReached: ['begin'],
    },
    {
      name: 'the server refused to begin',
      over: { begun: { begun: 'refused', reason: 'too many age checks are in flight' } },
      cause: 'begin-refused',
      spend: 'possibly',
      detail: 'too many age checks are in flight',
      reached: ['begin'],
      notReached: ['requestProof'],
    },
    {
      name: 'the server could not be reached to begin',
      over: { begun: { begun: 'unreachable', reason: 'the server could not be reached' } },
      cause: 'begin-unreachable',
      spend: 'nothing',
      detail: 'the server could not be reached',
      reached: ['begin'],
      notReached: ['requestProof'],
    },
    {
      name: 'the proof declined',
      over: { proof: { answered: 'declined' } },
      cause: 'proof-declined',
      spend: 'yes',
      detail: null,
      reached: ['requestProof'],
      notReached: ['finish:sess-1:proof'],
    },
    {
      name: 'the wallet never answered the prompt',
      over: { proof: { answered: 'no-answer', reason: 'the wallet did not answer in time' } },
      cause: 'proof-no-answer',
      spend: 'yes',
      detail: 'the wallet did not answer in time',
      reached: ['requestProof'],
      notReached: ['finish:sess-1:proof'],
    },
    {
      name: 'the extension vanished between the two asks',
      over: { proof: { answered: 'absent' } },
      cause: 'wallet-absent',
      spend: 'yes',
      detail: null,
      reached: ['requestProof'],
      notReached: ['finish:sess-1:proof'],
    },
    {
      name: 'a window opened between the two asks',
      over: { proof: { answered: 'prompt-open' } },
      cause: 'prompt-open',
      spend: 'yes',
      detail: null,
      reached: ['requestProof'],
      notReached: ['finish:sess-1:proof'],
    },
    {
      name: 'the judgement came back unreadable',
      over: {
        judged: { judged: 'unreadable', reason: 'the server answered with something unexpected' },
      },
      cause: 'judge-unreadable',
      spend: 'yes',
      detail: 'the server answered with something unexpected',
      reached: ['finish:sess-1:proof'],
      notReached: ['state:sess-1'],
    },
    {
      name: 'the server could not be reached to judge',
      over: { judged: { judged: 'unreachable', reason: 'the server did not answer in time' } },
      cause: 'judge-unreachable',
      spend: 'yes',
      detail: 'the server did not answer in time',
      reached: ['finish:sess-1:proof'],
      notReached: ['state:sess-1'],
    },
  ];

  it.each(cases)('$name', async ({ over, cause, spend, detail, reached, notReached }) => {
    const { flow, asked } = parts(over);
    await flow.begin();
    const stop = stopped(flow.step());
    expect(stop.cause).toBe(cause);
    expect(stop.spend).toBe(spend);
    expect(stop.detail).toBe(detail);
    expect(stop.cancelled).toBe(false);
    for (const call of reached) {
      expect(asked).toContain(call);
    }
    for (const call of notReached) {
      expect(asked).not.toContain(call);
    }
  });

  it('gives every cause a different stop, so no two are the same answer', () => {
    const causes = cases.map((one) => one.cause);
    // `wallet-absent` and `prompt-open` each arrive from two places, which is
    // the point: the same cause from the connect path and the proof path.
    expect(new Set(causes).size).toBe(causes.length - 2);
  });

  it('never throws, whatever a port answers', async () => {
    for (const one of cases) {
      const { flow } = parts(one.over);
      await expect(flow.begin()).resolves.toBeUndefined();
    }
  });
});

describe('the outcome is carried, never judged here', () => {
  const outcomes: ReadonlyArray<{ readonly outcome: AgeOutcome }> = [
    { outcome: { outcome: 'failed', reason: 'the proof did not hold' } },
    { outcome: { outcome: 'unavailable', reason: 'the node was not answering' } },
    { outcome: PASSED },
  ];

  it.each(outcomes)('hands $outcome.outcome through as done', async ({ outcome }) => {
    const { flow } = parts({ judged: { judged: 'yes', outcome } });
    await flow.begin();
    expect(flow.step()).toEqual({ step: 'done', outcome });
  });
});

describe('cancelling', () => {
  it('is offered at the four waits before the proof goes and nowhere else', () => {
    expect(canCancel({ step: 'preparing' })).toBe(true);
    expect(canCancel({ step: 'connecting' })).toBe(true);
    expect(canCancel({ step: 'recording' })).toBe(true);
    expect(canCancel({ step: 'wallet' })).toBe(true);
    expect(canCancel({ step: 'checking' })).toBe(false);
    expect(canCancel({ step: 'ready', libraryReady: true })).toBe(false);
    expect(canCancel({ step: 'done', outcome: PASSED })).toBe(false);
  });

  it('stops the run and never submits a proof that arrives late', async () => {
    const asked: string[] = [];
    let release = (): void => {};
    const waited = new Promise<void>((resolve) => {
      release = resolve;
    });
    const checks: AgeCheckPort = {
      prepare: () => Promise.resolve(true),
      begin: () => Promise.resolve<AgeBegun>({ begun: 'yes', session: 'sess-1', request: REQUEST }),
      finish: outOfOrder('a judgement after a cancel'),
      state: outOfOrder('the gate after a cancel'),
    };
    const wallet: WalletPort = {
      ability: () => Promise.resolve<WalletAbility>('able'),
      account: () => Promise.resolve(ACCOUNT),
      connected: () => Promise.resolve(true),
      connect: outOfOrder('a connection on an already-connected wallet'),
      requestProof: async () => {
        asked.push('requestProof');
        await waited;
        return { answered: 'proof', presentation: PROOF };
      },
    };
    const flow = createAgeFlow({ checks, wallet, changed: () => {} });
    const run = flow.begin();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    flow.cancel();
    release();
    await run;
    const stop = stopped(flow.step());
    expect(stop.cause).toBe('cancelled');
    expect(stop.cancelled).toBe(true);
    // The anchor is final by the time the prompt is open, and the stop says so.
    expect(stop.spend).toBe('yes');
  });

  it('sharpens a spend claim and never softens it', async () => {
    const { flow } = parts({
      begun: { begun: 'refused', reason: 'the age check could not be begun' },
    });
    await flow.begin();
    expect(stopped(flow.step()).spend).toBe('possibly');
    // A second stop cannot talk the first one down.
    flow.cancel();
    expect(stopped(flow.step()).spend).toBe('possibly');
    expect(stopped(flow.step()).cause).toBe('begin-refused');
  });

  it('does nothing when there is nothing to cancel', async () => {
    const { flow, steps } = parts();
    await flow.begin();
    const before = steps.length;
    flow.cancel();
    expect(steps.length).toBe(before);
    expect(flow.step().step).toBe('done');
  });
});

describe('whyStopped', () => {
  it('writes our own words for every cause we have words for', () => {
    expect(whyStopped('cancelled', null)).toBe('you cancelled the age check');
    expect(whyStopped('wallet-absent', null)).toBe('no Concordium wallet extension is installed');
    expect(whyStopped('connect-declined', null)).toBe('the wallet was not connected to this site');
    expect(whyStopped('prompt-open', null)).toContain('close the open Concordium Wallet window');
  });

  it('passes the far side its own words where it had any', () => {
    expect(whyStopped('begin-refused', 'too many age checks are in flight')).toBe(
      'too many age checks are in flight',
    );
    expect(whyStopped('judge-unreachable', 'the server did not answer in time')).toBe(
      'the server did not answer in time',
    );
  });

  it('says something rather than nothing when the far side said nothing', () => {
    expect(whyStopped('proof-no-answer', null)).toBe('the age check stopped');
  });
});
