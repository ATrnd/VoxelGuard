/**
 * An age check as a sequence of named waits, with a way out of each.
 *
 * **Every wait is its own step and none of them is blank.** An age check has
 * four of them and they are not alike: a few hundred milliseconds of
 * JavaScript, several seconds of chain, however long a person takes to read a
 * prompt, and a round trip to the server. A single spinner over all four tells
 * somebody nothing, and the longest of them — the chain — looks exactly like a
 * frozen page if it is not named. So each step says what is being waited on.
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
 * accurate rather than comforting — see {@link describeStop}.
 *
 * See openspec/changes/age-proof-browser/specs/dev-round-page/spec.md.
 */

import type { AgeOutcome, GateState } from '@voxel-guard/shared-types';

// Imported directly rather than through the services barrel, as `order-ref`
// and `trust-log` are: the barrel is for what the game layer reaches, and
// nothing but this panel needs an age check.
import type { AgeCheckPort } from '../services/age-check';
import type { ProofAnswer, WalletPort } from '../services/wallet';

/**
 * What has been spent by the time a check stopped.
 *
 * Three values, because two would have to lie about the middle one. The server
 * submits the request anchor and then waits for it to finalise, so a check that
 * stopped *during* that wait may or may not have paid a fee — and the page
 * cannot tell which. Saying `possibly` is the honest answer; saying `nothing`
 * would be a false reassurance and saying `yes` would be a false alarm.
 */
export type AgeSpend = 'nothing' | 'possibly' | 'yes';

/**
 * Where a check has got to.
 *
 * `preparing`, `recording`, `wallet` and `checking` are the four waits, in
 * order. Each is a state the panel renders with a label, so there is no moment
 * at which it shows nothing.
 */
export type AgeStep =
  /** The panel is open and nothing has begun. The library may be loading. */
  | { readonly step: 'ready'; readonly libraryReady: boolean }
  /** Waiting for the proof library, if the panel's head start was not enough. */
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

/** Short, written here. Never a server's or a wallet's own words. */
const WHY = {
  cancelled: 'you cancelled the age check',
  absent: 'no Concordium wallet extension is installed',
  tooOld: 'the wallet installed cannot answer this kind of request',
  declined: 'the request was declined in the wallet',
  /** Refusing to connect a site says nothing about anybody's age. */
  connectionDeclined: 'the wallet was not connected to this site',
  noConnection: 'the wallet did not answer the request to connect',
  /**
   * The one stop a player can act on, so it says what to do.
   *
   * Every other message here describes a state; this one gives an instruction,
   * because the remedy is a window the player can see and close. Saying only
   * "the wallet did not answer" — which is what happened on 2026-12-04 — is
   * true and leaves them with nothing to try.
   */
  promptOpen:
    'the wallet already has a window open and would not show another — close the open Concordium Wallet window, then try again',
} as const;

/**
 * What a stopped check says, including what it does not claim.
 *
 * The second sentence is the point of the whole module. A player who cancels
 * after the request was recorded has still paid for it, and a page that said
 * "cancelled" and stopped there would be letting them believe otherwise.
 */
export function describeStop(stop: Extract<AgeStep, { readonly step: 'stopped' }>): string {
  const spent =
    stop.spend === 'yes'
      ? ' The request was already recorded on chain and that cannot be undone; the age check itself is abandoned and the server will let it expire.'
      : stop.spend === 'possibly'
        ? ' The request may already have been recorded on chain, in which case that part cannot be undone; the age check itself is abandoned and the server will let it expire.'
        : ' Nothing was recorded on chain and nothing was spent.';
  return `${stop.why}.${spent}`;
}

/** What each step says while it is being waited on. */
export function describeStep(step: AgeStep): string {
  switch (step.step) {
    case 'ready':
      return step.libraryReady
        ? 'ready — press begin to prove your age'
        : 'ready — the proof library is still loading, which the first press will wait for';
    case 'preparing':
      return 'preparing the check — loading the proof library';
    case 'connecting':
      return 'connect your wallet — approve the connection in the extension if it asks';
    case 'recording':
      return 'recording the request on chain — this takes several seconds, and is the chain rather than the page';
    case 'wallet':
      return 'waiting for your wallet — approve or decline the request in the extension';
    case 'checking':
      return 'checking the proof — the server is judging it';
    case 'done':
      return step.outcome.outcome === 'passed'
        ? 'passed — the server judged the proof and it holds'
        : step.outcome.outcome === 'failed'
          ? `failed — ${step.outcome.reason}`
          : `could not be checked — ${step.outcome.reason}`;
    case 'stopped':
      return describeStop(step);
  }
}

