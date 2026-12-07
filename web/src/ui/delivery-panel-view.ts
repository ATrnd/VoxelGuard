/**
 * What the delivery panel says, decided without a DOM.
 *
 * Two things live here: the proof block's lines, and the panel's state for each
 * row of the brief's state table. Both are pure functions over plain data, for
 * the reason `agent-card-payment` paid to learn — the decision that hid both of
 * `agent-card`'s by-hand bugs was the one written into the page instead of into
 * a module.
 *
 * Every text is here and nowhere else, as the card's texts are.
 */

import type { Delivery, GameService, Order, VerificationResult } from '../game/index';

import { namedId, NEUTRAL_TITLE } from './agent-card-view';
import { shortenTransaction } from './delivery-panel-maths';
import { explorerTransactionUrl, VIEW_PAYMENT_LABEL } from './explorer-link';
import { formatAtomicAmount } from './service-window-maths';

export const DELIVERED_PILL = 'DELIVERED';
export const LOADING_LINE = 'Loading your report…';
export const COULD_NOT_LOAD_LINE = "We couldn't load the report. Your payment is safe.";
export const DOWNLOAD_LABEL = 'Download report (.json)';
export const DOWNLOADED_LABEL = 'Downloaded ✓';
export const FINISH_LABEL = 'Finish round';
export const TRY_AGAIN_LABEL = 'Try again';
export const COPY_LABEL = 'Copy';

/**
 * Two texts the brief does not spell, and why they read as they do.
 *
 * The brief gives the × no accessible name and says only "the order reference
 * with a Copy button". A control with no name is unusable by anybody not
 * looking at it, and a Copy that gives no sign it worked is a button a player
 * presses twice — so each takes the smallest wording that matches something the
 * brief *does* say. `COPIED_LABEL` mirrors {@link DOWNLOADED_LABEL}, including
 * its duration. Both are recorded in this change's write-up rather than
 * presented as the brief's own.
 */
export const CLOSE_LABEL = 'Close the report';
export const COPIED_LABEL = 'Copied ✓';

/** The proof block's labels. Muted label, then value — the brief's layout. */
export const PROOF_LABELS = Object.freeze({
  paid: 'Paid',
  transaction: 'Transaction',
  agent: 'Delivered by',
  order: 'Order',
});

export type ProofKey = keyof typeof PROOF_LABELS;

export type ProofLink = {
  readonly label: string;
  readonly url: string;
};

export type ProofLine = {
  readonly key: ProofKey;
  readonly label: string;
  /** What the player reads. Never empty — a line with no value is not drawn. */
  readonly value: string;
  readonly link: ProofLink | null;
  /** The full text a Copy button puts on the clipboard, or `null` for no button. */
  readonly copy: string | null;
};

export type ProofSources = {
  readonly order: Order;
  /** The service the order names, when the catalogue still knows it. */
  readonly service: GameService | undefined;
  /** That agent's verification answer, for the one id the registry gave. */
  readonly verdict: VerificationResult | null;
  readonly decimals: number;
};

/**
 * "Paid 0.25 EUDemo" — the order's own amount, with the asset from the service
 * the order names.
 *
 * The asset is not on the order: `Order.amount` is branded text and `'EUDemo'`
 * lives on the service's price. Reading it from the service keeps the panel
 * from being a fifth place the asset is written down — `obligations.md` already
 * counts four copies of the price.
 *
 * A malformed amount hides the line rather than throwing. `formatAtomicAmount`
 * throws by design, which is right where a price is the thing a player acts on;
 * here the money has already moved, and a panel that refuses to open over a bad
 * string would take the whole proof and the report with it.
 */
function paidLine(sources: ProofSources): ProofLine | null {
  const { order, service, decimals } = sources;

  // `price` is present only on an available service, so a service the
  // catalogue has since closed hides this line rather than naming an asset the
  // order was not paid in.
  const asset = service?.price?.asset;
  if (asset === undefined) {
    return null;
  }

  let amount: string;
  try {
    amount = formatAtomicAmount(order.amount, decimals);
  } catch {
    return null;
  }

  return Object.freeze({
    key: 'paid' as const,
    label: PROOF_LABELS.paid,
    value: `${amount} ${asset}`,
    link: null,
    copy: null,
  });
}

function transactionLine(sources: ProofSources): ProofLine | null {
  const short = shortenTransaction(sources.order.receiptRef);
  if (short === null) {
    return null;
  }

  const url = explorerTransactionUrl(sources.order.receiptRef);

  return Object.freeze({
    key: 'transaction' as const,
    label: PROOF_LABELS.transaction,
    value: short,
    // No link when the receipt is not a transaction hash, rather than a broken
    // one — the rule `agent-card`'s explorer requirement already states.
    link: url === null ? null : Object.freeze({ label: VIEW_PAYMENT_LABEL, url }),
    copy: null,
  });
}

