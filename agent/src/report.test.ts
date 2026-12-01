import { describe, expect, it } from 'vitest';

import {
  type Attributed,
  type ChainFigures,
  type FigureSource,
  gatherFigures,
  type ReportFigures,
  type TokenFigures,
  type WindowFigures,
} from './figures.js';
import type { Purchase } from './payment-check.js';
import {
  buildReport,
  SUMMARY_HEADING,
  type ReportData,
  type ReportSubject,
  wholeTokens,
} from './report.js';

/**
 * What a report says, and what it refuses to say.
 *
 * The figures are stand-ins, because what is under test is the reading of them:
 * that every figure names its block, that a section the node could not answer
 * is absent rather than empty, and that the two forms describe the same
 * numbers. The figures themselves being real is the live check's job.
 */

const PAYMENT_BLOCK = 'b'.repeat(64);
const READ_BLOCK = 'c'.repeat(64);
const WALLET = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';
const GOVERNANCE = '37SGSzmnnJ6uqoGG8igaobY3H8WG3dKzy1F36zC71ArJBWFDRL';

const PURCHASE: Purchase = {
  transaction: 'a'.repeat(64),
  amountAtomic: '250000',
  blockHash: PAYMENT_BLOCK,
  wallet: WALLET,
};

const SUBJECT: ReportSubject = {
  order: 'ord_7Q2XK9',
  agentTokenId: '1309',
  purchase: PURCHASE,
};

const TOKEN: Attributed<TokenFigures> = {
  readAt: READ_BLOCK,
  id: 'EUDemo',
  decimals: 6,
  totalSupplyAtomic: '18700000000',
  paused: false,
  mintable: true,
  burnable: true,
  allowList: true,
  denyList: false,
  governanceAccount: GOVERNANCE,
};

const CHAIN: Attributed<ChainFigures> = {
  readAt: READ_BLOCK,
  bestHeight: '51444698',
  finalizedHeight: '51444697',
  awaitingFinalization: '1',
  finalizationCount: '3577021',
  genesis: '2022-06-13T10:00:00.000Z',
  protocolVersion: '10',
};

const WINDOW: Attributed<WindowFigures> = {
  readAt: READ_BLOCK,
  width: 20,
  fromHeight: '51444678',
  toHeight: '51444697',
  seconds: 38,
  secondsPerBlock: 2,
  validators: 8,
  transactions: 0,
};

const EVERYTHING: ReportFigures = { token: TOKEN, chain: CHAIN, window: WINDOW };

function dataOf(report: { readonly json: string }): ReportData {
  return JSON.parse(report.json) as ReportData;
}

describe('whole tokens from atomic units', () => {
  it('reads an atomic supply as a person would write it', () => {
    expect(wholeTokens('18700000000')).toBe('18,700');
    expect(wholeTokens('250000')).toBe('0.25');
    expect(wholeTokens('1')).toBe('0.000001');
    expect(wholeTokens('1000000')).toBe('1');
    expect(wholeTokens('1234567890123')).toBe('1,234,567.890123');
  });

  it('does it with text, so a large supply stays exact', () => {
    // Beyond what a `number` holds exactly. Dividing would quietly round, and a
    // supply figure that is nearly right is worse than one that is obviously
    // text.
    const huge = '123456789012345678901';
    expect(wholeTokens(huge)).toBe('123,456,789,012,345.678901');
  });
});

