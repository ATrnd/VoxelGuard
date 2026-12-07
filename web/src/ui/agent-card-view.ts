/**
 * Everything the agent card shows, in each of its states, with no DOM in sight.
 *
 * One function, {@link cardViewModel}, over the brief's state table. The DOM
 * module renders what it returns and decides nothing itself, which is what lets
 * the whole table — every pill, title, body block and button, enabled or not —
 * be checked without a browser.
 *
 * Two rules shape the shape of this:
 *
 * - **Before a verdict, every agent's model is the same** but for its position
 *   word and its offer price. There is no field here for a name, an id or a
 *   claim that could be filled in early, which is a stronger guarantee than
 *   remembering not to fill one.
 * - **Nothing here reads a role.** The faces come from
 *   `agent-card-verdict.ts`, which is held to that by its own source test.
 *
 * See `docs/visual-spec/07-agent-card.md`, "States", and decision 14 in this
 * change's `design.md` for why the price is the one thing that differs.
 */

import type { Price, VerificationResult } from '../game/index';

import {
  isUnfinished,
  reasonFor,
  revealFrom,
  rowsFor,
  tallyFor,
  tallyLine,
  type CardReveal,
  type CheckRow,
} from './agent-card-verdict';
import { VIEW_PAYMENT_LABEL, explorerTransactionUrl } from './explorer-link';
import { formatAtomicAmount } from './service-window-maths';

/**
 * Where an agent stands, as far as its card is concerned.
 *
 * The three `paid-*` phases are the brief's three paid rows rather than one
 * `paid` with a delivery field beside it: the card says a different line and
 * offers a different button in each, so they are three states and naming them
 * so is what lets the table be checked row by row.
 */
export type CardPhase =
  | 'arrived'
  | 'checking'
  | 'answered'
  | 'refused'
  | 'paying'
  | 'payment-pending'
  | 'payment-unsure'
  | 'payment-failed'
  | 'paid-delivering'
  | 'paid-delivered'
  | 'paid-delivery-failed';

export type PillTone = 'amber' | 'green' | 'red' | 'muted';
export type ChipColour = 'silver' | 'gold' | 'red';

/** The three slots, in the words the brief uses. */
export const POSITION_WORDS: readonly string[] = Object.freeze(['left', 'centre', 'right']);

export function positionWord(slot: number): string {
  return POSITION_WORDS[slot] ?? 'centre';
}

export const NEUTRAL_TITLE = 'Agent';
export const IMPOSTOR_TITLE = 'Impostor';
export const UNKNOWN_TITLE = 'Unknown agent';
export const UNKNOWN_SUB_LINE = 'not in the Agent Registry';

/**
 * What a passed card's sub line says.
 *
 * Deliberately its own string rather than the first check row's label, which
 * reads the same today. The row is the result of one check; this is a statement
 * about who the agent is. Tying them together would make a change to either
 * silently rewrite the other.
 */
export const PASSED_SUB_LINE = 'Listed in the Agent Registry';

/** `Claims to be #1484` — an identity asserted, and not confirmed by anybody. */
export function claimsToBe(id: string): string {
  return `Claims to be #${id}`;
}

export const VERIFY_HINT = 'Verify before you pay.';
export const CHECKING_LABEL = 'Checking on chain';
export const CHECKING_ROW = "Checking the agent's record…";
export const PAYMENT_BLOCKED = 'payment blocked';
export const PAYMENT_BLOCKED_TOOLTIP = 'Payment needs a passed verification';
export const PAYMENT_PENDING_LINE = 'Payment sent, waiting for the chain to confirm it.';
export const PAID_LINE = 'Paid · report delivered';
export const PAID_DELIVERING_LINE = 'Paid · getting your report…';
export const PAID_DELIVERY_FAILED_LINE = "Paid · the report hasn't arrived yet.";
export const SERVICE_NAME = 'Market data report';

export const PAYING_LABEL = 'Paying…';
export const CHECK_AGAIN_LABEL = 'Check again';
export const TRY_AGAIN_LABEL = 'Try again';

/**
 * What the delivered paid card offers, and the only way the panel opens.
 *
 * Delivery never pops a panel over the scene — the brief's decision 1. The
 * report arriving puts this button on the card, and the player decides.
 */
