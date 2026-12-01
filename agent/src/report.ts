/**
 * The market data report, in the two forms an order can collect it in.
 *
 * Markdown to read and JSON to keep, from one set of figures, so the two can
 * never describe different numbers. The delivery port already takes an opaque
 * `viewHandle` and `downloadHandle`; these are what goes in them.
 *
 * **The order of sections is a product decision, and it was taken.** "Your
 * purchase" leads because it is what the player just did and the only part
 * about them. The AI summary follows it, above the figures: a reader gets what
 * they bought, then a plain-language take on it, then the figures that take was
 * drawn from. Then the approved figure order — EUDemo next, because it is the
 * richest section and the token they paid with; the chain as scale and
 * credibility; recent activity last, because on an idle testnet it is the least
 * interesting, and it says so rather than hiding it.
 *
 * **Every figure names the block it was read at.** That is the report's whole
 * claim: not "trust this", but "ask the same node the same question". A section
 * the node could not answer is absent rather than present and empty.
 *
 * **`bigint` is text everywhere.** Heights and supplies arrive as `bigint` from
 * the SDK, and `JSON.stringify` throws on one — so the data form would be
 * unwritable if they travelled as numbers. Carrying them as text is also what
 * makes "written down and read back is identical" hold.
 *
 * See openspec/changes/merchant-agent/specs/market-data-report/spec.md.
 */

import type { Attributed, ReportFigures, TokenFigures } from './figures.js';
import type { Purchase } from './payment-check.js';

/** What a report is about: one order, and the purchase that paid for it. */
export type ReportSubject = {
  /** The order reference. The one thing the caller legitimately names. */
  readonly order: string;
  /** The agent's own token id, so a reader knows who sold this. */
  readonly agentTokenId: string;
  /** What the agent established about the payment. Never what it was told. */
  readonly purchase: Purchase;
};

/** A report, in both forms, from one reading of the chain. */
export type Report = {
  /** The readable form, for `viewHandle`. */
  readonly markdown: string;
  /** The data form, for `downloadHandle`. Already serialised. */
  readonly json: string;
};

/**
 * The summary's heading, which is also how it is labelled.
 *
 * **The label is in the heading rather than beside it** because of where the
 * summary sits: second, above every figure table. A reader meets the AI prose
 * before the figures it was drawn from, so the first thing they read about it
 * has to say who wrote it. Every figure in this report names the block it was
 * read at and the summary names nothing — telling the two apart cannot depend
 * on the reader knowing how the report was made.
 */
export const SUMMARY_HEADING = '## In short (AI-written)';

/** What the summary section says about itself, under the heading. */
const SUMMARY_CAVEAT = [
  '_The paragraph below was written by an AI from the figures in this report._',
  '_The figures themselves follow, read from the chain rather than from the AI,_',
  '_each naming the block it came from._',
  '_If the two ever disagree, the figures are the report._',
].join('\n');

/** The data form's shape, written down so a reader knows what to expect. */
export type ReportData = {
  readonly order: string;
  readonly agentTokenId: string;
  readonly network: string;
  readonly purchase: Purchase & { readonly amountWhole: string };
  readonly figures: ReportFigures;
  /** Which sections the node could not answer about, by name. */
  readonly missing: readonly string[];
  /**
   * The AI summary, when there is one.
   *
   * **Absent rather than empty when there is none**, and a sibling of
   * `figures` rather than part of it, so a machine reading this file cannot
   * mistake AI prose for something read from the chain.
   */
  readonly aiSummary?: string;
};

/** The network every figure here is read from. */
const NETWORK = 'Concordium testnet';

/** EUDemo's decimals, for turning atomic units into something readable. */
const EUDEMO_DECIMALS = 6;

/**
 * An atomic amount as whole tokens, for a person to read.
 *
 * Done with text rather than division: `Number('18700000000') / 1e6` is exact
 * here but would stop being exact for a large enough supply, and money that is
 * nearly right is worse than money that is obviously text.
 */