describe('the order of the sections', () => {
  it('leads with the purchase, then the token, then the chain, then activity', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);

    const order = [
      markdown.indexOf('## Your purchase'),
      markdown.indexOf('## The token you paid with'),
      markdown.indexOf('## The chain it settled on'),
      markdown.indexOf('## Recent activity'),
    ];

    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('your purchase', () => {
  it('states the order, the amount, the transaction, the block and the wallet', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);

    expect(markdown).toContain('ord_7Q2XK9');
    expect(markdown).toContain('0.25 EUDemo');
    expect(markdown).toContain(PURCHASE.transaction.slice(0, 12));
    expect(markdown).toContain(PAYMENT_BLOCK.slice(0, 12));
    expect(markdown).toContain(WALLET.slice(0, 12));
  });

  it('attributes the amount to the block the payment finalized in', () => {
    // Not to the block the other figures were read at. They are different
    // facts established at different moments, and conflating them would make
    // the amount unverifiable.
    const { markdown } = buildReport(SUBJECT, EVERYTHING);
    const amountRow = markdown.split('\n').find((line) => line.includes('Amount paid'));

    expect(amountRow).toContain(PAYMENT_BLOCK.slice(0, 12));
    expect(amountRow).not.toContain(READ_BLOCK.slice(0, 12));
  });

  it('carries the full, unshortened values in the data form', () => {
    // The readable form shortens hashes so it can be read. The data form must
    // not, or a reader cannot actually re-ask the question.
    const data = dataOf(buildReport(SUBJECT, EVERYTHING));

    expect(data.purchase.transaction).toBe(PURCHASE.transaction);
    expect(data.purchase.blockHash).toBe(PAYMENT_BLOCK);
    expect(data.purchase.wallet).toBe(WALLET);
  });
});

describe('the token section', () => {
  it('says what the flags mean rather than naming them', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);

    // A non-expert reader gets a sentence, not a field name.
    expect(markdown).toContain('allow-list only — holders must be approved');
    expect(markdown).toContain('yes — the token is not paused');
    expect(markdown).toContain('18,700 EUDemo');
    expect(markdown).toContain('1 EUDemo = 1,000,000 units');
  });

  it('shows the governance account as an address, never as an object', () => {
    // Regression. The live run first printed "Governed by: unknown" because the
    // decoded value is a `CborAccountAddress` whose own `.address` is an
    // `AccountAddress` object rather than text. A stand-in that hands over a
    // plain string could never have caught it — which is why the figure source
    // is also exercised against a real node.
    const { markdown } = buildReport(SUBJECT, EVERYTHING);
    const row = markdown.split('\n').find((line) => line.includes('Governed by'));

    expect(row).toContain(GOVERNANCE.slice(0, 12));
    expect(row).not.toContain('[object Object]');
    expect(row).not.toContain('unknown');
  });

  it('says plainly when transfers are paused', () => {
    const { markdown } = buildReport(SUBJECT, { ...EVERYTHING, token: { ...TOKEN, paused: true } });

    expect(markdown).toContain('NO — transfers are paused');
  });
});

describe('the recent activity section', () => {
  it('words a quiet testnet as quiet, not as a zero', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);

    // The row stays, because omitting it would hide that the chain is idle.
    // What changes is that it reads as a fact rather than a broken figure.
    expect(markdown).toContain('Testnet was quiet: no transactions in this window');
  });

  it('shows a real count when there is one', () => {
    const { markdown } = buildReport(SUBJECT, {
      ...EVERYTHING,
      window: { ...WINDOW, transactions: 1234 },
    });

    expect(markdown).toContain('1,234');
    expect(markdown).not.toContain('Testnet was quiet');
  });

  it('reads the validators row as a count of validators', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);

    expect(markdown).toContain('8 different validators');
  });
});

describe('every figure names the block it was read at', () => {
  it('leaves no figure row without one', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);

    const figureRows = markdown
      .split('\n')
      .filter(
        (line) => line.startsWith('| ') && !line.startsWith('| What') && !line.includes('---'),
      );

    expect(figureRows.length).toBeGreaterThan(20);
    for (const line of figureRows) {
      const cells = line.split('|').map((cell) => cell.trim());
      // Four pieces: the empty edges plus three cells. The last is the block.
      const readAt = cells[3];
      expect(readAt).toBeDefined();
      expect(readAt).not.toBe('');
    }
  });
});