function agentLine(sources: ProofSources): ProofLine | null {
  const id = namedId(sources.verdict);
  if (id === null) {
    return null;
  }

  return Object.freeze({
    key: 'agent' as const,
    label: PROOF_LABELS.agent,
    value: `${NEUTRAL_TITLE} #${id}`,
    link: null,
    copy: null,
  });
}

function orderLine(sources: ProofSources): ProofLine | null {
  const reference = sources.order.orderRef;
  if (reference === '') {
    return null;
  }

  return Object.freeze({
    key: 'order' as const,
    label: PROOF_LABELS.order,
    value: reference,
    link: null,
    copy: reference,
  });
}

/**
 * The proof block, in the brief's order, with every line whose value is missing
 * left out entirely.
 *
 * Nothing is filled in with a dash or a placeholder. A proof that invents a
 * value is worse than a shorter proof, because the player cannot tell which
 * lines they could check.
 */
export function proofLines(sources: ProofSources): readonly ProofLine[] {
  return Object.freeze(
    [paidLine(sources), transactionLine(sources), agentLine(sources), orderLine(sources)].filter(
      (line): line is ProofLine => line !== null,
    ),
  );
}

/** Everything the panel needs, already resolved by whoever opens it. */
export type DeliveryPanelSnapshot = {
  /** The chosen service's own name, as the catalogue spells it. */
  readonly serviceName: string;
  readonly proof: readonly ProofLine[];
  /** Where the readable form is. Fetched through a port, never by the panel. */
  readonly viewHandle: string;
  /** Where the file is. Followed as a link, so the server names it. */
  readonly downloadHandle: string;
};

export type SnapshotSources = ProofSources & {
  /** What the runtime offers for this order, or nothing if it offers none. */
  readonly delivery: Delivery | undefined;
};

/**
 * Everything the panel will show, assembled in one pure function.
 *
 * Here rather than in the page for the reason this whole change is arranged
 * around: the page cannot be instantiated in a test, and both of `agent-card`'s
 * by-hand bugs lived in exactly the wiring a source test can only read.
 *
 * `null` means there is nothing to open — no delivery for that order, which is
 * what the runtime answers for an order that is unpaid, awaiting delivery, or
 * whose delivery failed. The panel is never opened over a report that is not
 * there.
 */
export function panelSnapshotFor(sources: SnapshotSources): DeliveryPanelSnapshot | null {
  const { delivery, order, service } = sources;

  if (delivery === undefined) {
    return null;
  }

  return Object.freeze({
    // The service's own name, and where the catalogue has forgotten a service,
    // the id the order itself carries. A real value either way: a heading is
    // not somewhere to invent a word.
    serviceName: service?.name ?? order.service,
    proof: proofLines(sources),
    viewHandle: delivery.viewHandle,
    downloadHandle: delivery.downloadHandle,
  });
}

/** The four rows of the brief's state table. */
export type PanelState = 'loading' | 'showing' | 'could-not-load' | 'downloaded';

export type PanelButtonKind = 'try-again' | 'download' | 'finish' | 'close';

export type PanelButton = {
  readonly kind: PanelButtonKind;
  readonly label: string;
  readonly primary: boolean;
  readonly enabled: boolean;
};

export type PanelBody =
  /** A line with the blinking dot beside it. */
  | { readonly kind: 'waiting'; readonly line: string }
  | { readonly kind: 'report' }
  | { readonly kind: 'problem'; readonly line: string };

export type PanelViewModel = {
  readonly pill: string;
  readonly body: PanelBody;
  readonly buttons: readonly PanelButton[];
};

function button(
  kind: PanelButtonKind,
  label: string,
  primary = false,
  enabled = true,
): PanelButton {
  return Object.freeze({ kind, label, primary, enabled });
}

/**
 * What the panel shows and offers, per row of the brief's state table.
 *
 * Download and Finish round are on every row, including while the report is
 * still loading: the file is the server's and does not wait for the view, and
 * the player may always end their round. Only couldn't-load offers Try again,
 * and downloaded differs from showing in the Download button's label alone.
 */
export function panelViewModel(state: PanelState): PanelViewModel {
  const download = button('download', state === 'downloaded' ? DOWNLOADED_LABEL : DOWNLOAD_LABEL);
  const finish = button('finish', FINISH_LABEL, true);
  const close = button('close', CLOSE_LABEL);

  if (state === 'loading') {
    return Object.freeze({
      pill: DELIVERED_PILL,
      body: Object.freeze({ kind: 'waiting' as const, line: LOADING_LINE }),
      buttons: Object.freeze([download, finish, close]),
    });
  }

  if (state === 'could-not-load') {
    return Object.freeze({
      pill: DELIVERED_PILL,
      body: Object.freeze({ kind: 'problem' as const, line: COULD_NOT_LOAD_LINE }),
      buttons: Object.freeze([button('try-again', TRY_AGAIN_LABEL), download, finish, close]),
    });
  }

  return Object.freeze({
    pill: DELIVERED_PILL,
    body: Object.freeze({ kind: 'report' as const }),
    buttons: Object.freeze([download, finish, close]),
  });
}