export function wholeTokens(atomic: string, decimals = EUDEMO_DECIMALS): string {
  const padded = atomic.padStart(decimals + 1, '0');
  const units = padded.slice(0, padded.length - decimals);
  const fraction = padded.slice(padded.length - decimals).replace(/0+$/, '');
  const grouped = units.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === '' ? grouped : `${grouped}.${fraction}`;
}

/** A long hash, shortened for reading. The full value is in the data form. */
function short(hash: string): string {
  return hash.length <= 14 ? hash : `${hash.slice(0, 12)}…`;
}

/** Group digits so a seven-figure number is readable. */
function grouped(value: string): string {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** One row of a two-column table, with the block it was read at. */
function row(what: string, value: string, readAt: string): string {
  return `| ${what} | ${value} | ${readAt} |`;
}

/** The header every figure table carries. */
const TABLE_HEAD = ['| What | Value | Read at block |', '| --- | --- | --- |'];

function purchaseSection(subject: ReportSubject): readonly string[] {
  const { purchase } = subject;
  // Every row here is a fact the agent established for itself — the amount and
  // the block from the chain's own transfer events, the wallet from the
  // registry. None of it is a restatement of the request.
  return [
    '## Your purchase',
    '',
    ...TABLE_HEAD,
    row('Order', subject.order, '—'),
    row('Amount paid', `${wholeTokens(purchase.amountAtomic)} EUDemo`, short(purchase.blockHash)),
    row('Payment transaction', short(purchase.transaction), short(purchase.blockHash)),
    row('Finalized in block', short(purchase.blockHash), short(purchase.blockHash)),
    row('Paid to agent wallet', short(purchase.wallet), short(purchase.blockHash)),
    '',
  ];
}

function tokenSection(token: Attributed<TokenFigures>): readonly string[] {
  const at = short(token.readAt);
  const unit = grouped((10 ** token.decimals).toString());
  return [
    `## The token you paid with — ${token.id}`,
    '',
    ...TABLE_HEAD,
    row('Total supply', `${wholeTokens(token.totalSupplyAtomic, token.decimals)} ${token.id}`, at),
    row('Smallest unit', `${String(token.decimals)} decimals (1 ${token.id} = ${unit} units)`, at),
    row(
      'Transfers allowed',
      token.paused ? 'NO — transfers are paused' : 'yes — the token is not paused',
      at,
    ),
    row('New supply can be minted', token.mintable ? 'yes' : 'no', at),
    row('Supply can be burned', token.burnable ? 'yes' : 'no', at),
    row(
      'Who may hold it',
      token.allowList ? 'allow-list only — holders must be approved' : 'anyone',
      at,
    ),
    row('Blocked-holder list', token.denyList ? 'in use' : 'not in use', at),
    row('Governed by', short(token.governanceAccount), at),
    '',
  ];
}

function chainSection(chain: NonNullable<ReportFigures['chain']>): readonly string[] {
  const at = short(chain.readAt);
  const days = Math.floor((Date.now() - new Date(chain.genesis).getTime()) / (24 * 60 * 60 * 1000));
  return [
    '## The chain it settled on',
    '',
    ...TABLE_HEAD,
    row('Blocks produced so far', grouped(chain.bestHeight), at),
    row('Blocks finalized (irreversible)', grouped(chain.finalizedHeight), at),
    row('Awaiting finalization', `${chain.awaitingFinalization} block(s)`, at),
    // **Not a total, and the label has to say so.** See `figures.ts` — this is
    // what the node has finalized since *it* started, not what the chain has
    // ever finalized, so it goes down whenever the node is restarted or
    // another one answers.
    row('Finalizations seen by this node', grouped(chain.finalizationCount), at),
    row('Chain running since', `${chain.genesis.slice(0, 10)} (${grouped(String(days))} days)`, at),
    row('Protocol version', chain.protocolVersion, at),
    '',
  ];
}

function windowSection(window: NonNullable<ReportFigures['window']>): readonly string[] {
  const at = short(window.readAt);
  return [
    `## Recent activity — the last ${String(window.width)} finalized blocks`,
    '',
    ...TABLE_HEAD,
    row('Window', `heights ${grouped(window.fromHeight)}–${grouped(window.toHeight)}`, at),
    row('Time covered', `${String(window.seconds)} seconds`, at),
    row('New block every', `${window.secondsPerBlock.toFixed(1)} seconds`, at),
    row('Produced by', `${String(window.validators)} different validators`, at),
    row(
      'Transactions in the window',
      window.transactions === 0
        ? 'Testnet was quiet: no transactions in this window'
        : grouped(String(window.transactions)),
      at,
    ),
    '',
  ];
}

/** Which sections are absent, by the name a reader would recognise. */
function missingFrom(figures: ReportFigures): readonly string[] {
  return [
    figures.token === undefined ? 'the token' : undefined,
    figures.chain === undefined ? 'the chain' : undefined,
    figures.window === undefined ? 'recent activity' : undefined,
  ].filter((name): name is string => name !== undefined);
}

/**
 * Build both forms of a report.
 *
 * Pure: it takes figures already read and a purchase already established, and
 * reads nothing itself. That is what lets the same figures be rendered twice
 * and be identical, and what lets a stored report be re-rendered without
 * touching the chain.
 */
export function buildReport(
  subject: ReportSubject,
  figures: ReportFigures,
  summary?: string,
): Report {
  const missing = missingFrom(figures);
  // Blank counts as absent. A heading with nothing under it would announce a
  // summary that is not there.
  const aiSummary = summary?.trim() === '' ? undefined : summary?.trim();

  const lines = [
    '# Market data report',
    '',
    `**Order** ${subject.order} · **Agent** ${subject.agentTokenId} · **Network** ${NETWORK}`,
    '',
    'Every figure below names the block it was read at. Ask the same node the',
    'same question at that block and you will get the same answer.',
    '',
    ...purchaseSection(subject),
    // Right after the purchase, and before every figure. The reader sees what
    // they bought, then a plain-language take on it, then the figures that take
    // was drawn from — which leaves the approved figure order (token, chain,
    // activity) untouched below.
    ...(aiSummary === undefined ? [] : [SUMMARY_HEADING, '', SUMMARY_CAVEAT, '', aiSummary, '']),
    ...(figures.token === undefined ? [] : tokenSection(figures.token)),
    ...(figures.chain === undefined ? [] : chainSection(figures.chain)),
    ...(figures.window === undefined ? [] : windowSection(figures.window)),
    ...(missing.length === 0
      ? []
      : [
          '## Not in this report',
          '',
          `The node could not be asked about ${missing.join(', ')} when this`,
          'report was produced. Those sections are left out rather than shown',
          'empty: a figure without a block behind it is not a figure.',
          '',
        ]),
    '---',
    '',
    `_Read-only from a ${NETWORK} node. The agent established the purchase above`,
    'from the chain and the agent registry, not from the request that asked for',
    'this report._',
  ];

  const data: ReportData = {
    order: subject.order,
    agentTokenId: subject.agentTokenId,
    network: NETWORK,
    purchase: {
      ...subject.purchase,
      // Both forms, so the data form needs no arithmetic to be read by a person
      // and no parsing to be read by a machine.
      amountWhole: wholeTokens(subject.purchase.amountAtomic),
    },
    figures,
    missing,
    ...(aiSummary === undefined ? {} : { aiSummary }),
  };

  return {
    markdown: `${lines.join('\n')}\n`,
    // Two spaces, and a trailing newline: this is a file somebody downloads,
    // and `JSON.stringify` with no spacing is not a thing to hand a person.
    json: `${JSON.stringify(data, null, 2)}\n`,
  };
}
