/**
 * An age check as a sequence of named waits, with a way out of each.
 *
 * **Every wait is its own step and none of them is blank.** An age check has
 * five of them and they are not alike: a few hundred milliseconds of
 * JavaScript, a connection a person may have to approve, several seconds of
 * chain, however long a person takes to read a prompt, and a round trip to the
 * server. A single spinner over all five tells somebody nothing, and the
 * longest of them — the chain — looks exactly like a frozen page if it is not
 * named. So each step says what is being waited on.
 *
 * **Cancel is offered until the proof is sent, and not after.** Before that
 * point abandoning costs nothing more than what has already been spent; after
 * it, the server is judging and the answer is coming whatever the page does.
 *
 * **Cancelling does not undo a spent anchor, and this module will not pretend
 * it does.** Beginning a check writes a `register-data` transaction and pays a
 * fee for it; that is on the chain for good. What cancelling does is abandon
 * the session, which the server expires on its own. {@link AgeSpend} is how a
 * stopped check says which of those is true, so the message a player reads is
 * accurate rather than comforting.
 *
 * **Why this lives in `services` and not in `dev`.** It was the dev harness's
 * own module until 2026-12-07, which made it unreachable from the game page:
 * `eslint.config.mjs` gives a non-dev entry file `game`, `services`, `assets`,
 * `shared`, `scene` and `ui` and never `dev`. It is lifted here, unchanged in
 * behaviour, so the player-facing lock and the harness drive **one** machine —
 * the one nine real anchors have already exercised. Copying it would have given
 * the player steps no by-hand round has ever run.
 *
 * **It owns the sequence; it does not own the words.** A {@link AgeStep} carries
 * a structured {@link AgeStopCause} precisely so that two views can word the
 * same stop differently: the harness says "the request was declined in the
 * wallet", and the player-facing card says what
 * `docs/visual-spec/11-age-lock.md` decision 5 says. `wallet-connection`'s
 * requirement that the words shown are the caller's is the rule being obeyed.
 * {@link AgeStep.why} is kept for the harness, which has said those words since
 * `age-proof-browser`.
 *
 * See openspec/specs/age-proof, openspec/specs/age-gate and
 * openspec/specs/wallet-connection.
 */

import type { AgeOutcome, GateState } from '@voxel-guard/shared-types';

import type { AgeCheckPort } from './age-check';
import type { ProofAnswer, WalletPort } from './wallet';
import type { AgeAnswer, AgeSpend, AgeStopCause, AgeWait } from '../shared/index';

/**
 * The vocabulary is `shared`, because `ui` may not see this layer.
 *
 * Re-exported so a caller that already has the flow does not need to know where
 * the names live. One declaration, in `web/src/shared/age-answer.ts`.
 */
export type { AgeAnswer, AgeSpend, AgeStopCause, AgeWait };

/**
 * Where a check has got to.
 *
 * `preparing`, `connecting`, `recording`, `wallet` and `checking` are the five
 * waits, in order. Each is a state a view renders with a label, so there is no
 * moment at which it shows nothing.
 */
export type AgeStep =
  /** The flow is open and nothing has begun. The library may be loading. */
  | { readonly step: 'ready'; readonly libraryReady: boolean }
  /** Waiting for the proof library, if the head start was not enough. */
  | { readonly step: 'preparing' }
  /**
   * Connecting this site to the wallet, which may prompt.
   *
   * Before the server is asked anything, and that order is the whole point —
   * see the note on `WalletConnection`. A by-hand round paid for an anchor and
   * then waited for a prompt that never opened, because the site had never
   * been connected.
   */
  | { readonly step: 'connecting' }
  /** The server is writing the request anchor and waiting for the chain. */
  | { readonly step: 'recording' }
  /** The request is with the wallet, and a person is reading it. */
  | { readonly step: 'wallet' }
  /** The proof has gone to the server, which is judging it. */
  | { readonly step: 'checking' }
  /** The server judged it. Whatever it said. */
  | { readonly step: 'done'; readonly outcome: AgeOutcome }
  /** It stopped before a verdict: cancelled, declined, or something was wrong. */
  | {
      readonly step: 'stopped';
      /** What happened, to branch on. */
      readonly cause: AgeStopCause;
      /**
       * The server's or the wallet's own words, where it had any.
       *
       * Never shown as it stands by the player-facing card, which says what the
       * brief says. Kept because an operator reading the harness wants the real
       * reason and not our paraphrase of it.
       */
      readonly detail: string | null;
      /** The harness's short reason. Prose: never branched on. */
      readonly why: string;
      readonly spend: AgeSpend;
      /** True only when the player pressed Cancel, as opposed to anything else. */
      readonly cancelled: boolean;
    };

