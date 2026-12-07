/**
 * A whole age check, driven through the real flow, the real window and the real
 * lock, with only the wallet and the three routes stood in.
 *
 * @vitest-environment happy-dom
 *
 * **Why this file exists.** `web/src/game-page.ts` builds a real renderer and
 * cannot be instantiated in a test, so its wiring is read as text by
 * `game-page.source.test.ts` — and `docs/handoff/obligations.md` records that
 * both of `agent-card`'s by-hand bugs lived in that gap. This narrows it the
 * way `agent-card-round.test.ts` narrows the card's: the ports below are the
 * same shape the page builds, wired the same way, so everything between a press
 * and an answer is the real thing. What it still does not prove is that the
 * page passes these ports rather than different ones. That is §5 of
 * `handoff/next.md`, deferred until after the submission.
 *
 * **Nothing here anchors, signs, pays or reaches the chain.** Both ports are
 * stand-ins and no test in this file calls `fetch`.
 */

import type { VerifiablePresentationV1, VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AGE_RESTRICTED_SHOP_ID } from './game/index';
import type { AgeBegun, AgeCheckPort, AgeJudged, AgeState } from './services/age-check';
import { answerOf, createAgeFlow, type AgeFlow } from './services/age-flow';
import type { ProofAnswer, WalletAbility, WalletConnection, WalletPort } from './services/wallet';
import { MESSAGES, STEP_LINES, TEXTS } from './ui/age-lock-maths';
import { createServiceWindow, type ServiceWindow } from './ui/service-window';

const ACCOUNT = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';
const TRANSACTION = 'd1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad';
const REQUEST = { request: 'anchored' } as unknown as VerificationRequestV1.Type;
const PROOF = { presentation: 'real' } as unknown as VerifiablePresentationV1.Type;
const PASSED = {
  outcome: 'passed' as const,
  anchorTransaction: TRANSACTION,
  recordHash: 'b'.repeat(64),
};

type Script = {
  readonly ability?: WalletAbility;
  readonly connect?: WalletConnection;
  readonly proof?: ProofAnswer;
  readonly begun?: AgeBegun;
  readonly judged?: AgeJudged;
  readonly state?: AgeState;
  /** Held, so the card can be read while the prompt is still open. */
  readonly holdProof?: Promise<void>;
};

/** The page's wiring, as closely as a test can hold it. */
function page(script: Script = {}): {
  readonly window: ServiceWindow;
  readonly flow: AgeFlow;
  readonly asked: string[];
  readonly chosen: string[];
  readonly settle: () => Promise<void>;
} {
  const asked: string[] = [];
  const chosen: string[] = [];
  let granted = false;

  const checks: AgeCheckPort = {
    prepare: () => {
      asked.push('prepare');
      return Promise.resolve(true);
    },
    begin: () => {
      asked.push('begin');
      return Promise.resolve<AgeBegun>(
        script.begun ?? { begun: 'yes', session: 'sess-1', request: REQUEST },
      );
    },
    finish: () => {
      asked.push('finish');
      return Promise.resolve<AgeJudged>(script.judged ?? { judged: 'yes', outcome: PASSED });
    },
    state: () => {
      asked.push('state');
      return Promise.resolve<AgeState>(script.state ?? { known: 'yes', state: 'unlocked' });
    },
  };

  const wallet: WalletPort = {
    ability: () => {
      asked.push('ability');
      return Promise.resolve<WalletAbility>(script.ability ?? 'able');
    },
    account: () => {
      asked.push('account');
      return Promise.resolve(granted ? ACCOUNT : null);
    },
    connected: () => {
      asked.push('connected');
      return Promise.resolve(granted);
    },
    connect: () => {
      asked.push('connect');
      const answer = script.connect ?? 'connected';
      granted = answer === 'connected';
      return Promise.resolve<WalletConnection>(answer);
    },
    requestProof: async () => {
      asked.push('requestProof');
      await script.holdProof;

      return script.proof ?? { answered: 'proof', presentation: PROOF };
    },
  };

  let expanded = false;
  let account: string | null = null;

  const flow = createAgeFlow({
    checks,
    wallet,
    changed: () => {
      show();
    },
  });

  function show(): void {
    const gate = flow.gate();
    built.showAgeLock(
      {
        expanded,
        connected: account !== null,
        gateUnlocked: gate === null ? null : gate === 'unlocked',
        answer: answerOf(flow.step()),
      },
      account,
    );
  }

  const remember = async (): Promise<void> => {
    account = await wallet.account();
    show();
  };

  const built = createServiceWindow({
    onServiceChosen: (id) => chosen.push(id),
    ageLock: {
      serviceId: AGE_RESTRICTED_SHOP_ID,
      ports: {
        prove: () => {
          if (!expanded) {
            expanded = true;
            show();
            void flow.open();

            return;
          }
          void flow.begin().then(remember);
        },
        connect: () => {
          void flow.connectWallet().then(remember);
        },
        tryAgain: () => {
          void flow.begin().then(remember);
        },
        notNow: () => {
          expanded = false;
          show();
        },
      },
    },
    onOpened: () => {
      show();
    },
  });

  return {
    window: built,
    flow,
    asked,
    chosen,
    // Enough turns of the microtask queue for a whole check to settle. Every
    // stand-in resolves at once, so there is no timer to advance.
    settle: async () => {
      for (let turn = 0; turn < 24; turn += 1) {
        await Promise.resolve();
      }
    },
  };
}