export const OPEN_REPORT_LABEL = 'Open report';

/**
 * The one line a paying card shows.
 *
 * **There is deliberately nothing more honest to say.** The brief's first
 * version promised three step texts — "requesting the invoice…", "signing…",
 * "confirming on chain…" — and `07-agent-card.md` said the payment change would
 * map the real steps onto them. There are no real steps: `POST /pay` is a
 * single call that answers once the server has run the whole x402 round trip
 * and read the chain, and nothing reports progress through it. Animating three
 * texts on a timer would have been a lie about what this software knows, and
 * teaching the server to report progress buys a player nothing they can act on.
 *
 * So the three texts were removed from the brief rather than implemented. See
 * `docs/visual-spec/07b-payment.md`, decision 1.
 */
export function payingLine(price: string): string {
  return `Paying ${price} · waiting for the chain…`;
}

/**
 * The line for an answer that cannot say whether value moved.
 *
 * Its own text, and the reason it is not {@link paymentFailureReason}: that one
 * ends "You can try again", which is the wrong advice here. Paying again when
 * the first payment may already have gone through is how somebody pays twice,
 * so this sends them to Check again instead.
 */
export function paymentUnsureReason(reason: string): string {
  const trimmed = reason.trim().replace(/\.+$/, '');
  return `${trimmed}. Check again before paying again.`;
}

/**
 * The title: one piece of text, and which of the four it is.
 *
 * The `kind` is kept even though every case is now a plain string, because the
 * DOM marks it as a data attribute and the tests read it — "the title is
 * Impostor" is a different claim from "the title happens to say Impostor".
 *
 * It carried a second, struck-through piece until 2026-12-06: the claimed
 * identity used to sit crossed out in front of the word. The claim moved to the
 * sub line as "Claims to be #1484", which says the same thing in words instead
 * of in styling, so the title is a single string again.
 */
export type CardTitle = {
  readonly kind: 'neutral' | 'named' | 'impostor' | 'unknown';
  readonly text: string;
};

export interface CardFact {
  readonly term: string;
  readonly value: string;
}

export type CardButtonKind =
  'verify' | 'pay' | 'retry' | 'try-again' | 'check-again' | 'paying' | 'open-report' | 'send-away';

export interface CardButton {
  readonly kind: CardButtonKind;
  readonly label: string;
  readonly primary: boolean;
  readonly enabled: boolean;
  /** Shown beside a disabled Pay, and read as its title. */
  readonly note: string | null;
  readonly tooltip: string | null;
}

/** One link out of the card. Only ever a payment's transaction. */
export interface CardLink {
  readonly href: string;
  readonly label: string;
}

export interface CardViewModel {
  readonly pill: { readonly text: string; readonly tone: PillTone };
  readonly title: CardTitle;
  readonly subLine: string | null;
  readonly chip: ChipColour;
  readonly accessibleName: string;
  /** The section label above the body, where the brief gives one. */
  readonly label: string | null;
  readonly facts: readonly CardFact[] | null;
  readonly rows: readonly CheckRow[] | null;
  readonly tallyLine: string | null;
  readonly hint: string | null;
  readonly reason: string | null;
  /** The one line a paying card shows. See {@link payingLine}. */
  readonly payingLine: string | null;
  readonly doneLine: string | null;
  /**
   * Where the payment can be read on the explorer, when there is one.
   *
   * `null` whenever the outcome carries no transaction — or carries something
   * that is not a hash — because a link the explorer cannot resolve sends the
   * player looking and never tells them we have nothing to show.
   */
  readonly link: CardLink | null;
  /** Something is under way: the brief's blinking dot. */
  readonly busyDot: boolean;
  readonly buttons: readonly CardButton[];
  /** A failed check turns the card's own border red. */
  readonly failedBorder: boolean;
}

export interface CardInput {
  readonly slot: number;
  /** Whether this agent claimed an identity. Public from the moment it arrives. */
  readonly claimed: boolean;
  /** This agent's own offer, which is its own data and never a role's. */
  readonly offer: Price;
  readonly decimals: number;
  readonly phase: CardPhase;
  readonly result: VerificationResult | null;
  /** What went wrong, for the payment-failed and payment-unsure states. */
  readonly paymentError?: string | null;
  /**
   * The payment's transaction, when one is known.
   *
   * Passed in rather than derived: the card is handed what the runtime
   * reported, and {@link explorerTransactionUrl} decides whether it is a thing
   * worth linking to.
   */
  readonly transaction?: string | null;
}