/** The steps a Cancel control is offered at: everything before the proof goes. */
const CANCELLABLE: readonly AgeStep['step'][] = ['preparing', 'connecting', 'recording', 'wallet'];

export function canCancel(step: AgeStep): boolean {
  return CANCELLABLE.includes(step.step);
}

/**
 * Short, written here. Never a server's or a wallet's own words.
 *
 * These are the harness's sentences, unchanged since `age-proof-browser`. The
 * player-facing card does not use them — it maps {@link AgeStopCause} to the
 * brief's own wording instead.
 */
const WHY: Readonly<
  Record<
    Exclude<
      AgeStopCause,
      | 'proof-no-answer'
      | 'begin-refused'
      | 'begin-unreachable'
      | 'judge-unreadable'
      | 'judge-unreachable'
    >,
    string
  >
> = {
  cancelled: 'you cancelled the age check',
  library: 'the proof library could not be loaded',
  'wallet-absent': 'no Concordium wallet extension is installed',
  'wallet-too-old': 'the wallet installed cannot answer this kind of request',
  'proof-declined': 'the request was declined in the wallet',
  /** Refusing to connect a site says nothing about anybody's age. */
  'connect-declined': 'the wallet was not connected to this site',
  'connect-no-answer': 'the wallet did not answer the request to connect',
  /**
   * The one stop a player can act on, so it says what to do.
   *
   * Every other message here describes a state; this one gives an
   * instruction, because the remedy is a window the player can see and close.
   * Saying only "the wallet did not answer" — which is what happened on
   * 2026-12-04 — is true and leaves them with nothing to try.
   */
  'prompt-open':
    'the wallet already has a window open and would not show another — close the open Concordium Wallet window, then try again',
};

/** The harness's short reason for a cause, with the far side's own words where there are some. */
export function whyStopped(cause: AgeStopCause, detail: string | null): string {
  switch (cause) {
    case 'proof-no-answer':
    case 'begin-refused':
    case 'begin-unreachable':
    case 'judge-unreadable':
    case 'judge-unreachable':
      // The far side said something specific; passing it on beats paraphrasing
      // it, and a view that must not show it has `cause` to branch on instead.
      return detail ?? 'the age check stopped';
    default:
      return WHY[cause];
  }
}

/**
 * A step as whoever is drawing it needs it: flattened, and deciding nothing.
 *
 * The one place an `AgeOutcome` is read to produce an {@link AgeAnswer}, which
 * is why it is here and not in `shared` — that layer may not import
 * `@voxel-guard/shared-types`. Mechanical on purpose: every branch is a
 * projection and none of them chooses a state or a sentence. That choice is the
 * card's, over the answer, as a pure function.
 */
