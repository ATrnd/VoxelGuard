/**
 * What the age lock shows, as a value, with no DOM anywhere near it.
 *
 * **Every answer maps here, and nowhere else.** Decision 5 of
 * `docs/visual-spec/11-age-lock.md` requires that each real answer gets exactly
 * one state and one plain message, and that an outage never reads as a refusal.
 * That is a decision, and a decision written into a page is a decision nobody
 * can test — both of `agent-card`'s by-hand bugs lived in exactly that gap, and
 * `agent-card-payment` closed it by making the payment row a pure function over
 * readable state. This is the same shape on purpose.
 *
 * **The input is the flow's own answer**, from `web/src/shared/age-answer.ts`,
 * which is where the names live precisely so that this layer can read them
 * without importing `services` — which `eslint.config.mjs` forbids, rightly: a
 * card must not be able to call a server.
 *
 * Every `switch` here is exhaustive with a `never` default, which is what makes
 * a new answer a compile error rather than a blank card.
 */

import { INSTALL_LINK_LABEL, INSTALL_URL, MESSAGES, STEP_LINES, TEXTS } from './age-lock-maths';
import { shortenTransaction } from './delivery-panel-maths';
import { explorerTransactionUrl } from './explorer-link';
import type { AgeAnswer, AgeStopCause } from '../shared/index';

/** The four controls the brief's States table offers, and nothing else. */
export type AgeLockButtonKind = 'prove' | 'connect' | 'try-again' | 'not-now';

export type AgeLockButton = {
  readonly kind: AgeLockButtonKind;
  readonly label: string;
  /** The one drawn as the window's primary button. At most one per state. */
  readonly primary: boolean;
};

/** The pill in the card's corner: amber while locked, green once proven. */
export type AgeLockPill = {
  readonly label: string;
  readonly tone: 'amber' | 'green';
};

/**
 * The link to the request anchor, built by the one explorer helper.
 *
 * `shortened` is for reading; `href` is always built from the whole hash. The
 * transaction is the **request** anchor's — decision 6 — and nothing here
 * calls it an audit anchor, because the audit anchor never reaches a browser.
 */
export type AgeLockRecord = {
  readonly shortened: string;
  readonly href: string;
  readonly label: string;
};

export type AgeLockState =
  'locked' | 'explaining' | 'connecting' | 'proving' | 'unlocked' | 'message';

export type AgeLockView = {
  readonly state: AgeLockState;
  readonly pill: AgeLockPill | null;
  /** The one line of body text this state shows. Never empty. */
  readonly body: string;
  /** The blinking dot, shown only while something is really being waited on. */
  readonly dot: boolean;
  readonly buttons: readonly AgeLockButton[];
  readonly record: AgeLockRecord | null;
  /** The shop's own "Coming soon", shown once the lock is open. */
  readonly comingSoon: string | null;
  /** Only the no-extension message carries a link. */
  readonly install: { readonly label: string; readonly href: string } | null;
};

export type AgeLockSnapshot = {
  /** Whether the player has opened the area. The card's own business. */
  readonly expanded: boolean;
  /** Whether the wallet is connected for this page session. */
  readonly connected: boolean;
  readonly answer: AgeAnswer;
  /**
   * What the server last said about the lock, or `null` if it could not say.
   *
   * A boolean rather than a `GateState`, because `ui` may not import
   * `@voxel-guard/shared-types` and a second copy of that union is not worth a
   * nicer-reading field.
   */
  readonly gateUnlocked: boolean | null;
};

const LOCK_PILL: AgeLockPill = Object.freeze({ label: TEXTS.lockBadge, tone: 'amber' });
const UNLOCKED_PILL: AgeLockPill = Object.freeze({ label: TEXTS.unlockedPill, tone: 'green' });

function button(kind: AgeLockButtonKind, primary: boolean): AgeLockButton {
  const label =
    kind === 'prove'
      ? TEXTS.proveLabel
      : kind === 'connect'
        ? TEXTS.connectLabel
        : kind === 'try-again'
          ? TEXTS.tryAgainLabel
          : TEXTS.notNowLabel;
  return { kind, label, primary };
}

/** The locked card: what the window draws before anybody presses anything. */
function locked(): AgeLockView {
  return {
    state: 'locked',
    pill: LOCK_PILL,
    body: TEXTS.lockedBody,
    dot: false,
    buttons: [button('prove', true)],
    record: null,
    comingSoon: null,
    install: null,
  };
}

/** A message state: a sentence, and a way on from it. */
function message(
  body: string,
  options: { readonly retry: boolean; readonly install?: boolean } = { retry: false },
): AgeLockView {
  return {
    state: 'message',
    pill: LOCK_PILL,
    body,
    dot: false,
    buttons: options.retry
      ? [button('try-again', true), button('not-now', false)]
      : [button('not-now', false)],
    record: null,
    comingSoon: null,
    install: options.install === true ? { label: INSTALL_LINK_LABEL, href: INSTALL_URL } : null,
  };
}