/** `0.25 EUDemo`, in the same figure format the service window uses. */
export function formatOffer(offer: Price, decimals: number): string {
  return `${formatAtomicAmount(offer.amount, decimals)} ${offer.asset}`;
}

/**
 * A payment error, said once.
 *
 * The brief's small fix: an error that already ends in a full stop would read
 * "…rejected.. You can try again." if the two were simply concatenated.
 */
export function paymentFailureReason(error: string): string {
  const trimmed = error.trim().replace(/\.+$/, '');
  return `Payment failed: ${trimmed}. You can try again.`;
}

function sendAway(): CardButton {
  return Object.freeze({
    kind: 'send-away' as const,
    label: 'Send away',
    primary: false,
    enabled: true,
    note: null,
    tooltip: null,
  });
}

function checkAgain(): CardButton {
  return Object.freeze({
    kind: 'check-again' as const,
    label: CHECK_AGAIN_LABEL,
    primary: false,
    enabled: true,
    note: null,
    tooltip: null,
  });
}

/**
 * The payment's link, when there is a transaction worth linking to.
 *
 * The decision about what counts lives in `explorer-link.ts` and not here, so
 * the card has no opinion about what a transaction hash looks like.
 */
function paymentLink(transaction: string | null | undefined): CardLink | null {
  const href = explorerTransactionUrl(transaction);
  return href === null ? null : Object.freeze({ href, label: VIEW_PAYMENT_LABEL });
}

function blockedPay(price: string): CardButton {
  return Object.freeze({
    kind: 'pay' as const,
    label: `Pay ${price}`,
    primary: true,
    enabled: false,
    note: PAYMENT_BLOCKED,
    tooltip: PAYMENT_BLOCKED_TOOLTIP,
  });
}

/**
 * The registry's id for this agent, when the answer names one.
 *
 * Exported so the delivery panel reads it from here rather than reaching for
 * the same field a second time: "Delivered by Agent #1309" and the card's own
 * "Agent #1309" are the same claim, and one function is what makes it
 * impossible for them to disagree. It is the **verdict's** id and never the
 * identity the agent claimed — on a villain those differ, which is the game.
 */
export function namedId(result: VerificationResult | null): string | null {
  return result !== null && result.outcome !== 'unavailable' && result.tokenId !== null
    ? result.tokenId
    : null;
}

function titleFor(reveal: CardReveal, result: VerificationResult | null): CardTitle {
  const id = namedId(result);

  if (reveal === 'passed') {
    // A pass with nobody named — an older server — keeps the neutral title
    // rather than inventing one.
    return id === null
      ? Object.freeze({ kind: 'neutral' as const, text: NEUTRAL_TITLE })
      : Object.freeze({ kind: 'named' as const, text: `${NEUTRAL_TITLE} #${id}` });
  }

  if (reveal === 'impostor') {
    return Object.freeze({ kind: 'impostor' as const, text: IMPOSTOR_TITLE });
  }

  if (reveal === 'unknown') {
    return Object.freeze({ kind: 'unknown' as const, text: UNKNOWN_TITLE });
  }

  return Object.freeze({ kind: 'neutral' as const, text: NEUTRAL_TITLE });
}

/**
 * The sub line after a verdict: what was learned about this agent.
 *
 * A pass says it is in the registry. A caught impostor says what it *claimed*
 * to be, which is the only identity it ever had — and `null` when even that was
 * never confirmed, which happens for a claimed token the registry has no record
 * of. An unknown agent says it is in no registry at all.
 */
function verdictSubLine(reveal: CardReveal, result: VerificationResult | null): string | null {
  if (reveal === 'passed') {
    return PASSED_SUB_LINE;
  }

  if (reveal === 'impostor') {
    const id = namedId(result);
    return id === null ? null : claimsToBe(id);
  }

  if (reveal === 'unknown') {
    return UNKNOWN_SUB_LINE;
  }

  return null;
}

