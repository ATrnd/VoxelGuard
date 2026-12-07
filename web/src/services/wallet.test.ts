/**
 * That a wallet's five ways of saying no stay five, and that none is an age.
 *
 * The assertion the whole file exists for is the compile-time one near the top:
 * a `ProofAnswer` cannot be passed where an `AgeOutcome` is expected. Every
 * other case here is one of the ways a wallet declines, told apart — because
 * the mistake worth preventing is a player being told their proof failed when
 * what actually happened was that their extension is old, or that they pressed
 * cancel, or that nothing was ever asked.
 */

import type { WalletApi } from '@concordium/browser-wallet-api-helpers';
import type { VerificationRequestV1, VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome } from '@voxel-guard/shared-types';
import { describe, expect, it, vi } from 'vitest';

import {
  createWalletPort,
  type FindWallet,
  type ProofAnswer,
  type WalletAbility,
  type WalletConnection,
} from './wallet';

/**
 * A wallet's answer is not an age, and the compiler says so.
 *
 * Both directions, because a brand that only worked one way would still let the
 * wrong value through on the return trip. If either of these ever compiles, the
 * shapes have drifted into each other and a wallet's refusal can be reported as
 * a verdict about a player.
 */
function neitherIsTheOther(): void {
  const answer: ProofAnswer = { answered: 'declined' };
  const outcome: AgeOutcome = { outcome: 'failed', reason: 'the proof did not hold' };

  // @ts-expect-error a wallet's answer may never be read as an age outcome
  const asOutcome: AgeOutcome = answer;
  // @ts-expect-error an age outcome may never be read as a wallet's answer
  const asAnswer: ProofAnswer = outcome;

  void asOutcome;
  void asAnswer;
}

/** A request, opaque here: what one *is* is the server's business. */
const REQUEST = {} as VerificationRequestV1.Type;

/** A presentation shaped the way the wallet produces one. */
const PRESENTATION = {
  presentationContext: { type: 'ConcordiumContextInformationV1' },
  verifiableCredential: [{ credentialSubject: { statement: [] } }],
} as unknown as VerifiablePresentationV1.Type;

/**
 * A provider, with only the parts this module touches.
 *
 * `asked` records whether the wallet was asked anything, which is how the
 * "no prompt is shown" assertions are made: a provider that was never called
 * cannot have prompted anybody.
 */
function providerThat(options: {
  readonly offersV1?: boolean;
  readonly answers?: 'proof' | 'declined' | 'throws' | 'hangs' | 'nonsense' | 'prompt-open';
  readonly connects?: 'yes' | 'declined' | 'prompt-open';
  /** The already-selected account. Absent means the site has never connected. */
  readonly selected?: string;
  /** The wallet throws when asked which account it has. */
  readonly selectedThrows?: boolean;
}): WalletApi & { readonly asked: () => number } {
  let asked = 0;
  const api: Partial<WalletApi> & { asked: () => number } = { asked: () => asked };

  /**
   * The extension's own words, verbatim.
   *
   * Copied from the console on 2026-12-04 rather than paraphrased: the message
   * is the only signal there is for this failure — the extension attaches no
   * code to it — so a test that invented its own wording would prove nothing
   * about the string the matcher has to survive.
   */
  const promptOpen = (): Promise<never> =>
    Promise.reject(new Error('Another prompt is already open'));

  /**
   * What the extension already has selected, if anything.
   *
   * **Deliberately not counted in `asked`**: this call shows no prompt, which
   * is the whole reason the port may make it before anybody has pressed
   * anything — so counting it would make the "nothing was asked of the player"
   * assertions mean the opposite of what they say.
   */
  api.getMostRecentlySelectedAccount = (): Promise<string | undefined> =>
    options.selectedThrows === true
      ? Promise.reject(new Error('the extension broke'))
      : Promise.resolve(options.selected);

  api.requestAccounts = (): Promise<string[]> => {
    asked += 1;
    switch (options.connects) {
      case 'declined':
        return Promise.reject(Object.assign(new Error('User rejected'), { code: 4001 }));
      case 'prompt-open':
        return promptOpen();
      default:
        return Promise.resolve(['an-account']);
    }
  };

  if (options.offersV1 !== false) {
    api.requestVerifiablePresentationV1 = (): Promise<VerifiablePresentationV1.Type> => {
      asked += 1;
      switch (options.answers) {
        case 'declined':
          return Promise.reject(Object.assign(new Error('User rejected'), { code: 4001 }));
        case 'throws':
          return Promise.reject(new Error('the extension broke'));
        case 'hangs':
          return new Promise<VerifiablePresentationV1.Type>(() => {
            // Never settles. The deadline is what ends this.
          });
        case 'nonsense':
          return Promise.resolve('a proof, honestly' as unknown as VerifiablePresentationV1.Type);
        case 'prompt-open':
          return promptOpen();
        default:
          return Promise.resolve(PRESENTATION);
      }
    };
  }

  return api as WalletApi & { readonly asked: () => number };
}