export type AgePanel = {
  /** Where the check has got to. */
  readonly step: () => AgeStep;
  /** What the server last said about the feature's lock, or `null` if unasked. */
  readonly gate: () => GateState | null;
  /**
   * Open the panel: start the library downloading and ask the gate nothing.
   *
   * **Begins no session and spends nothing.** The only thing it causes is a
   * fetch of our own JavaScript.
   */
  readonly open: () => Promise<void>;
  /** Run a whole check, step by step. Never throws. */
  readonly begin: () => Promise<void>;
  /** Abandon the check. Does nothing once the proof has been sent. */
  readonly cancel: () => void;
  /** Ask the server whether the feature is locked, for this session. */
  readonly refreshGate: () => Promise<void>;
};

export function createAgePanel(parts: {
  readonly checks: AgeCheckPort;
  readonly wallet: WalletPort;
  /** Told whenever anything changes, so a page can redraw. */
  readonly changed: () => void;
}): AgePanel {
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
   * the panel answers immediately rather than leaving somebody looking at a
   * wait they have already abandoned. The flow then carries on far enough to
   * learn more — a `begin` that was in flight may come back successful, which
   * means the anchor is on the chain and final — and when it does, the claim is
   * **sharpened**: `nothing` may become `possibly` and `possibly` may become
   * `yes`. It is never relaxed the other way, because the one direction that
   * would be a lie is telling somebody a fee was not spent after telling them
   * it might have been.
   */
  const stop = (why: string, spend: AgeSpend, byPlayer = false): void => {
    const already = step.step === 'stopped' ? step.spend : null;
    show({
      step: 'stopped',
      why: already === null ? why : step.step === 'stopped' ? step.why : why,
      spend: already === null ? spend : sharper(already, spend),
      cancelled: already === null ? byPlayer : step.step === 'stopped' && step.cancelled,
    });
  };

  /** True when the run should stop here because Cancel was pressed. */
  const stopHere = (spend: AgeSpend): boolean => {
    if (!cancelled) {
      return false;
    }
    stop(WHY.cancelled, spend, true);
    return true;
  };

  const open = async (): Promise<void> => {
    cancelled = false;
    session = null;
    gate = null;
    show({ step: 'ready', libraryReady: false });
    // The head start. No route is called, so no session begins and nothing is
    // spent; a visitor who opens the panel and closes it again has cost the
    // facilitator nothing.
    const ready = await checks.prepare();
    // Only if the panel is still idle: a press that arrived while this was
    // loading has already moved the step on, and overwriting it would put the
    // panel back to `ready` in the middle of a check.
    if (step.step === 'ready') {
      show({ step: 'ready', libraryReady: ready });
    }
  };

  const begin = async (): Promise<void> => {
    cancelled = false;
    session = null;

    // Named even when the library is already there, so the sequence a player
    // sees is the same every time rather than one step shorter when a cache
    // happened to be warm.
    show({ step: 'preparing' });
    if (!(await checks.prepare())) {
      stop('the proof library could not be loaded', 'nothing');
      return;
    }
    if (stopHere('nothing')) {
      return;
    }

    // Nothing has been asked of the server yet, so a wallet that cannot answer
    // is found out before a fee is spent rather than after.
    const ability = await wallet.ability();
    if (ability === 'absent') {
      stop(WHY.absent, 'nothing');
      return;
    }
    if (ability === 'too-old') {
      stop(WHY.tooOld, 'nothing');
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
        stop(WHY.connectionDeclined, 'nothing');
        return;
      }
      if (connection === 'prompt-open') {
        // Nothing has been asked of the server yet, so this costs nothing —
        // which is the whole value of connecting before beginning.
        stop(WHY.promptOpen, 'nothing');
        return;
      }
      if (connection === 'no-answer') {
        stop(WHY.noConnection, 'nothing');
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
      stop(begun.reason, begun.begun === 'refused' ? 'possibly' : 'nothing');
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
      stop(whyNotAProof(answer), 'yes');
      return;
    }

    // The proof is going to the server. Cancel is no longer offered: the
    // judgement is happening and an answer is coming whatever the page does.
    show({ step: 'checking' });
    const judged = await checks.finish(begun.session, proof);
    if (judged.judged !== 'yes') {
      stop(judged.reason, 'yes');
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
    // Said at once rather than at the next await, so the panel never looks
    // like it ignored the press. The spend is whatever this step has reached.
    stop(WHY.cancelled, spendAt(step.step), true);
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

  return { step: () => step, gate: () => gate, open, begin, cancel, refreshGate };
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

/** Why a wallet's answer was not a proof, in our own words. */
function whyNotAProof(answer: ProofAnswer): string {
  switch (answer.answered) {
    case 'declined':
      return WHY.declined;
    case 'absent':
      return WHY.absent;
    case 'too-old':
      return WHY.tooOld;
    case 'prompt-open':
      return WHY.promptOpen;
    case 'no-answer':
      return answer.reason;
    case 'proof':
      // Unreachable: the caller checks for a proof before asking this.
      return 'the wallet answered with a proof';
  }
}
