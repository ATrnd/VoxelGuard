import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createRegistryClient } from '@voxel-guard/concordium-registry';

import { createChainReader } from './chain.js';
import { readSettings, type Settings } from './config.js';
import { createDeliver } from './deliver.js';
import { createFigureSource } from './figures.js';
import { createOwnWalletLookup } from './own-wallet.js';
import { CHECK_REASONS, checkPayment } from './payment-check.js';
import { MARKET_DATA_REPORT_PRICE } from './price.js';
import { createReportStore } from './report-store.js';
import type { ReportData } from './report.js';
import { createClaudeSummaryWriter, NO_SUMMARY } from './summary.js';

/**
 * A real report, for a real paid order, from the real Concordium testnet.
 *
 * **This spends nothing.** It is gated behind the money opt-in anyway, because
 * it is *about* a real payment and because the by-hand steps it exists for sit
 * next to the ones that do spend. What it actually does is read: the payment it
 * builds a report for is one that was already made and is already final on
 * chain, so the check can be re-run as often as anybody likes for free.
 *
 * Three gates, each for a different mistake:
 *
 * 1. `*.network.test.ts` is excluded from `vitest.config.mjs`, so neither
 *    `npm run check` nor the pre-commit hook can reach the internet.
 * 2. `VG_ALLOW_LIVE_PAYMENT=yes` is needed for anything in this file to run, so
 *    a routine `npm run test:network` stays read-only and free.
 * 3. `VG_ALLOW_LIVE_SUMMARY=yes` is needed on top of that for the one case that
 *    calls the Anthropic API. **Everything else here passes `NO_SUMMARY`**, so
 *    a live run cannot bill an API key by accident even when `.env` holds one.
 *
 * Run the free part on purpose:
 *
 *   VG_ALLOW_LIVE_PAYMENT=yes npm run test:network --workspace @voxel-guard/agent
 *
 * And the part that calls Claude, separately and deliberately:
 *
 *   VG_ALLOW_LIVE_PAYMENT=yes VG_ALLOW_LIVE_SUMMARY=yes \
 *     npm run test:network --workspace @voxel-guard/agent
 *
 * See openspec/changes/merchant-agent/tasks.md, group 8.
 */

/** The money opt-in. Any value but exactly `yes` means no. */
const ALLOWED = process.env['VG_ALLOW_LIVE_PAYMENT'] === 'yes';

/** The second opt-in, for the one case that calls Claude. */
const SUMMARY_ALLOWED = ALLOWED && process.env['VG_ALLOW_LIVE_SUMMARY'] === 'yes';

/**
 * A payment that really happened, and really paid this agent.
 *
 * Written down rather than made: it is final on chain and immutable, so using
 * it means this check reads rather than spends. From the dev page's live run on
 * 2026-11-29 — 250000 EUDemo from the player to agent 1309's own wallet,
 * finalized. A transaction hash is a public chain fact and no kind of secret.
 *
 * Override it with `VG_LIVE_PAID_TRANSACTION` to point the check at a fresher
 * payment; the assertions below do not depend on which one it is.
 */
const PAID_TRANSACTION =
  process.env['VG_LIVE_PAID_TRANSACTION'] ??
  '3fd36b2f629019238cdb56d5edd14ba26385d5724f735c181f558aa0afc13605';

/**
 * An account that is not this agent's wallet.
 *
 * The player's own, which is public and is in `.env.example`. Used to ask the
 * rejection question against real chain data: the transaction above really is
 * final and really did move EUDemo, and asked whether it paid *this* account
 * the honest answer is no.
 */
const SOMEBODY_ELSE = '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG';

/** Agent 1309's own payment wallet, as the registry answers it. */
const OUR_WALLET = '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1';

/**
 * The real settings, or a failure that says which ones are missing.
 *
 * **It throws rather than returning `null`, and that is the point.** The first
 * shape of this helper answered `null` and every case did
 * `if (settings === null) return;` — so with an incomplete `.env` the payment
 * checks *passed without running*. A live check that reports success while
 * doing nothing is worse than one that fails, because it is believed.
 *
 * The message names the settings and never their values: a {@link Problem} has
 * a name and an expectation and no field a value could be put in.
 */
function liveSettings(): Settings {
  const read = readSettings(process.env);
  if (read.outcome !== 'ok') {
    throw new Error(
      `the agent settings must be in .env — missing or malformed: ${read.problems
        .map((problem) => problem.name)
        .join(', ')}`,
    );
  }
  return read.settings;
}