describe('a section the node could not answer', () => {
  it('is left out rather than shown empty', () => {
    const { markdown } = buildReport(SUBJECT, { token: TOKEN });

    expect(markdown).toContain('## The token you paid with');
    expect(markdown).not.toContain('## The chain it settled on');
    expect(markdown).not.toContain('## Recent activity');
  });

  it('is named, so a reader knows the report is short on purpose', () => {
    const { markdown } = buildReport(SUBJECT, { token: TOKEN });

    expect(markdown).toContain('## Not in this report');
    expect(markdown).toContain('the chain');
    expect(markdown).toContain('recent activity');
  });

  it('is listed in the data form too', () => {
    const data = dataOf(buildReport(SUBJECT, { token: TOKEN }));

    expect(data.missing).toEqual(['the chain', 'recent activity']);
  });

  it('still produces a report with no figures at all', () => {
    // A node that answered nothing. The purchase is established from the
    // payment check, so there is still something true to say.
    const { markdown, json } = buildReport(SUBJECT, {});

    expect(markdown).toContain('## Your purchase');
    expect(markdown).toContain('ord_7Q2XK9');
    expect(() => JSON.parse(json) as unknown).not.toThrow();
  });
});

describe('the data form', () => {
  it('survives being written down and read back identically', () => {
    const report = buildReport(SUBJECT, EVERYTHING);

    const readBack = JSON.parse(report.json) as ReportData;
    const rewritten = `${JSON.stringify(readBack, null, 2)}\n`;

    expect(rewritten).toBe(report.json);
  });

  it('never throws on a bigint, because nothing is one', () => {
    // The figures arrive as `bigint` from the SDK and are carried as text.
    // `JSON.stringify` throws on a `bigint`, so this is what makes the data
    // form writable at all.
    expect(() => buildReport(SUBJECT, EVERYTHING).json).not.toThrow();
    expect(dataOf(buildReport(SUBJECT, EVERYTHING)).figures.chain?.bestHeight).toBe('51444698');
  });

  it('describes the same figures as the readable form', () => {
    const report = buildReport(SUBJECT, EVERYTHING);
    const data = dataOf(report);

    expect(data.figures.token?.totalSupplyAtomic).toBe(TOKEN.totalSupplyAtomic);
    expect(report.markdown).toContain(wholeTokens(TOKEN.totalSupplyAtomic));
    expect(data.figures.window?.validators).toBe(WINDOW.validators);
    expect(report.markdown).toContain(`${String(WINDOW.validators)} different validators`);
  });

  it('names the order, as the readable form does', () => {
    const report = buildReport(SUBJECT, EVERYTHING);

    expect(dataOf(report).order).toBe(SUBJECT.order);
    expect(report.markdown).toContain(SUBJECT.order);
  });
});

describe('gathering the figures', () => {
  function sourceThatAnswers(figures: ReportFigures): FigureSource {
    return {
      chain: () => Promise.resolve(figures.chain ?? null),
      token: () => Promise.resolve(figures.token ?? null),
      window: () => Promise.resolve(figures.window ?? null),
    };
  }

  it('keeps whatever answered', async () => {
    const gathered = await gatherFigures(sourceThatAnswers(EVERYTHING));

    expect(gathered).toEqual(EVERYTHING);
  });

  it('does not fail the report when one section cannot be read', async () => {
    const gathered = await gatherFigures(sourceThatAnswers({ token: TOKEN, chain: CHAIN }));

    expect(gathered.token).toBeDefined();
    expect(gathered.chain).toBeDefined();
    expect(gathered.window).toBeUndefined();
  });

  it('omits an absent section rather than setting it undefined', async () => {
    const gathered = await gatherFigures(sourceThatAnswers({ token: TOKEN }));

    // So the data form has no `"window": null` in it, which would read as "we
    // looked and there was nothing" rather than "we could not look".
    expect('window' in gathered).toBe(false);
  });

  it('asks all three even when one is slow', async () => {
    const asked: string[] = [];
    const source: FigureSource = {
      chain: () => {
        asked.push('chain');
        return Promise.resolve(CHAIN);
      },
      token: () => {
        asked.push('token');
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve(TOKEN);
          }, 5);
        });
      },
      window: () => {
        asked.push('window');
        return Promise.resolve(WINDOW);
      },
    };

    await gatherFigures(source);

    expect(asked).toHaveLength(3);
  });
});