/** Finding that provider, or nothing at all. */
function finding(wallet: WalletApi | null): FindWallet {
  return () => Promise.resolve(wallet);
}

describe('the shapes', () => {
  it('keep a wallet answer and an age outcome apart', () => {
    // The compile-time assertion above is the test; this runs it so the file
    // cannot be deleted as unused.
    expect(neitherIsTheOther).not.toThrow();
  });

  it('name every way a wallet can answer, and no more', () => {
    const every: readonly ProofAnswer['answered'][] = [
      'proof',
      'declined',
      'no-answer',
      'absent',
      'too-old',
      // Added 2026-12-04. The guard did its job: adding the member broke this
      // line and `whyNotAProof`'s switch, which is how both got revisited.
      'prompt-open',
    ];

    // A seventh member added without this list being revisited fails to
    // compile, which sends whoever adds it to every reader that switches on an
    // answer.
    const covered: ProofAnswer['answered'] extends (typeof every)[number] ? true : false = true;
    expect(covered).toBe(true);
    expect(new Set(every).size).toBe(6);
  });
});

describe('what a wallet can do', () => {
  it('answers absent when there is no extension', async () => {
    expect(await createWalletPort(finding(null)).ability()).toBe<WalletAbility>('absent');
  });

  it('answers too-old for an extension without the anchored entrypoint', async () => {
    const port = createWalletPort(finding(providerThat({ offersV1: false })));

    expect(await port.ability()).toBe<WalletAbility>('too-old');
  });

  it('tells too-old apart from absent, because the remedy differs', async () => {
    const absent = await createWalletPort(finding(null)).ability();
    const old = await createWalletPort(finding(providerThat({ offersV1: false }))).ability();

    // One installs a wallet; the other updates one. Saying "install a wallet"
    // to somebody who has one is the mistake this prevents.
    expect(absent).not.toBe(old);
  });

  it('answers able for an extension that offers it', async () => {
    const port = createWalletPort(finding(providerThat({})));

    expect(await port.ability()).toBe<WalletAbility>('able');
  });

  it('asks the wallet nothing, so no player is prompted', async () => {
    const wallet = providerThat({});
    await createWalletPort(finding(wallet)).ability();

    // A player should be able to find out there is nothing to ask without
    // being asked anything.
    expect(wallet.asked()).toBe(0);
  });
});

/**
 * The account, added on 2026-12-07 for the age lock's connected badge.
 *
 * It is the value `connected` was already fetching and throwing away. What
 * matters here is that asking for it prompts nobody, that "none" and "could not
 * say" are both nothing rather than a guess, and that it says nothing about an
 * age.
 */
