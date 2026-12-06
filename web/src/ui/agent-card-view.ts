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
import { formatAtomicAmount } from './service-window-maths';

/** Where an agent stands, as far as its card is concerned. */
export type CardPhase =
  | 'arrived'
  | 'checking'
  | 'answered'
  | 'refused'
  | 'paying'
  | 'payment-pending'
  | 'payment-failed'
  | 'paid';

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
export const VERIFY_HINT = 'Verify before you pay.';
export const CHECKING_LABEL = 'Checking on chain';
export const CHECKING_ROW = "Checking the agent's record…";
export const PAYMENT_BLOCKED = 'payment blocked';
export const PAYMENT_BLOCKED_TOOLTIP = 'Payment needs a passed verification';
export const PAYMENT_PENDING_LINE = 'Payment sent, waiting for the chain to confirm it.';
export const PAID_LINE = 'Paid · report delivered';
export const SERVICE_NAME = 'Market data report';

/** The three step texts the payment change will map its real steps onto. */
export const PAY_STEPS: readonly string[] = Object.freeze([
  'requesting the invoice…',
  'signing…',
  'confirming on chain…',
]);

/**
 * The title, as its parts rather than as a string.
 *
 * The impostor case is two pieces of text with different styling — a struck
 * claimed identity and then the word — so a single string could not carry it.
 */
export type CardTitle =
  | { readonly kind: 'neutral'; readonly text: string }
  | { readonly kind: 'named'; readonly text: string }
  | { readonly kind: 'impostor'; readonly struck: string | null; readonly text: string }
  | { readonly kind: 'unknown'; readonly text: string };

export interface CardFact {
  readonly term: string;
  readonly value: string;
}

export type CardButtonKind =
  'verify' | 'pay' | 'retry' | 'try-again' | 'check-again' | 'paying' | 'send-away';

export interface CardButton {
  readonly kind: CardButtonKind;
  readonly label: string;
  readonly primary: boolean;
  readonly enabled: boolean;
  /** Shown beside a disabled Pay, and read as its title. */
  readonly note: string | null;
  readonly tooltip: string | null;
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
  readonly payStepLine: string | null;
  readonly doneLine: string | null;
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
  /** Which of {@link PAY_STEPS} a payment is on, while paying. */
  readonly payStep?: string | null;
  /** What went wrong, for the payment-failed state. */
  readonly paymentError?: string | null;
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

function titleFor(reveal: CardReveal, result: VerificationResult | null): CardTitle {
  const named =
    result !== null && result.outcome !== 'unavailable' && result.tokenId !== null
      ? `${NEUTRAL_TITLE} #${result.tokenId}`
      : null;

  if (reveal === 'passed') {
    // A pass with nobody named — an older server — keeps the neutral title
    // rather than inventing one.
    return named === null
      ? Object.freeze({ kind: 'neutral' as const, text: NEUTRAL_TITLE })
      : Object.freeze({ kind: 'named' as const, text: named });
  }

  if (reveal === 'impostor') {
    return Object.freeze({ kind: 'impostor' as const, struck: named, text: IMPOSTOR_TITLE });
  }

  if (reveal === 'unknown') {
    return Object.freeze({ kind: 'unknown' as const, text: UNKNOWN_TITLE });
  }

  return Object.freeze({ kind: 'neutral' as const, text: NEUTRAL_TITLE });
}

function idSubLine(result: VerificationResult | null): string | null {
  return result !== null && result.outcome !== 'unavailable' && result.tokenId !== null
    ? `#${result.tokenId}`
    : null;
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

  const base = {
    title: titleFor(reveal, input.result),
    subLine: beforeVerdict ? position : idSubLine(input.result),
    accessibleName: `${NEUTRAL_TITLE}, ${position}`,
    label: null as string | null,
    facts: null as readonly CardFact[] | null,
    rows: null as readonly CheckRow[] | null,
    tallyLine: null as string | null,
    hint: null as string | null,
    reason: null as string | null,
    payStepLine: null as string | null,
    doneLine: null as string | null,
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

  /**
   * The brief's "Agent {name}" after a verdict.
   *
   * The name is what the verdict revealed: the id for an agent the registry
   * named, and the word itself for the two it did not. A pass with nobody named
   * has no name to give, so it keeps the position form rather than reading
   * "Agent" twice.
   */
  const verdictName =
    reveal === 'passed'
      ? idSubLine(input.result)
      : reveal === 'impostor'
        ? IMPOSTOR_TITLE
        : UNKNOWN_TITLE;
  const accessibleName =
    reveal === 'unrevealed' || verdictName === null
      ? base.accessibleName
      : `${NEUTRAL_TITLE} ${verdictName}`;

  // A failed or refused agent: the rows, the reason, and a Pay that says why not.
  if (reveal === 'impostor' || reveal === 'unknown') {
    return Object.freeze({
      ...base,
      accessibleName,
      subLine: reveal === 'unknown' ? UNKNOWN_SUB_LINE : idSubLine(input.result),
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
    accessibleName,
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
      payStepLine: `Paying · ${input.payStep ?? PAY_STEPS[0] ?? ''}`,
      // Not while paying: no Send away either.
      buttons: Object.freeze([
        Object.freeze({
          kind: 'paying' as const,
          label: 'Paying…',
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
      buttons: Object.freeze([
        Object.freeze({
          kind: 'check-again' as const,
          label: 'Check again',
          primary: false,
          enabled: true,
          note: null,
          tooltip: null,
        }),
      ]),
    });
  }

  if (input.phase === 'payment-failed') {
    return Object.freeze({
      ...passedBase,
      // Still VERIFIED: the check held, and only the payment did not.
      pill: Object.freeze({ text: 'VERIFIED', tone: 'green' as const }),
      reason: paymentFailureReason(input.paymentError ?? ''),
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

  if (input.phase === 'paid') {
    return Object.freeze({
      ...passedBase,
      pill: Object.freeze({ text: 'PAID', tone: 'green' as const }),
      doneLine: PAID_LINE,
      buttons: Object.freeze([sendAway()]),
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