describe('a reader can reproduce a figure', () => {
  it('asks the same question at the same block and gets the same answer', () => {
    // Task 4.7, the whole point of attributing every figure. The report states
    // a supply read at a block; a reader takes that block out of the report,
    // asks the chain the same question, and must get the same number back.
    const chainAtBlock = new Map<string, string>([[READ_BLOCK, '18700000000']]);

    const report = buildReport(SUBJECT, EVERYTHING);
    const data = dataOf(report);

    const statedBlock = data.figures.token?.readAt;
    const statedSupply = data.figures.token?.totalSupplyAtomic;
    expect(statedBlock).toBe(READ_BLOCK);

    // The "re-read": the reader asks the stand-in chain about the very block
    // the report named, with nothing from the report but that block.
    const reRead = chainAtBlock.get(statedBlock ?? '');

    expect(reRead).toBe(statedSupply);
  });

  it('would notice a figure attributed to the wrong block', () => {
    // The failing direction. A report that named a block it had not read at
    // would survive every other test in this file.
    const chainAtBlock = new Map<string, string>([
      [READ_BLOCK, '18700000000'],
      ['d'.repeat(64), '999'],
    ]);

    const misattributed = buildReport(SUBJECT, {
      ...EVERYTHING,
      token: { ...TOKEN, readAt: 'd'.repeat(64) },
    });
    const data = dataOf(misattributed);

    expect(chainAtBlock.get(data.figures.token?.readAt ?? '')).not.toBe(
      data.figures.token?.totalSupplyAtomic,
    );
  });
});

describe('the AI summary, when there is one', () => {
  const SUMMARY = 'The chain is healthy and the token you paid with is not paused.';

  it('appears in the readable form, labelled as AI-written in its heading', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING, SUMMARY);

    expect(markdown).toContain(SUMMARY_HEADING);
    expect(markdown).toContain(SUMMARY);
    // The label is in the heading, not merely somewhere nearby: a reader meets
    // this section before the figures it was drawn from.
    expect(SUMMARY_HEADING).toContain('AI-written');
  });

  it('appears in the data form under its own name, not among the figures', () => {
    // A machine reading the file must not be able to mistake AI prose for
    // something read from the chain, so it is a sibling of `figures`.
    const data = dataOf(buildReport(SUBJECT, EVERYTHING, SUMMARY));

    expect(data.aiSummary).toBe(SUMMARY);
    expect(JSON.stringify(data.figures)).not.toContain(SUMMARY);
  });

  it('does not present the figures as the AI findings', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING, SUMMARY);

    // The caveat is the thing a reader needs: the figures come from the chain,
    // the paragraph does not, and if they disagree the figures win.
    expect(markdown).toContain('read from the chain rather than from the AI');
    expect(markdown).toContain('figures are the report');
  });

  it('sits after the purchase and above every figure section', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING, SUMMARY);
    const at = (heading: string): number => markdown.indexOf(heading);

    // The purchase first, the summary second, then the figures it was drawn
    // from. Each index is asserted against its neighbour rather than sorting a
    // list, so a failure names the pair that is out of order.
    expect(at('## Your purchase')).toBeLessThan(at(SUMMARY_HEADING));
    expect(at(SUMMARY_HEADING)).toBeLessThan(at('## The token you paid with'));
    expect(at(SUMMARY_HEADING)).toBeLessThan(at('## The chain it settled on'));
    expect(at(SUMMARY_HEADING)).toBeLessThan(at('## Recent activity'));
  });

  it('does not reorder the figures to make room for itself', () => {
    const headings = [
      '## The token you paid with',
      '## The chain it settled on',
      '## Recent activity',
    ];
    const orderIn = (markdown: string): readonly number[] =>
      headings.map((heading) => markdown.indexOf(heading));

    const withSummary = orderIn(buildReport(SUBJECT, EVERYTHING, SUMMARY).markdown);
    const without = orderIn(buildReport(SUBJECT, EVERYTHING).markdown);

    // The approved figure order is a product decision the summary does not get
    // to touch. Compared as sorted-ness rather than as offsets, which the
    // summary's own length moves.
    expect(withSummary).toEqual([...withSummary].sort((a, b) => a - b));
    expect(without).toEqual([...without].sort((a, b) => a - b));
    expect(withSummary.every((index) => index > 0)).toBe(true);
  });

  it('still reads back identically with a summary in it', () => {
    const report = buildReport(SUBJECT, EVERYTHING, SUMMARY);

    expect(JSON.stringify(JSON.parse(report.json), null, 2)).toBe(report.json.trimEnd());
  });
});

