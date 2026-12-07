/**
 * Every sentence and every figure the age lock shows, with no DOM in sight.
 *
 * The same arrangement as `service-window-maths.ts` and `agent-card-maths.ts`:
 * the texts and the numbers live here, the tests read them from here, and the
 * stylesheet receives the numbers as custom properties set from
 * {@link AGE_LOCK_CSS_VARIABLES} — so the CSS cannot drift from what the tests
 * check. `age-lock.source.test.ts` is the half that fails if the stylesheet
 * types one of these figures itself.
 *
 * **Almost nothing here is a new figure, and that is deliberate.** Decision 8
 * of `docs/visual-spec/11-age-lock.md` says to reuse the service window's and
 * the agent card's look, so the durations below are *imported* from their
 * modules rather than re-typed. A copied 140 would be a second place for it to
 * be wrong, and the brief names no figure of its own. The only numbers this
 * module declares are the account shortening's 4 and 4, which the brief does
 * state.
 *
 * Colours are not here, for the reason the other two modules give: a colour is
 * judged against a screenshot in a browser, not against a test. The relevant
 * rule is that this change introduces none — see `age-lock.source.test.ts`.
 */

import { BLINK_MS as CARD_BLINK_MS, BUTTON_TRANSITION_MS } from './agent-card-maths';
import { TRANSACTION_GAP } from './delivery-panel-maths';
import { CARD_TRANSITION_MS, REDUCED_MOTION_MS } from './service-window-maths';
import type { AgeWait } from '../shared/index';

/** The area opens and closes on the card's own transition, not a new one. */
export const AREA_TRANSITION_MS = CARD_TRANSITION_MS;

/** The blinking dot is the agent card's dot, on the agent card's period. */
export const BLINK_MS = CARD_BLINK_MS;

export { BUTTON_TRANSITION_MS, REDUCED_MOTION_MS };

/**
 * How much of an account the badge shows: the first four and the last four.
 *
 * Decision 1. The only figures this module declares, because the brief states
 * them and nothing in the repo shortened an account before this change — the
 * 6 + 4 in `delivery-panel-maths.ts` is a transaction, which is a different
 * thing shown in a different place.
 */
export const ACCOUNT_HEAD = 4;
export const ACCOUNT_TAIL = 4;

/** The figures the stylesheet reads, so it can hold none of them itself. */
export const AGE_LOCK_CSS_VARIABLES: Readonly<Record<string, string>> = Object.freeze({
  '--vg-al-area-ms': `${AREA_TRANSITION_MS}ms`,
  '--vg-al-blink-ms': `${BLINK_MS}ms`,
  '--vg-al-button-ms': `${BUTTON_TRANSITION_MS}ms`,
  '--vg-al-reduced-motion-ms': `${REDUCED_MOTION_MS}ms`,
});

/**
 * An account as the badge shows it: `4JPY…CsG`.
 *
 * The whole account is never rendered — see the requirement. One character of
 * gap, the same `…` the transaction uses, rather than three dots.
 */
export function shortenAccount(account: string | null | undefined): string | null {
  if (typeof account !== 'string' || account === '') {
    return null;
  }
  if (account.length <= ACCOUNT_HEAD + ACCOUNT_TAIL) {
    return account;
  }
  return `${account.slice(0, ACCOUNT_HEAD)}${TRANSACTION_GAP}${account.slice(-ACCOUNT_TAIL)}`;
}

/** The card's own words, from the brief's States table and decisions 3 and 6. */
export const TEXTS = Object.freeze({
  /** The locked card, which is the shop card as the window first draws it. */
  name: 'Age-restricted shop',
  lockedBody: "Prove you're over 18 to open it.",
  lockBadge: '18+',

  /** Decision 3, for a newcomer who has never met a zero-knowledge proof. */
  explanation:
    "This shop is for adults. Your Concordium wallet can prove you're over 18 without sharing your birthdate or any other detail: only a yes, checked by a zero-knowledge proof and recorded on chain.",

  connectingBody: 'Approve the connection in your wallet…',

  /** Decision 6. The transaction is the request anchor and is never called the audit anchor. */
  unlockedPill: 'UNLOCKED · 18+ VERIFIED',
  unlockedBody: 'Age proven · request recorded on chain',
  viewRecordLabel: 'View record ↗',
  comingSoon: 'Coming soon',

  proveLabel: "Prove I'm 18+",
  connectLabel: 'Connect wallet',
  tryAgainLabel: 'Try again',
  notNowLabel: 'Not now',

  /** Where the badge's account came from, for assistive technology. */
  connectedBadgeLabel: 'Wallet connected',
});

/**
 * Decision 5's messages, one per thing that really happens.
 *
 * Seven rows. Six were in the brief as delivered; the seventh —
 * {@link MESSAGES.failed} — was added on 2026-12-07, because the six did not
 * cover the server judging a proof that *was* shared and finding it did not
 * hold. "Your wallet didn't share a proof" would have been false of it and
 * "nothing was decided" would have been false too, and decision 5 forbids
 * showing anything as "failed".
 *
 * **None of these is a wallet's or a server's own words.** `wallet-connection`
 * requires that; the far side's own sentence is carried on the step's `detail`
 * and is shown only by the harness.
 */
export const MESSAGES = Object.freeze({
  absent: 'Install Concordium Wallet for Web, then try again.',
  tooOld: 'Update Concordium Wallet for Web, then try again.',
  promptOpen: 'Close the open wallet window, then try again.',
  notConnected: "The wallet didn't connect. Nothing was shared.",
  noProof: "Your wallet didn't share a proof, so the shop stays locked. Nothing was shared.",
  failed:
    "The proof your wallet shared didn't pass the 18+ check, so the shop stays locked. It held no birthdate or other detail.",
  unavailable: "We couldn't complete the check. Nothing was decided.",
});

/**
 * Where a player goes to install the extension.
 *
 * Concordium's own page rather than a store deep link: it is first-party, it
 * stays right if the store id ever changes, and it disambiguates the browser
 * extension from the mobile wallets this project has ruled out —
 * `docs/handoff/concordium.md` records that the ID app's testnet support is
 * unconfirmed and that WalletConnect is not used.
 */
export const INSTALL_URL = 'https://www.concordium.com/wallet';

/** What the install message's link reads. */
export const INSTALL_LINK_LABEL = 'Get Concordium Wallet for Web ↗';

/**
 * What each real waiting step says, from decision 4.
 *
 * One line per step the flow reports, and no line for a step it does not — so
 * there is nothing here to show during progress that has not happened. The keys
 * are the flow's own step names, which is what makes a missing one a compile
 * error rather than a blank card.
 */
export const STEP_LINES: Readonly<Record<AgeWait, string>> = Object.freeze({
  preparing: 'Getting ready…',
  connecting: 'Approve the connection in your wallet…',
  /** Decision 4 requires the several seconds, and that it is the chain's wait. */
  recording: 'Recording the request on chain… this takes several seconds.',
  wallet: 'Approve the request in your wallet…',
  checking: 'Checking your proof…',
});
