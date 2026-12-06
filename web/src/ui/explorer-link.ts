/**
 * The one place a transaction hash becomes a link somebody can follow.
 *
 * A payment is the only thing this project does that a player can go and read
 * on a block explorer: it submits a transaction, and that transaction's hash
 * comes back in the answer. Verification submits nothing, which is why
 * `openspec/specs/agent-card/spec.md` keeps the check rows linkless — the
 * decision was never "no links anywhere", it was "nothing to link to".
 *
 * Two rules, and both are the point of the module existing at all:
 *
 * - **The host appears here and nowhere else.** A source test reads the other
 *   card modules as text and fails if it finds the host in any of them, so a
 *   second spelling of the URL cannot quietly appear beside this one.
 * - **Anything that is not a transaction hash gets no link.** A card that shows
 *   a broken link is worse than a card that shows none: the player follows it,
 *   the explorer says nothing was found, and the honest answer — we have no
 *   transaction for this — never reaches them. So this returns nothing rather
 *   than building a URL it cannot stand behind.
 *
 * The shape is the one `web/src/dev/README.md` and
 * `docs/visual-spec/07b-payment.md` both already write down by hand.
 */

/** Concordium's testnet explorer. The only host this module names. */
const EXPLORER_ORIGIN = 'https://ccdexplorer.io';

const TESTNET_TRANSACTION_PATH = '/testnet/transaction';

/**
 * A Concordium transaction hash: thirty-two bytes, written as hex.
 *
 * Anchored at both ends, so a hash with anything around it — a path separator,
 * a query, trailing whitespace that was never trimmed — fails rather than being
 * spliced into a URL. That is the check doing the work; the length alone would
 * let `../` through in a 64-character string.
 */
const TRANSACTION_HASH = /^[0-9a-f]{64}$/i;

export function isTransactionHash(value: unknown): value is string {
  return typeof value === 'string' && TRANSACTION_HASH.test(value);
}

/**
 * The explorer's address for one transaction, or `null` if that was not a
 * transaction hash.
 *
 * Lower-cased on the way out: the chain and both explorers write these in lower
 * case, and a link that differs from every other link to the same transaction
 * only by case is a thing somebody will eventually try to compare.
 */
export function explorerTransactionUrl(transaction: unknown): string | null {
  if (!isTransactionHash(transaction)) {
    return null;
  }

  return `${EXPLORER_ORIGIN}${TESTNET_TRANSACTION_PATH}/${transaction.toLowerCase()}`;
}

/** What the link says. Its own export, so the card never spells it either. */
export const VIEW_PAYMENT_LABEL = 'View payment ↗';