function press(what: string): void {
  const node = document.querySelector(`[data-age-lock="${what}"]`);
  if (node === null) {
    throw new Error(`there is no ${what} control on the card`);
  }
  (node as HTMLElement).click();
}

function shopCard(): HTMLElement {
  return document.querySelector(`.vg-al .vg-sw-card`) as HTMLElement;
}

function body(): string {
  return document.querySelector('.vg-al__body')?.textContent ?? '';
}

function state(): string {
  return document.querySelector('.vg-al')?.getAttribute('data-state') ?? '';
}

let open: ServiceWindow | null = null;

beforeEach(() => {
  document.body.replaceChildren();
});

afterEach(() => {
  open?.dispose();
  open = null;
});

describe('nothing asks the wallet anything until the player does', () => {
  it('asks nothing while the page is only built', () => {
    const { asked, window: built } = page();
    open = built;
    expect(asked).toEqual([]);
  });

  it('asks nothing when the window opens', () => {
    const { asked, window: built } = page();
    open = built;
    built.open();
    expect(asked).toEqual([]);
  });

  it('asks nothing when a service is chosen', () => {
    const { asked, chosen, window: built } = page();
    open = built;
    built.open();
    (document.querySelector('[data-service-id="market-data"]') as HTMLElement).click();
    expect(chosen).toEqual(['market-data']);
    expect(asked).toEqual([]);
  });
});

describe('the first press reads, and costs nothing', () => {
  it('explains, loads the library, and begins no check', async () => {
    const { asked, window: built, settle } = page();
    open = built;
    built.open();

    shopCard().click();
    await settle();

    expect(body()).toBe(TEXTS.explanation);
    // Our own JavaScript, and nothing else: no route, no session, no anchor.
    expect(asked).toEqual(['prepare']);
    expect(asked).not.toContain('begin');
    expect(asked).not.toContain('ability');
  });

  it('collapses again on Not now, having asked for nothing more', async () => {
    const { asked, window: built, settle } = page();
    open = built;
    built.open();
    shopCard().click();
    await settle();

    press('not-now');

    expect(state()).toBe('locked');
    expect(asked).toEqual(['prepare']);
  });
});