/**
 * Which message a stop becomes, and whether trying again is offered.
 *
 * **Try again is offered where trying again can help**, which is decision 5's
 * own test and worth spelling out because it is a judgement:
 *
 * - the three messages that *say* "then try again" offer it, because a player
 *   who installs, updates or closes a window has changed the thing that failed;
 * - an unanswered or declined **connection** offers it, because nothing was
 *   spent and nothing was asked of the server;
 * - an **outage** offers it, because nothing was decided;
 * - a **declined proof** does not. The player made a choice, the card says the
 *   shop stays locked, and the way back is Not now and then Prove I'm 18+ —
 *   which is the same two presses without a button that invites an accidental
 *   second anchor.
 * - a **proof the wallet never answered** does, because that is a fault rather
 *   than a choice.
 */
function fromStop(cause: AgeStopCause): AgeLockView {
  switch (cause) {
    case 'cancelled':
      // Unreachable from this card, which offers no Cancel — only the harness
      // does. Collapsing to locked is the honest drawing of "nothing happened"
      // and invents no sentence for a control that is not there.
      return locked();
    case 'library':
      return message(MESSAGES.unavailable, { retry: true });
    case 'wallet-absent':
      return message(MESSAGES.absent, { retry: true, install: true });
    case 'wallet-too-old':
      return message(MESSAGES.tooOld, { retry: true });
    case 'connect-declined':
    case 'connect-no-answer':
      return message(MESSAGES.notConnected, { retry: true });
    case 'prompt-open':
      return message(MESSAGES.promptOpen, { retry: true });
    case 'proof-declined':
      return message(MESSAGES.noProof, { retry: false });
    case 'proof-no-answer':
      return message(MESSAGES.noProof, { retry: true });
    case 'begin-refused':
    case 'begin-unreachable':
    case 'judge-unreadable':
    case 'judge-unreachable':
      return message(MESSAGES.unavailable, { retry: true });
    default: {
      const unreached: never = cause;
      throw new Error(`an age stop this card does not know: ${String(unreached)}`);
    }
  }
}

/** The unlocked card, with the request anchor's link where there is one. */
function unlocked(transaction: string | null): AgeLockView {
  const href = explorerTransactionUrl(transaction);
  const shortened = shortenTransaction(transaction);
  return {
    state: 'unlocked',
    pill: UNLOCKED_PILL,
    body: TEXTS.unlockedBody,
    dot: false,
    buttons: [],
    // A transaction that is not a transaction hides its line rather than
    // linking to nothing: `explorerTransactionUrl` answers null for anything
    // that is not 64 hex characters, so a bad value cannot be spliced into a URL.
    record:
      href === null || shortened === null
        ? null
        : { shortened, href, label: TEXTS.viewRecordLabel },
    comingSoon: TEXTS.comingSoon,
    install: null,
  };
}

/**
 * The whole of the brief's States table, as one function over one snapshot.
 *
 * Six states out, and every input that can produce each of them.
 */
export function ageLockView(snapshot: AgeLockSnapshot): AgeLockView {
  if (!snapshot.expanded) {
    return locked();
  }
  const { answer } = snapshot;
  switch (answer.answer) {
    case 'idle':
      return {
        state: 'explaining',
        pill: LOCK_PILL,
        body: TEXTS.explanation,
        dot: false,
        buttons: snapshot.connected
          ? [button('prove', true), button('not-now', false)]
          : [button('connect', true), button('not-now', false)],
        record: null,
        comingSoon: null,
        install: null,
      };
    case 'waiting':
      return {
        // Connecting is its own state in the brief's table, and it is the one
        // wait that is about the wallet rather than about the check.
        state: answer.wait === 'connecting' ? 'connecting' : 'proving',
        pill: LOCK_PILL,
        body: answer.wait === 'connecting' ? TEXTS.connectingBody : STEP_LINES[answer.wait],
        dot: true,
        buttons: [],
        record: null,
        comingSoon: null,
        install: null,
      };
    case 'passed':
      // **The server stays the authority.** A pass is the server's own answer,
      // so it unlocks — unless the gate it was then asked about says `locked`,
      // which means the session has expired or the server has restarted and the
      // unlock genuinely is not there any more. `age-gate` says an unlock is
      // earned and never claimed, so the card does not claim one it was told it
      // does not have.
      return snapshot.gateUnlocked === false
        ? message(MESSAGES.unavailable, { retry: true })
        : unlocked(answer.transaction);
    case 'failed':
      return message(MESSAGES.failed, { retry: false });
    case 'unavailable':
      return message(MESSAGES.unavailable, { retry: true });
    case 'stopped':
      return fromStop(answer.cause);
    default: {
      const unreached: never = answer;
      throw new Error(`an age answer this card does not know: ${JSON.stringify(unreached)}`);
    }
  }
}