describe('a report with no AI summary', () => {
  it('says nothing about an AI when none wrote anything', () => {
    const { markdown, json } = buildReport(SUBJECT, EVERYTHING);

    // Not an empty heading: a heading with nothing under it would announce a
    // summary that is not there.
    expect(markdown).not.toContain(SUMMARY_HEADING);
    expect(markdown).not.toContain('AI-written');
    expect(markdown).not.toContain('written by an AI');
    expect(json).not.toContain('aiSummary');
  });

  it.each([undefined, '', '   ', '\n'])('treats %o as no summary at all', (empty) => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING, empty);

    expect(markdown).not.toContain(SUMMARY_HEADING);
  });

  it('is complete without one — every figure is still there', () => {
    // The requirement in words: the summary's absence does not make a report
    // incomplete. Asserted against the report that has no summary.
    const data = dataOf(buildReport(SUBJECT, EVERYTHING));

    expect(data.aiSummary).toBeUndefined();
    expect(data.missing).toEqual([]);
    expect(data.figures.token).toBeDefined();
    expect(data.figures.chain).toBeDefined();
    expect(data.figures.window).toBeDefined();
  });
});

describe('the finalization figure says whose count it is', () => {
  /**
   * **This figure is a node-session counter, not a chain total.**
   *
   * Found by hand: a report read 52,070 where a sample eight days earlier read
   * 3,577,021, and a counter labelled "rounds completed" must not go
   * backwards. Measured against the live testnet node, `finalizationCount`
   * read 52,379 while `blocksReceivedCount` read 52,450 and the finalized
   * height read 51,548,018 — so it counts what *this node* has finalized since
   * it started, which is 0.1% of the chain's life.
   *
   * The figure was right and the label was wrong, so the label changed. These
   * hold it to that, because the honest reading is not recoverable from the
   * number alone.
   */
  it('attributes the count to the node rather than to the chain', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);

    expect(markdown).toContain('Finalizations seen by this node');
  });

  it('never calls it completed, a total, or the chain’s own', () => {
    const { markdown } = buildReport(SUBJECT, EVERYTHING);
    const line = markdown.split('\n').find((text) => text.includes('3,577,021'));
    if (line === undefined) {
      throw new Error('expected the finalization figure to appear in the report');
    }

    // Any of these would promise a number that only ever grows.
    for (const misleading of ['rounds completed', 'completed', 'total', "chain's life"]) {
      expect(line.toLowerCase()).not.toContain(misleading.toLowerCase());
    }
  });

  it('presents a smaller count than a previous report without contradicting itself', () => {
    // The restart case, which is what made this wrong in the first place.
    const earlier = buildReport(SUBJECT, EVERYTHING);
    const afterRestart = buildReport(SUBJECT, {
      ...EVERYTHING,
      chain: { ...CHAIN, finalizationCount: '52070' },
    });

    expect(earlier.markdown).toContain('3,577,021');
    expect(afterRestart.markdown).toContain('52,070');
    // Both are true statements about the node that answered, so neither needs
    // to be larger than the other.
    expect(afterRestart.markdown).toContain('Finalizations seen by this node');
  });

  it('keeps the figure in the data form under its own unchanged name', () => {
    // Only the label moved. A reader parsing the keepable form sees exactly
    // what it saw before, which is what "nothing else in the report changed"
    // means.
    const data = dataOf(buildReport(SUBJECT, EVERYTHING));

    expect(data.figures.chain?.finalizationCount).toBe('3577021');
  });
});