describe('which account the site is connected to', () => {
  const ACCOUNT = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';

  it('answers the account when there is one', async () => {
    const port = createWalletPort(finding(providerThat({ selected: ACCOUNT })));

    expect(await port.account()).toBe(ACCOUNT);
  });

  it('answers nothing when the site has never been connected', async () => {
    const port = createWalletPort(finding(providerThat({})));

    expect(await port.account()).toBeNull();
  });

  it('answers nothing when there is no extension at all', async () => {
    expect(await createWalletPort(finding(null)).account()).toBeNull();
  });

  it('answers nothing when the wallet throws, rather than throwing on', async () => {
    const port = createWalletPort(finding(providerThat({ selectedThrows: true })));

    expect(await port.account()).toBeNull();
  });

  it('prompts nobody', async () => {
    const wallet = providerThat({ selected: ACCOUNT });
    await createWalletPort(finding(wallet)).account();

    // `getMostRecentlySelectedAccount` shows no window, which is what makes
    // this safe to ask before a player has pressed anything.
    expect(wallet.asked()).toBe(0);
  });

  it('agrees with whether it is connected, because it is the same question', async () => {
    const wallets = [
      { name: 'an account', options: { selected: ACCOUNT } },
      { name: 'none', options: {} },
      { name: 'a throw', options: { selectedThrows: true } },
    ];

    for (const { name, options } of wallets) {
      const port = createWalletPort(finding(providerThat(options)));
      const account = await port.account();

      expect(await port.connected(), name).toBe(account !== null);
    }
  });

  it('says nothing about an age', async () => {
    const port = createWalletPort(finding(providerThat({ selected: ACCOUNT })));
    const account = (await port.account()) ?? '';

    // An address, and nothing shaped like a verdict or a date of birth.
    expect(account).toBe(ACCOUNT);
    for (const word of ['passed', 'failed', 'age', '18']) {
      expect(account.toLowerCase(), word).not.toContain(word);
    }
  });
});