/** Everything the agent is, over the real chain and the real registry. */
function liveParts(settings: Settings) {
  const registry = createRegistryClient(settings);
  return {
    wallet: createOwnWalletLookup(registry, settings.tokenId),
    chain: createChainReader(settings),
    figures: createFigureSource(settings),
    price: MARKET_DATA_REPORT_PRICE,
  };
}

/**
 * A fresh order for each run.
 *
 * One report per order means a second run against the same order would hand
 * back the stored bytes without reading the chain — which would turn this into
 * a check of the store rather than of the chain. The height makes it vary
 * without needing a clock.
 */
async function freshOrder(settings: Settings): Promise<string> {
  const read = await createFigureSource(settings).chain();
  return `live-${read?.bestHeight ?? 'unknown'}`;
}

describe('the gate on the live checks', () => {
  it('is asserted rather than assumed: these cases need an explicit opt-in', () => {
    // Always runs, including inside a plain `npm run test:network`. It is the
    // record that the gate exists and what it is called.
    expect(ALLOWED).toBe(process.env['VG_ALLOW_LIVE_PAYMENT'] === 'yes');
    if (!ALLOWED) {
      expect(process.env['VG_ALLOW_LIVE_PAYMENT']).not.toBe('yes');
    }
  });

  it('keeps the Anthropic API behind a second, separate opt-in', () => {
    // So that confirming the chain figures cannot bill a key, and so that
    // "nothing calls Claude" is a property of the environment rather than of
    // remembering which cases do what.
    expect(SUMMARY_ALLOWED).toBe(ALLOWED && process.env['VG_ALLOW_LIVE_SUMMARY'] === 'yes');
    if (!SUMMARY_ALLOWED) {
      expect(process.env['VG_ALLOW_LIVE_SUMMARY']).not.toBe('yes');
    }
  });

  it('is a gate on top of being excluded from the standard checks', async () => {
    // `vitest.config.mjs` excludes every `*.network.test.ts`, so a commit can
    // never reach this file. Read here so both gates are described in one
    // place a person will actually look at.
    const standard = await readFile(new URL('../vitest.config.mjs', import.meta.url), 'utf8');

    expect(standard).toContain('*.network.test.ts');
  });
});

describe.runIf(ALLOWED)('a real report for a real paid order', () => {
  it('builds one from live testnet, and writes it out to be checked by hand', async () => {
    const settings = liveSettings();

    const parts = liveParts(settings);
    const order = await freshOrder(settings);

    const delivered = await createDeliver({
      payment: { wallet: parts.wallet, chain: parts.chain, price: parts.price },
      report: {
        store: createReportStore(),
        figures: parts.figures,
        // Deliberately off: confirming the chain figures must not bill a key.
        summary: NO_SUMMARY,
      },
      agentTokenId: settings.tokenId,
    })({ order, transaction: PAID_TRANSACTION });

    expect(delivered.outcome, JSON.stringify(delivered)).toBe('delivered');
    if (delivered.outcome !== 'delivered') return;

    const data = JSON.parse(delivered.report.json) as ReportData;

    // The purchase, as the agent established it from the chain and the
    // registry — not as anything told it.
    expect(data.purchase.transaction).toBe(PAID_TRANSACTION);
    expect(data.purchase.wallet).toBe(OUR_WALLET);
    expect(data.purchase.amountAtomic).toBe(MARKET_DATA_REPORT_PRICE.amount);
    expect(data.purchase.blockHash).toMatch(/^[0-9a-f]{64}$/);

    // Every section the node answered about names the block it was read at.
    for (const section of [data.figures.chain, data.figures.token, data.figures.window]) {
      if (section !== undefined) {
        expect(section.readAt).toMatch(/^[0-9a-f]{64}$/);
      }
    }
    // Testnet is idle but it is not broken: at least one section must answer,
    // or this check would pass against a node that said nothing.
    expect(data.missing.length).toBeLessThan(3);

    // No summary was asked for, so there must not be one.
    expect(data.aiSummary).toBeUndefined();
    expect(delivered.report.markdown).not.toContain('AI-written');

    // Written out so the by-hand step has something to read. A report is public
    // chain data plus an order reference; it holds no key and no setting.
    const where = join(tmpdir(), `voxel-guard-live-report-${order}`);
    await writeFile(`${where}.md`, delivered.report.markdown, 'utf8');
    await writeFile(`${where}.json`, delivered.report.json, 'utf8');

    // The figures a person is asked to confirm against the chain, and the block
    // to confirm each at. Printed because task 8.2 is a by-hand comparison.
    console.log(`[live] report written to ${where}.md and ${where}.json`);
    console.log(`[live] order ${order}`);
    if (data.figures.token !== undefined) {
      console.log(
        `[live] EUDemo total supply ${data.figures.token.totalSupplyAtomic} atomic, read at block ${data.figures.token.readAt}`,
      );
    }
    if (data.figures.chain !== undefined) {
      console.log(
        `[live] best height ${data.figures.chain.bestHeight}, finalized ${data.figures.chain.finalizedHeight}, read at block ${data.figures.chain.readAt}`,
      );
    }
  }, 120_000);
});

