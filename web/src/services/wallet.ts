/**
 * The browser's link to a Concordium wallet extension.
 *
 * **It carries a proof and decides nothing.** The server owns every judgement
 * about an age check — whether a proof holds, whether a feature is unlocked —
 * and nothing here forms a second opinion. What this module is for is the part
 * the server cannot do: asking a wallet, and telling apart the ways a wallet
 * can say no.
 *
 * **Why six answers and not two.** `present` or `absent` is not enough, and
 * collapsing any pair of these produces something untrue to tell somebody:
 *
 * - absent and too-old collapsed → "install a wallet", said to somebody who has
 *   one;
 * - declined and no-answer collapsed → "you declined", said to somebody who was
 *   never shown a prompt;
 * - prompt-open and no-answer collapsed → "the wallet did not answer", said to
 *   somebody whose wallet is waiting for them in another window. That one was
 *   said for real on 2026-12-04, and it cost an anchor;
 * - **any of them collapsed into an age outcome** → a player told their proof
 *   failed because their extension is old.
 *
 * The last is the one that matters, and it is why {@link ProofAnswer} is not an
 * `AgeOutcome` and cannot be passed where one is expected — see
 * `wallet.test.ts`, which proves it rather than asking anybody to remember it.
 * It is the same reasoning the server's three-result outcome rests on, applied
 * one layer out.
 *
 * **It holds no key and signs nothing.** It never has; every transaction an age
 * check causes is the server's, signed by the server's own account. There is
 * nothing here to sign with, and `wallet.source.test.ts` keeps it that way.
 *
 * **The SDK is imported for types only.** `import type` is erased, so nothing
 * here pulls the SDK's WebAssembly into a bundle. That matters because this is
 * the `services` layer, which ships: reconstructing a request from JSON is a
 * runtime SDK call and belongs to whoever has one to reconstruct, not here.
 *
 * See openspec/changes/age-proof-browser/specs/wallet-connection/spec.md.
 */