/**
 * What the card shows, for one agent, in one state.
 *
 * Ordered as the brief's table is, and every branch returns a whole model
 * rather than patching a shared one — which is what makes the sameness test
 * meaningful: two models are equal because every field was decided the same
 * way, not because nothing happened to differ.
 */
export function cardViewModel(input: CardInput): CardViewModel {
  const price = formatOffer(input.offer, input.decimals);
  const position = positionWord(input.slot);
  const facts: readonly CardFact[] = Object.freeze([
    Object.freeze({ term: 'Service', value: SERVICE_NAME }),
    Object.freeze({ term: 'Price', value: price }),
  ]);

  const unfinished = isUnfinished(input.result);
  const reveal = revealFrom(input.claimed, input.result);
  const beforeVerdict = input.phase === 'arrived' || input.phase === 'checking';

  const title = titleFor(reveal, input.result);

  const base = {
    title,
    subLine: beforeVerdict ? position : verdictSubLine(reveal, input.result),
    // Before a verdict a card is named by its position; after one it is named
    // by its title, whatever that turned out to be.
    accessibleName:
      beforeVerdict || reveal === 'unrevealed' ? `${NEUTRAL_TITLE}, ${position}` : title.text,
    label: null as string | null,
    facts: null as readonly CardFact[] | null,
    rows: null as readonly CheckRow[] | null,
    tallyLine: null as string | null,
    hint: null as string | null,
    reason: null as string | null,
    payingLine: null as string | null,
    doneLine: null as string | null,
    link: null as CardLink | null,
    busyDot: false,
    failedBorder: false,
  };

  // Before any check: identical for every agent but its position and price.
  if (input.phase === 'arrived') {
    return Object.freeze({
      ...base,
      pill: Object.freeze({ text: 'UNVERIFIED', tone: 'amber' as const }),
      chip: 'silver' as const,
      label: 'Offers',
      facts,
      hint: VERIFY_HINT,
      buttons: Object.freeze([
        Object.freeze({
          kind: 'verify' as const,
          label: 'Verify',
          primary: true,
          enabled: true,
          note: null,
          tooltip: null,
        }),
        sendAway(),
      ]),
    });
  }

  if (input.phase === 'checking') {
    return Object.freeze({
      ...base,
      pill: Object.freeze({ text: 'CHECKING', tone: 'amber' as const }),
      chip: 'silver' as const,
      label: CHECKING_LABEL,
      rows: Object.freeze([Object.freeze({ label: CHECKING_ROW, state: 'checking' as const })]),
      // No buttons at all: nothing may be done to an agent mid-check, and
      // Send away in particular is not offered while it is busy.
      buttons: Object.freeze([]),
    });
  }

  // A check that could not be completed is its own state, never a verdict.
  if (unfinished) {
    return Object.freeze({
      ...base,
      pill: Object.freeze({ text: 'CHECK UNAVAILABLE', tone: 'muted' as const }),
      chip: 'silver' as const,
      subLine: position,
      reason: reasonFor(reveal, true),
      buttons: Object.freeze([
        Object.freeze({
          kind: 'try-again' as const,
          label: 'Try again',
          primary: false,
          enabled: true,
          note: null,
          tooltip: null,
        }),
        sendAway(),
      ]),
    });
  }

  const rows = rowsFor(input.result);
  const tally = tallyLine(tallyFor(input.result));

  // A failed or refused agent: the rows, the reason, and a Pay that says why not.
  if (reveal === 'impostor' || reveal === 'unknown') {
    return Object.freeze({
      ...base,
      pill: Object.freeze({
        text: input.phase === 'refused' ? 'REFUSED' : 'FAILED',
        tone: 'red' as const,
      }),
      chip: 'red' as const,
      label: 'Checks',
      rows,
      tallyLine: tally,
      reason: reasonFor(reveal, false),
      failedBorder: true,
      buttons: Object.freeze([blockedPay(price), sendAway()]),
    });
  }

  // Everything below is a passed agent, in one of the payment states.
  const passedBase = {
    ...base,
    label: 'Checks' as string | null,
    rows,
    tallyLine: tally,
    facts,
    chip: 'gold' as const,
  };

  if (input.phase === 'paying') {
    return Object.freeze({
      ...passedBase,
      pill: Object.freeze({ text: 'PAYING', tone: 'amber' as const }),
      payingLine: payingLine(price),
      busyDot: true,
      // Not while busy: no Send away, so the player cannot walk away from
      // money that is in flight right now.
      buttons: Object.freeze([
        Object.freeze({
          kind: 'paying' as const,
          label: PAYING_LABEL,
          primary: true,
          enabled: false,
          note: null,
          tooltip: null,
        }),
      ]),
    });
  }

  if (input.phase === 'payment-pending') {
    return Object.freeze({
      ...passedBase,
      pill: Object.freeze({ text: 'PAYMENT PENDING', tone: 'amber' as const }),
      reason: PAYMENT_PENDING_LINE,
      // A pending answer carries its transaction, so there is something to go
      // and look at while waiting.
      link: paymentLink(input.transaction),
      // Not while busy either: this payment is unresolved, and money that may
      // have moved is not a thing to walk away from.
      buttons: Object.freeze([checkAgain()]),
    });
  }

  if (input.phase === 'payment-unsure') {
    return Object.freeze({
      ...passedBase,
      // Amber and PAYMENT PENDING, not a green VERIFIED: as far as the player
      // is concerned this payment is unfinished, and it is the one state where
      // paying again is the wrong move.
      pill: Object.freeze({ text: 'PAYMENT PENDING', tone: 'amber' as const }),
      reason: paymentUnsureReason(input.paymentError ?? ''),
      // **No Retry here, ever.** The outcome cannot say the money stayed put.
      buttons: Object.freeze([checkAgain()]),
    });
  }

  if (input.phase === 'payment-failed') {
    return Object.freeze({
      ...passedBase,
      // Still VERIFIED: the check held, and only the payment did not.
      pill: Object.freeze({ text: 'VERIFIED', tone: 'green' as const }),
      reason: paymentFailureReason(input.paymentError ?? ''),
      // Retry needs no permission from the server: a retry mints a reference of
      // its own, so the ledger — which is keyed by order — has never seen it,
      // and the round's rules do not count a payment that did not go through.
      // See this change's `design.md`, decision 4.
      buttons: Object.freeze([
        Object.freeze({
          kind: 'retry' as const,
          label: `Retry · ${price}`,
          primary: true,
          enabled: true,
          note: null,
          tooltip: null,
        }),
        sendAway(),
      ]),
    });
  }

  // The three paid rows. The pill stays PAID through all of them, delivery
  // included: a report that has not arrived is not a payment that failed, and
  // the player's money has definitely moved.
  if (
    input.phase === 'paid-delivering' ||
    input.phase === 'paid-delivered' ||
    input.phase === 'paid-delivery-failed'
  ) {
    const paid = {
      ...passedBase,
      pill: Object.freeze({ text: 'PAID', tone: 'green' as const }),
      link: paymentLink(input.transaction),
    };

    if (input.phase === 'paid-delivering') {
      return Object.freeze({
        ...paid,
        doneLine: PAID_DELIVERING_LINE,
        busyDot: true,
        buttons: Object.freeze([sendAway()]),
      });
    }

    if (input.phase === 'paid-delivery-failed') {
      return Object.freeze({
        ...paid,
        doneLine: PAID_DELIVERY_FAILED_LINE,
        buttons: Object.freeze([
          Object.freeze({
            kind: 'try-again' as const,
            label: TRY_AGAIN_LABEL,
            primary: false,
            enabled: true,
            note: null,
            tooltip: null,
          }),
          sendAway(),
        ]),
      });
    }

    // Delivered: and only now does Open report appear. There is nothing to
    // open until the report has arrived, and nothing opens by itself.
    return Object.freeze({
      ...paid,
      doneLine: PAID_LINE,
      buttons: Object.freeze([
        Object.freeze({
          kind: 'open-report' as const,
          label: OPEN_REPORT_LABEL,
          primary: true,
          enabled: true,
          note: null,
          tooltip: null,
        }),
        sendAway(),
      ]),
    });
  }

  return Object.freeze({
    ...passedBase,
    pill: Object.freeze({ text: 'VERIFIED', tone: 'green' as const }),
    buttons: Object.freeze([
      Object.freeze({
        kind: 'pay' as const,
        label: `Pay ${price}`,
        primary: true,
        enabled: true,
        note: null,
        tooltip: null,
      }),
      sendAway(),
    ]),
  });
}