describe('connecting, and then proving', () => {
  it('connects on its own control and shows the shortened account', async () => {
    const { asked, window: built, settle } = page();
    open = built;
    built.open();
    shopCard().click();
    await settle();

    press('connect');
    await settle();

    expect(asked).toContain('ability');
    expect(asked).toContain('connect');
    // Still nothing of the server's: connecting is deliberately in front of
    // beginning, so an unconnected wallet cannot cost an anchor.
    expect(asked).not.toContain('begin');
    expect(document.querySelector('.vg-sw-badge')?.textContent).toBe('4JPY…rCsG');
    expect(document.body.innerHTML).not.toContain(ACCOUNT);
  });

  it('offers Prove once connected, and runs the whole check', async () => {
    const { asked, window: built, settle } = page();
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();

    press('prove');
    await settle();

    expect(asked).toContain('begin');
    expect(asked).toContain('requestProof');
    expect(asked).toContain('finish');
    expect(state()).toBe('unlocked');
    expect(body()).toBe(TEXTS.unlockedBody);

    const link = document.querySelector('.vg-al__record a') as HTMLAnchorElement;
    expect(link.href).toContain(TRANSACTION);
    expect(link.textContent).toContain(TEXTS.viewRecordLabel);
    expect(document.querySelector('.vg-al__coming-soon')?.textContent).toBe(TEXTS.comingSoon);
  });

  it('shows the real step on the card while the wallet is being waited on', async () => {
    let release = (): void => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { window: built, settle, flow } = page({ holdProof: held });
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();

    press('prove');
    await settle();

    // The prompt is open and nothing has answered, so this is the one step the
    // card is really on — the line comes from the flow and not from a timer.
    expect(flow.step().step).toBe('wallet');
    expect(state()).toBe('proving');
    expect(body()).toContain(STEP_LINES.wallet);
    expect(document.querySelector('.vg-al__dot')).not.toBeNull();
    expect(document.querySelectorAll('.vg-al__button')).toHaveLength(0);

    release();
    await settle();

    expect(state()).toBe('unlocked');
  });
});

describe('what the player is told when it does not pass', () => {
  it('says no proof was shared when the wallet declines', async () => {
    const { window: built, settle } = page({ proof: { answered: 'declined' } });
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();
    press('prove');
    await settle();

    expect(state()).toBe('message');
    expect(body()).toBe(MESSAGES.noProof);
    expect(document.querySelector('[data-age-lock="try-again"]')).toBeNull();
  });

  it('says nothing was decided when the server cannot answer', async () => {
    const { window: built, settle } = page({
      begun: { begun: 'unreachable', reason: 'the server could not be reached' },
    });
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();
    press('prove');
    await settle();

    expect(body()).toBe(MESSAGES.unavailable);
    expect(document.querySelector('[data-age-lock="try-again"]')).not.toBeNull();
  });

  it("does not unlock when the server's own gate says locked", async () => {
    const { window: built, settle } = page({ state: { known: 'yes', state: 'locked' } });
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();
    press('prove');
    await settle();

    expect(state()).not.toBe('unlocked');
    expect(body()).toBe(MESSAGES.unavailable);
  });

  it('runs the check again on Try again', async () => {
    const {
      asked,
      window: built,
      settle,
    } = page({
      begun: { begun: 'refused', reason: 'too many age checks are in flight' },
    });
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();
    press('prove');
    await settle();

    const before = asked.filter((one) => one === 'begin').length;
    press('try-again');
    await settle();

    expect(asked.filter((one) => one === 'begin').length).toBe(before + 1);
  });
});

describe('the Market data report is never in the way', () => {
  it('can still be chosen with a check half-run', async () => {
    const { chosen, window: built, settle } = page();
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();

    (document.querySelector('[data-service-id="market-data"]') as HTMLElement).click();

    expect(chosen).toEqual(['market-data']);
    expect(built.isOpen()).toBe(false);
  });
});

describe('a pass does not depend on the window staying open', () => {
  it('is still unlocked when the window is reopened', async () => {
    const { window: built, settle } = page();
    open = built;
    built.open();
    shopCard().click();
    await settle();
    press('connect');
    await settle();
    press('prove');
    built.close();
    await settle();

    built.open();

    expect(state()).toBe('unlocked');
    expect(body()).toBe(TEXTS.unlockedBody);
  });
});