describe('asking for a proof', () => {
  it('answers with the proof the wallet produced', async () => {
    const port = createWalletPort(finding(providerThat({})));

    const answer = await port.requestProof(REQUEST);

    expect(answer).toEqual({ answered: 'proof', presentation: PRESENTATION });
  });

  it('carries the proof unchanged, the very object the wallet gave', async () => {
    const port = createWalletPort(finding(providerThat({})));

    const answer = await port.requestProof(REQUEST);

    if (answer.answered !== 'proof') {
      throw new Error('a proof was expected');
    }
    // Identity, not equality: nothing was rebuilt, reshaped or filtered on the
    // way through.
    expect(answer.presentation).toBe(PRESENTATION);
  });

  it('reports a declined prompt as declined', async () => {
    const port = createWalletPort(finding(providerThat({ answers: 'declined' })));

    expect(await port.requestProof(REQUEST)).toEqual({ answered: 'declined' });
  });

  it('reports a wallet that threw as not answering', async () => {
    const port = createWalletPort(finding(providerThat({ answers: 'throws' })));

    expect(await port.requestProof(REQUEST)).toEqual({
      answered: 'no-answer',
      reason: 'the wallet did not answer the request',
    });
  });

  it('reports a wallet that never answers as not answering, and stops waiting', async () => {
    const port = createWalletPort(finding(providerThat({ answers: 'hangs' })), 10, 20);

    expect(await port.requestProof(REQUEST)).toEqual({
      answered: 'no-answer',
      reason: 'the wallet did not answer in time',
    });
  });

  it('reports an answer that is not a proof as not answering', async () => {
    const port = createWalletPort(finding(providerThat({ answers: 'nonsense' })));

    // Not submitted and blamed on the player: a wallet answering nonsense is
    // the wallet's problem, and the server would read a malformed proof as a
    // failed check.
    expect(await port.requestProof(REQUEST)).toEqual({
      answered: 'no-answer',
      reason: 'the wallet answered with something that is not a proof',
    });
  });

  it('tells declining apart from not answering', async () => {
    const declined = await createWalletPort(
      finding(providerThat({ answers: 'declined' })),
    ).requestProof(REQUEST);
    const threw = await createWalletPort(finding(providerThat({ answers: 'throws' }))).requestProof(
      REQUEST,
    );

    // Telling somebody "you declined" when they never saw a prompt is the
    // mistake this prevents.
    expect(declined.answered).not.toBe(threw.answered);
  });

  it('calls an unrecognisable rejection not-answering rather than declined', async () => {
    const port = createWalletPort(finding(providerThat({ answers: 'throws' })));

    // Biased on purpose: of the two possible mistakes, claiming a player
    // declined something they never saw is the worse one.
    expect((await port.requestProof(REQUEST)).answered).toBe('no-answer');
  });

  it('asks nothing of a wallet that cannot answer, and says so', async () => {
    const wallet = providerThat({ offersV1: false });
    const port = createWalletPort(finding(wallet));

    expect(await port.requestProof(REQUEST)).toEqual({ answered: 'too-old' });
    // No prompt a player would then watch fail.
    expect(wallet.asked()).toBe(0);
  });

  it('asks nothing when there is no wallet, and says so', async () => {
    expect(await createWalletPort(finding(null)).requestProof(REQUEST)).toEqual({
      answered: 'absent',
    });
  });

  /**
   * The wallet already has a window open.
   *
   * Found by hand on 2026-12-04: a previous check's extension window was still
   * showing its own success, and the extension refused everything asked after
   * it. The console said why; the page could only say the wallet had not
   * answered — true, and leaving the player with nothing to try.
   */
  describe('a prompt that could not open', () => {
    it('is its own answer, not a wallet that did not answer', async () => {
      const port = createWalletPort(finding(providerThat({ answers: 'prompt-open' })));

      expect(await port.requestProof(REQUEST)).toEqual({ answered: 'prompt-open' });
    });

    it('is not a decline, because no prompt was ever shown', async () => {
      const blocked = await createWalletPort(
        finding(providerThat({ answers: 'prompt-open' })),
      ).requestProof(REQUEST);
      const declined = await createWalletPort(
        finding(providerThat({ answers: 'declined' })),
      ).requestProof(REQUEST);

      expect(blocked.answered).not.toBe(declined.answered);
    });

    it('passes on none of the extension’s own words', async () => {
      const port = createWalletPort(finding(providerThat({ answers: 'prompt-open' })));

      // The member is the whole answer. The words a player reads are the
      // caller's, as they are for every other way of not getting a proof.
      expect(JSON.stringify(await port.requestProof(REQUEST))).not.toContain('Another prompt');
    });

    it('is recognised when connecting, before anything has been spent', async () => {
      const port = createWalletPort(finding(providerThat({ connects: 'prompt-open' })));

      // This is the path that matters most: connecting happens before the
      // server is asked to begin, so recognising it here costs no anchor.
      expect(await port.connect()).toBe<WalletConnection>('prompt-open');
    });

    it('is not a declined connection either', async () => {
      const blocked = await createWalletPort(
        finding(providerThat({ connects: 'prompt-open' })),
      ).connect();
      const declined = await createWalletPort(
        finding(providerThat({ connects: 'declined' })),
      ).connect();

      expect(blocked).not.toBe(declined);
      expect(declined).toBe<WalletConnection>('declined');
    });

    it('says nothing about an age, on either path', async () => {
      const port = createWalletPort(finding(providerThat({ answers: 'prompt-open' })));
      const asText = JSON.stringify([await port.requestProof(REQUEST), await port.connect()]);

      expect(asText).not.toContain('passed');
      expect(asText).not.toContain('failed');
      expect(asText).not.toContain('age');
    });
  });

  it('never throws, whatever the wallet does', async () => {
    const everyWay: readonly (
      'proof' | 'declined' | 'throws' | 'hangs' | 'nonsense' | 'prompt-open'
    )[] = ['proof', 'declined', 'throws', 'hangs', 'nonsense', 'prompt-open'];

    for (const answers of everyWay) {
      const port = createWalletPort(finding(providerThat({ answers })), 10, 20);
      await expect(port.requestProof(REQUEST)).resolves.toBeDefined();
    }
    await expect(createWalletPort(finding(null)).requestProof(REQUEST)).resolves.toBeDefined();
  });

  it('says nothing about an age, on any path', async () => {
    const ways: readonly FindWallet[] = [
      finding(null),
      finding(providerThat({ offersV1: false })),
      finding(providerThat({ answers: 'declined' })),
      finding(providerThat({ answers: 'throws' })),
      finding(providerThat({ answers: 'nonsense' })),
      finding(providerThat({ answers: 'prompt-open' })),
    ];

    for (const find of ways) {
      const answer = await createWalletPort(find, 10, 20).requestProof(REQUEST);
      const asText = JSON.stringify(answer);

      expect(asText).not.toContain('passed');
      expect(asText).not.toContain('failed');
      expect(asText).not.toContain('unavailable');
      expect(asText).not.toContain('age');
      expect(asText).not.toMatch(/\d{8}/);
    }
  });

  it('leaves no timer behind when the wallet answers in time', async () => {
    const cleared = vi.spyOn(globalThis, 'clearTimeout');
    const port = createWalletPort(finding(providerThat({})));

    await port.requestProof(REQUEST);

    // A page must not be kept awake because somebody was asked about their age
    // once.
    expect(cleared).toHaveBeenCalled();
    cleared.mockRestore();
  });
});