export function answerOf(step: AgeStep): AgeAnswer {
  switch (step.step) {
    case 'ready':
      return { answer: 'idle', libraryReady: step.libraryReady };
    case 'preparing':
    case 'connecting':
    case 'recording':
    case 'wallet':
    case 'checking':
      return { answer: 'waiting', wait: step.step };
    case 'done': {
      const outcome = step.outcome;
      switch (outcome.outcome) {
        case 'passed':
          return { answer: 'passed', transaction: outcome.anchorTransaction };
        case 'failed':
          return { answer: 'failed' };
        case 'unavailable':
          return { answer: 'unavailable' };
        default: {
          // A fourth outcome should be a compile error here rather than a
          // silently blank card, as `PaymentResult` learned the hard way.
          const unreached: never = outcome;
          throw new Error(`an age outcome this module does not know: ${JSON.stringify(unreached)}`);
        }
      }
    }
    case 'stopped':
      return { answer: 'stopped', cause: step.cause };
  }
}

export type AgeFlow = {
  /** Where the check has got to. */
  readonly step: () => AgeStep;
  /** What the server last said about the feature's lock, or `null` if unasked. */
  readonly gate: () => GateState | null;
  /**
   * Open the flow: start the library downloading and ask the gate nothing.
   *
   * **Begins no session and spends nothing.** The only thing it causes is a
   * fetch of our own JavaScript.
   */
  readonly open: () => Promise<void>;
  /**
   * Connect the wallet and stop there. Never throws, and **spends nothing**.
   *
   * Its own entry point because the age lock offers Connect wallet as its own
   * control — `docs/visual-spec/11-age-lock.md` decision 2 — and a player who
   * has not connected yet should be able to do that without a check beginning
   * and an anchor being paid for. {@link begin} still connects when it has to,
   * so calling this first is an option rather than a requirement.
   */
  readonly connectWallet: () => Promise<void>;
  /** Run a whole check, step by step. Never throws. */
  readonly begin: () => Promise<void>;
  /** Abandon the check. Does nothing once the proof has been sent. */
  readonly cancel: () => void;
  /** Ask the server whether the feature is locked, for this session. */
  readonly refreshGate: () => Promise<void>;
};