describe.runIf(ALLOWED)("the agent's own payment check, against the real chain", () => {
  it('accepts the transaction that really paid this agent', async () => {
    const settings = liveSettings();

    const parts = liveParts(settings);
    const checked = await checkPayment(
      { wallet: parts.wallet, chain: parts.chain, price: parts.price },
      PAID_TRANSACTION,
    );

    expect(checked.outcome, JSON.stringify(checked)).toBe('paid');
    if (checked.outcome !== 'paid') return;
    // Read from the chain's own transfer events and the registry, every time.
    expect(checked.purchase.wallet).toBe(OUR_WALLET);
    expect(checked.purchase.amountAtomic).toBe(MARKET_DATA_REPORT_PRICE.amount);
  }, 60_000);

  it('rejects the same transaction when it paid somebody else', async () => {
    const settings = liveSettings();

    const parts = liveParts(settings);

    // Real chain data, different payee. The transaction is genuinely final and
    // genuinely moved EUDemo; asked whether it paid *this* account, the honest
    // answer is no. That is the rejection this agent must get right, and it
    // costs nothing to ask.
    const checked = await checkPayment(
      {
        wallet: { find: () => Promise.resolve({ outcome: 'wallet', account: SOMEBODY_ELSE }) },
        chain: parts.chain,
        price: parts.price,
      },
      PAID_TRANSACTION,
    );

    expect(checked.outcome).toBe('unpaid');
    if (checked.outcome !== 'unpaid') return;
    expect(checked.reason).toBe(CHECK_REASONS.wrongPayee);
  }, 60_000);

  it('rejects a transaction the chain has never heard of', async () => {
    const settings = liveSettings();

    const parts = liveParts(settings);
    const checked = await checkPayment(
      { wallet: parts.wallet, chain: parts.chain, price: parts.price },
      'f'.repeat(64),
    );

    // Not `paid`, and not a crash. Which of the two non-paid outcomes it is
    // depends on how the node answers about an unknown hash, and both are
    // correct — what matters is that nothing is handed over.
    expect(checked.outcome).not.toBe('paid');
  }, 60_000);
});

describe.runIf(SUMMARY_ALLOWED)('a real AI summary, written by Claude Haiku 5.5', () => {
  it('is produced, labelled, and leaves the report intact when the key is pulled', async () => {
    const settings = liveSettings();
    expect(
      settings.anthropicApiKey,
      'ANTHROPIC_API_KEY must be in .env for this case',
    ).toBeDefined();

    const parts = liveParts(settings);
    const figures = {
      chain: await parts.figures.chain(),
      token: await parts.figures.token(),
      window: null,
    };
    expect(figures.chain ?? figures.token, 'the node must answer about something').not.toBeNull();

    // With the key: a real call to the real model.
    const written = await createClaudeSummaryWriter(
      settings.anthropicApiKey,
      settings.summaryTimeoutMs,
    ).write({
      ...(figures.chain === null ? {} : { chain: figures.chain }),
      ...(figures.token === null ? {} : { token: figures.token }),
    });

    expect(written, 'Claude produced no summary').not.toBeNull();
    if (written === null) return;
    expect(written.length).toBeGreaterThan(20);
    // The summary is prose about the figures, and must not be the figures.
    expect(written).not.toContain('|');
    console.log(`[live] summary: ${written}`);

    // And without it: the same figures, no summary, nothing reported as failed.
    const withoutKey = await createClaudeSummaryWriter(undefined, settings.summaryTimeoutMs).write({
      ...(figures.chain === null ? {} : { chain: figures.chain }),
      ...(figures.token === null ? {} : { token: figures.token }),
    });

    expect(withoutKey).toBeNull();
  }, 120_000);
});