import { detectConcordiumProvider } from '@concordium/browser-wallet-api-helpers';
import type { WalletApi } from '@concordium/browser-wallet-api-helpers';
import type { VerificationRequestV1, VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';

/**
 * What a wallet extension can do for an anchored proof request.
 *
 * `too-old` is kept apart from `absent` because what a player must do about
 * each is different: one installs a wallet, the other updates one.
 *
 * **Being able is not the same as being connected** — see
 * {@link WalletPort.connected}. An installed, modern extension that has never
 * been connected to this site is `able` and will still answer nothing.
 */
export type WalletAbility = 'able' | 'too-old' | 'absent';

/**
 * Whether this site may talk to the wallet at all.
 *
 * **Found by a by-hand round on 2026-12-04, at the cost of a wasted anchor.**
 * An extension that is installed and offers the right entrypoint will, for a
 * site it has never been connected to, simply never open — the request goes
 * nowhere, no prompt appears, and nothing is logged. From the page's side that
 * is indistinguishable from a wallet that did not answer, and by the time it
 * happens the server has already written and paid for a request anchor.
 *
 * So connecting is its own question, asked **before** the server is asked for
 * anything. `declined` is kept apart from everything else for the usual
 * reason: a player who refuses to connect a site has said nothing whatever
 * about how old they are.
 *
 * `prompt-open` is the other finding of 2026-12-04 — see
 * {@link promptAlreadyOpen}. It is the one member here a player can act on
 * directly, which is exactly why it must not be folded into `no-answer`.
 */
export type WalletConnection = 'connected' | 'declined' | 'no-answer' | 'prompt-open';

/**
 * What came back from asking a wallet for a proof.
 *
 * **None of these is an age.** A wallet that is missing, old, refused or silent
 * says nothing whatever about how old anybody is, and the only member carrying
 * anything is `proof` — which carries the wallet's answer unread.
 */
export type ProofAnswer =
  | {
      readonly answered: 'proof';
      /** Exactly what the wallet produced. Nothing is read out of it here. */
      readonly presentation: VerifiablePresentationV1.Type;
    }
  /** The player saw the prompt and said no. They are entitled to. */
  | { readonly answered: 'declined' }
  /**
   * The wallet threw, closed, never settled, or answered something that is not
   * a presentation. One answer with a reason rather than four, because nobody
   * branches on which: all of them mean "no usable proof, ask again", and none
   * of them is about the player.
   */
  | { readonly answered: 'no-answer'; readonly reason: string }
  /** No extension at all. Nothing was asked. */
  | { readonly answered: 'absent' }
  /** An extension, but not one that can answer an anchored request. */
  | { readonly answered: 'too-old' }
  /**
   * The extension already has a window open and will take no new prompt.
   *
   * **Its own member rather than a `no-answer` reason**, which is a departure
   * from the rule stated above, and the departure is the point: every other way
   * of not getting a proof leaves a player with nothing to do but try again,
   * and this one has a specific remedy — close the window the wallet already
   * has open. A reason string would say the same words, but a caller cannot
   * branch on a string, and this is the one answer where a caller *should*.
   */
  | { readonly answered: 'prompt-open' };

/** Short, written here, and never built from a wallet's own error. */
const REASONS = {
  threw: 'the wallet did not answer the request',
  timedOut: 'the wallet did not answer in time',
  unreadable: 'the wallet answered with something that is not a proof',
  notConnected: 'the wallet did not connect to this site',
} as const;

/**
 * How long to wait for the extension to inject itself, in milliseconds.
 *
 * The helpers' detector resolves at once when the provider is already there and
 * otherwise waits for its `concordium#initialized` event. Short, because this
 * answers a question a player is waiting on — "is there a wallet" — and a long
 * wait here is indistinguishable from a wallet that is not installed.
 */
export const WALLET_DETECT_MS = 2000;

/** How long to wait for a player to answer a prompt. Long: a person is reading. */
export const WALLET_PROMPT_MS = 180_000;

export type WalletPort = {
  /**
   * What the wallet can do, asking the wallet itself for nothing.
   *
   * No prompt is shown by this: it reads the injected provider and looks at
   * which entrypoints it offers. A player should be able to find out there is
   * nothing to ask without being asked anything.
   */
  readonly ability: () => Promise<WalletAbility>;
  /**
   * Whether this site is already connected, asking the player nothing.
   *
   * `getMostRecentlySelectedAccount` resolves with an account or with nothing
   * and shows no prompt, which is what makes this safe to call before anybody
   * has pressed anything.
   */
  readonly connected: () => Promise<boolean>;
  /**
   * Which account this site is connected to, or `null`.
   *
   * The same call {@link connected} makes, with its answer kept rather than
   * reduced to a boolean: `getMostRecentlySelectedAccount` shows no prompt, so
   * this is safe before anybody has pressed anything. **Added for the age
   * lock's connected badge** — `docs/visual-spec/11-age-lock.md` decision 1
   * shows the account shortened to its first four and last four characters, and
   * the port was discarding the one value that could produce it.
   *
   * An account address is public and the player's own. It says nothing about
   * anybody's age, it is not a key, and nothing here signs with it.
   */
  readonly account: () => Promise<string | null>;
  /**
   * Connect this site to the wallet, prompting if it is not connected already.
   *
   * Resolves at once when the connection has been accepted before. **Call this
   * before the server is asked to begin a check**: a check begun against an
   * unconnected wallet pays for an anchor and then waits for a prompt that
   * never opens.
   */
  readonly connect: () => Promise<WalletConnection>;
  /**
   * Put an anchored request to the wallet and answer what came back.
   *
   * Never throws. Every way of not getting a proof becomes one of
   * {@link ProofAnswer}'s members, for the reason `verification.ts` gives about
   * verdicts: a caller that has to catch cannot be relied on to.
   */
  readonly requestProof: (request: VerificationRequestV1.Type) => Promise<ProofAnswer>;
};

/**
 * Finding the provider, or `null`.
 *
 * Injected so a test can stand in a provider without a browser, and so this
 * module reads no global of its own.
 */
export type FindWallet = (timeoutMs: number) => Promise<WalletApi | null>;

/** The real one: the helpers' detector, with its rejection read as absence. */
export const findInjectedWallet: FindWallet = async (timeoutMs) => {
  try {
    return await detectConcordiumProvider(timeoutMs);
  } catch {
    // The detector rejects with nothing at all when no provider appears. That
    // is not an error to report — it is the answer "there is no wallet".
    return null;
  }
};

/**
 * Whether this provider offers the entrypoint an anchored request needs.
 *
 * Checked by looking rather than by calling: a provider that predates
 * `requestVerifiablePresentationV1` simply does not have it, and asking a
 * wallet in order to find out whether it can be asked would show a player a
 * prompt to answer a question about their own software.
 *
 * Confirmed by hand on 2026-12-03 that the installed Concordium Wallet for Web
 * does have it; this is what happens for one that does not.
 */
function offersAnchoredRequests(wallet: WalletApi): boolean {
  return typeof wallet.requestVerifiablePresentationV1 === 'function';
}

export function createWalletPort(
  find: FindWallet = findInjectedWallet,
  detectMs: number = WALLET_DETECT_MS,
  promptMs: number = WALLET_PROMPT_MS,
): WalletPort {
  const ability = async (): Promise<WalletAbility> => {
    const wallet = await find(detectMs);
    if (wallet === null) {
      return 'absent';
    }
    return offersAnchoredRequests(wallet) ? 'able' : 'too-old';
  };

  const account = async (): Promise<string | null> => {
    const wallet = await find(detectMs);
    if (wallet === null) {
      return null;
    }
    try {
      // Shows no prompt: it reports what has already been connected, and
      // answers with nothing when that is nothing.
      return (await wallet.getMostRecentlySelectedAccount()) ?? null;
    } catch {
      return null;
    }
  };

  // One question, asked once: whether there is an account *is* whether one
  // comes back, so this reads the answer above rather than making the same
  // call a second time and risking the two disagreeing.
  const connected = async (): Promise<boolean> => (await account()) !== null;

  const connect = async (): Promise<WalletConnection> => {
    const wallet = await find(detectMs);
    if (wallet === null) {
      return 'no-answer';
    }
    const timer = giveUpAfter(promptMs);
    try {
      const answer = await Promise.race([
        wallet.requestAccounts().then(
          (accounts): WalletConnection =>
            // The API's own documentation says the list may be empty. An empty
            // list is a connection that grants nothing, so it is not connected.
            accounts.length > 0 ? 'connected' : 'declined',
          (error: unknown): WalletConnection =>
            // Asked before `declined`, because a blocked prompt is not a
            // refusal and the player never saw one.
            promptAlreadyOpen(error) ? 'prompt-open' : declined(error) ? 'declined' : 'no-answer',
        ),
        timer.expired,
      ]);
      return answer === 'timeout' ? 'no-answer' : answer;
    } finally {
      timer.stop();
    }
  };

  const requestProof = async (request: VerificationRequestV1.Type): Promise<ProofAnswer> => {
    const wallet = await find(detectMs);
    if (wallet === null) {
      return { answered: 'absent' };
    }
    if (!offersAnchoredRequests(wallet)) {
      // Asked for nothing: a wallet that cannot answer this must not be made
      // to show a player a prompt it will then fail.
      return { answered: 'too-old' };
    }

    const timer = giveUpAfter(promptMs);
    try {
      const answer = await Promise.race([
        wallet.requestVerifiablePresentationV1(request).then(
          (presentation): ProofAnswer =>
            isPresentation(presentation)
              ? { answered: 'proof', presentation }
              : { answered: 'no-answer', reason: REASONS.unreadable },
          (error: unknown): ProofAnswer =>
            // Before `declined` for the same reason as in `connect`: a prompt
            // that could not open is not a prompt somebody refused.
            promptAlreadyOpen(error)
              ? { answered: 'prompt-open' }
              : declined(error)
                ? { answered: 'declined' }
                : { answered: 'no-answer', reason: REASONS.threw },
        ),
        timer.expired,
      ]);
      return answer === 'timeout' ? { answered: 'no-answer', reason: REASONS.timedOut } : answer;
    } finally {
      // Nothing should keep a page's timers alive because somebody was asked
      // about their age once.
      timer.stop();
    }
  };

  return { ability, account, connected, connect, requestProof };
}

/**
 * Whether the wallet refused because it already has a window open.
 *
 * **Found by a by-hand round on 2026-12-04, and it cost an anchor.** A previous
 * check's extension window was still open — showing its own success — and the
 * extension then throws `Another prompt is already open` for anything asked
 * next. The console showed it; the page could only say the wallet had not
 * answered, which is true and useless: the player has an open window two
 * centimetres away and no reason to think closing it is the remedy.
 *
 * **Matched on the message, which is the only signal there is.** The extension
 * attaches no code to this one — it is not a user rejection, so 4001 does not
 * apply — so the text is all that distinguishes it. Matched loosely on "prompt"
 * near "already open" so a reworded message still lands, and the message itself
 * is never passed on: {@link ProofAnswer} carries a member, and the words a
 * player reads are the caller's.
 *
 * **Asked before {@link declined}.** The message contains none of the words
 * `declined` looks for today, so the order does not change the answer now — it
 * is fixed because a blocked prompt genuinely is not a refusal, and `declined`
 * is a loose text match that somebody will widen one day.
 */
function promptAlreadyOpen(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { message } = error as { readonly message?: unknown };
  return typeof message === 'string' && /prompt\b[\s\S]*already\s+open/i.test(message);
}

/**
 * Whether the wallet's rejection was the player saying no.
 *
 * The extension reports a declined prompt as a rejection, the same way it
 * reports a failure, so the two have to be told apart from what it threw. Read
 * by shape rather than by message text where possible, and the message is only
 * ever *tested*, never passed on — `REASONS` above is what a caller sees.
 *
 * **Biased towards `declined`'s opposite on purpose.** Anything not recognisably
 * a refusal is reported as the wallet not answering, because telling somebody
 * "you declined" when they never saw a prompt is the worse of the two mistakes.
 */
function declined(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { code, message } = error as { readonly code?: unknown; readonly message?: unknown };
  // The extension's user-rejection code, as every injected-provider API uses.
  if (code === 4001) {
    return true;
  }
  return typeof message === 'string' && /reject|declin|denied|cancel/i.test(message);
}

/**
 * Whether what came back looks like a presentation at all.
 *
 * Shape only, and deliberately shallow: whether a presentation is *valid* is
 * the server's question and asking it here would be the second opinion this
 * module exists not to have. What this rules out is a wallet answering
 * `undefined`, a string, or an empty object — each of which would otherwise be
 * submitted and read by the server as a malformed proof, blaming the player for
 * their wallet.
 */
function isPresentation(value: unknown): value is VerifiablePresentationV1.Type {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { verifiableCredential, presentationContext } = value as {
    readonly verifiableCredential?: unknown;
    readonly presentationContext?: unknown;
  };
  return Array.isArray(verifiableCredential) && presentationContext !== undefined;
}

/**
 * Our own deadline, and never a timer left behind.
 *
 * Written here rather than imported: `server/src/anchor.ts` exports one, and
 * the browser cannot import the server. The shape is the same and the reason is
 * the same — the reasons a wait ended are written locally, in words we chose.
 */
function giveUpAfter(ms: number): {
  readonly expired: Promise<'timeout'>;
  readonly stop: () => void;
} {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
    }, ms);
  });
  return {
    expired,
    stop: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    },
  };
}