export function createAgeFlow(parts: {
  readonly checks: AgeCheckPort;
  readonly wallet: WalletPort;
  /** Told whenever anything changes, so a view can redraw. */
  readonly changed: () => void;
}): AgeFlow {
  const { checks, wallet, changed } = parts;

  let step: AgeStep = { step: 'ready', libraryReady: false };
  let gate: GateState | null = null;
  /** The session this run is using, so the gate can be asked about it. */
  let session: string | null = null;
  /**
   * Set by Cancel, read after every await.
   *
   * A flag rather than an abort signal because the two things being waited on
   * cannot be aborted: a server that is waiting for a block will keep waiting,
   * and a wallet prompt belongs to the extension. What cancelling can do is
   * stop the page going further and refuse to submit what arrives late — which
   * is what it does.
   */
  let cancelled = false;

  const show = (next: AgeStep): void => {
    step = next;
    changed();
  };

  /**
   * Stop, and never soften what was spent.
   *
   * A cancel reports the spend it can see *at the moment it is pressed*, so
   * the view answers immediately rather than leaving somebody looking at a
   * wait they have already abandoned. The flow then carries on far enough to
   * learn more — a `begin` that was in flight may come back successful, which
   * means the anchor is on the chain and final — and when it does, the claim is
   * **sharpened**: `nothing` may become `possibly` and `possibly` may become
   * `yes`. It is never relaxed the other way, because the one direction that
   * would be a lie is telling somebody a fee was not spent after telling them
   * it might have been.
   */
  const stop = (
    cause: AgeStopCause,
    spend: AgeSpend,
    options: { readonly detail?: string | null; readonly byPlayer?: boolean } = {},
  ): void => {
    const detail = options.detail ?? null;
    const byPlayer = options.byPlayer ?? false;
    if (step.step === 'stopped') {
      // Already stopped: the first answer stands and only the spend sharpens.
      const first = step;
      show({ ...first, spend: sharper(first.spend, spend) });
      return;
    }
    show({
      step: 'stopped',
      cause,
      detail,
      why: whyStopped(cause, detail),
      spend,
      cancelled: byPlayer,
    });
  };

  /** True when the run should stop here because Cancel was pressed. */
  const stopHere = (spend: AgeSpend): boolean => {
    if (!cancelled) {
      return false;
    }
    stop('cancelled', spend, { byPlayer: true });
    return true;
  };

  const open = async (): Promise<void> => {
    cancelled = false;
    session = null;
    gate = null;
    show({ step: 'ready', libraryReady: false });
    // The head start. No route is called, so no session begins and nothing is
    // spent; a visitor who opens the flow and closes it again has cost the
    // facilitator nothing.
    const ready = await checks.prepare();
    // Only if the flow is still idle: a press that arrived while this was
    // loading has already moved the step on, and overwriting it would put the
    // flow back to `ready` in the middle of a check.
    if (step.step === 'ready') {
      show({ step: 'ready', libraryReady: ready });
    }
  };

  const connectWallet = async (): Promise<void> => {
    cancelled = false;
    const libraryReady = step.step === 'ready' ? step.libraryReady : false;

    // Shown before anything is asked, so a second attempt after a stop is not
    // swallowed by the first stop's answer — `stop` keeps the first within a
    // run, on purpose, and this is where a new run starts.
    show({ step: 'connecting' });

    const ability = await wallet.ability();
    if (ability === 'absent') {
      stop('wallet-absent', 'nothing');
      return;
    }
    if (ability === 'too-old') {
      stop('wallet-too-old', 'nothing');
      return;
    }

    if (!(await wallet.connected())) {
      const connection = await wallet.connect();
      if (connection === 'declined') {
        stop('connect-declined', 'nothing');
        return;
      }
      if (connection === 'prompt-open') {
        stop('prompt-open', 'nothing');
        return;
      }
      if (connection === 'no-answer') {
        stop('connect-no-answer', 'nothing');
        return;
      }
    }

    // Connected, and nothing has been asked of the server: back to where a
    // check can be begun from.
    show({ step: 'ready', libraryReady });
  };

  const begin = async (): Promise<void> => {
    cancelled = false;
    session = null;

    // Named even when the library is already there, so the sequence a player
    // sees is the same every time rather than one step shorter when a cache
    // happened to be warm.
    show({ step: 'preparing' });
    if (!(await checks.prepare())) {
      stop('library', 'nothing');
      return;
    }
    if (stopHere('nothing')) {
      return;
    }

    // Nothing has been asked of the server yet, so a wallet that cannot answer
    // is found out before a fee is spent rather than after.
    const ability = await wallet.ability();
    if (ability === 'absent') {
      stop('wallet-absent', 'nothing');
      return;
    }
    if (ability === 'too-old') {
      stop('wallet-too-old', 'nothing');
      return;
    }
    if (stopHere('nothing')) {
      return;
    }

    // **Before the server is asked for anything.** An extension that is
    // installed and able will still never open for a site it has not been
    // connected to, and a check begun first has already paid for an anchor by
    // the time that silence happens.
    show({ step: 'connecting' });
    if (!(await wallet.connected())) {
      const connection = await wallet.connect();
      if (connection === 'declined') {
        stop('connect-declined', 'nothing');
        return;
      }
      if (connection === 'prompt-open') {
        // Nothing has been asked of the server yet, so this costs nothing —
        // which is the whole value of connecting before beginning.
        stop('prompt-open', 'nothing');
        return;
      }
      if (connection === 'no-answer') {
        stop('connect-no-answer', 'nothing');
        return;
      }
    }
    if (stopHere('nothing')) {
      return;
    }

    show({ step: 'recording' });
    const begun = await checks.begin();
    if (begun.begun !== 'yes') {
      // A refusal may or may not have paid for an anchor — the server submits
      // one and then waits for it, and this side cannot see which happened.
      stop(
        begun.begun === 'refused' ? 'begin-refused' : 'begin-unreachable',
        begun.begun === 'refused' ? 'possibly' : 'nothing',
        {
          detail: begun.reason,
        },
      );
      return;
    }
    session = begun.session;
    // From here the anchor is on the chain and final: every stop below says so.
    if (stopHere('yes')) {
      return;
    }

    show({ step: 'wallet' });
    const answer = await wallet.requestProof(begun.request);
    if (stopHere('yes')) {
      // Cancelled while the prompt was open. If the wallet answered anyway,
      // the answer is dropped rather than submitted: the player said stop.
      return;
    }
    const proof = proofOf(answer);
    if (proof === null) {
      const notAProof = causeOfNoProof(answer);
      stop(notAProof.cause, 'yes', { detail: notAProof.detail });
      return;
    }

    // The proof is going to the server. Cancel is no longer offered: the
    // judgement is happening and an answer is coming whatever the page does.
    show({ step: 'checking' });
    const judged = await checks.finish(begun.session, proof);
    if (judged.judged !== 'yes') {
      stop(judged.judged === 'unreadable' ? 'judge-unreadable' : 'judge-unreachable', 'yes', {
        detail: judged.reason,
      });
      return;
    }

    show({ step: 'done', outcome: judged.outcome });
    // The lock comes from the server, never from the outcome just seen.
    await refreshGate();
  };

  const cancel = (): void => {
    if (!canCancel(step)) {
      // After the proof has gone, and before anything has begun, there is
      // nothing to cancel. Pressing it is not an error; it simply does nothing.
      return;
    }
    cancelled = true;
    // Said at once rather than at the next await, so the view never looks
    // like it ignored the press. The spend is whatever this step has reached.
    stop('cancelled', spendAt(step.step), { byPlayer: true });
  };

  const refreshGate = async (): Promise<void> => {
    if (session === null) {
      gate = null;
      changed();
      return;
    }
    const asked = await checks.state(session);
    gate = asked.known === 'yes' ? asked.state : null;
    changed();
  };

  return { step: () => step, gate: () => gate, open, connectWallet, begin, cancel, refreshGate };
}

/**
 * The more certain of two spend claims.
 *
 * Ordered, so "sharpen, never soften" is arithmetic rather than a rule to
 * remember: `nothing` < `possibly` < `yes`.
 */
function sharper(left: AgeSpend, right: AgeSpend): AgeSpend {
  const rank: Record<AgeSpend, number> = { nothing: 0, possibly: 1, yes: 2 };
  return rank[right] > rank[left] ? right : left;
}

/** What has been spent by the time this step is reached. */
function spendAt(step: AgeStep['step']): AgeSpend {
  if (step === 'preparing' || step === 'connecting') {
    // Nothing has been asked of the server yet, which is why connecting was
    // moved in front of it.
    return 'nothing';
  }
  // `recording` is the one in the middle: the fee may or may not have been
  // paid. Everything after it has certainly paid one.
  return step === 'recording' ? 'possibly' : 'yes';
}

/** The proof, or `null` when the wallet gave something else. */
function proofOf(answer: ProofAnswer): Parameters<AgeCheckPort['finish']>[1] | null {
  return answer.answered === 'proof' ? answer.presentation : null;
}

/** Which stop a wallet's non-proof answer is, in our own vocabulary. */
function causeOfNoProof(answer: ProofAnswer): {
  readonly cause: AgeStopCause;
  readonly detail: string | null;
} {
  switch (answer.answered) {
    case 'declined':
      return { cause: 'proof-declined', detail: null };
    case 'absent':
      return { cause: 'wallet-absent', detail: null };
    case 'too-old':
      return { cause: 'wallet-too-old', detail: null };
    case 'prompt-open':
      return { cause: 'prompt-open', detail: null };
    case 'no-answer':
      return { cause: 'proof-no-answer', detail: answer.reason };
    case 'proof':
      // Unreachable: the caller checks for a proof before asking this.
      return { cause: 'proof-no-answer', detail: 'the wallet answered with a proof' };
  }
}
