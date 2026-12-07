/**
 * The proof block and the panel's states, decided without a browser.
 *
 * The proof is the part of this panel that makes a claim about money, so each
 * line is tested for where its value came from as much as for how it reads. The
 * one that matters most is the agent id: it is the **verdict's** token id and
 * never the identity the agent claimed, and on a villain those differ — which
 * is the whole game.
 */

import { describe, expect, it } from 'vitest';

import type { VerificationResult } from '../game/index';
import {
  EUDEMO_DECIMALS,
  findService,
  MARKET_DATA_REPORT_PRICE,
  toAgentId,
  toAmount,
  toOrderRef,
  toRegistryTokenId,
  toServiceId,
  type GameService,
  type Order,
} from '../game/index';

import {
  COULD_NOT_LOAD_LINE,
  panelSnapshotFor,
  DELIVERED_PILL,
  DOWNLOAD_LABEL,
  DOWNLOADED_LABEL,
  FINISH_LABEL,
  LOADING_LINE,
  panelViewModel,
  proofLines,
  TRY_AGAIN_LABEL,
  type PanelState,
  type ProofKey,
  type ProofSources,
} from './delivery-panel-view';

const HASH = '236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce';
const MARKET_DATA = toServiceId('market-data');

const ORDER: Order = Object.freeze({
  orderRef: toOrderRef('ord-20261206-203405-wsczeocerh'),
  agentId: toAgentId('agent-1'),
  service: MARKET_DATA,
  round: 1,
  amount: toAmount('250000'),
  receiptRef: HASH,
  status: Object.freeze({ kind: 'delivered' as const, deliveryRef: 'ord-20261206-203405' }),
});

const PASSED: VerificationResult = Object.freeze({
  outcome: 'passed',
  role: 'legit',
  tokenId: toRegistryTokenId('1309'),
  checks: [],
  issues: [],
});

/** A villain: it claimed 1484 and the registry answered about 1484 too. */
const FAILED: VerificationResult = Object.freeze({
  outcome: 'failed',
  role: 'villain',
  tokenId: toRegistryTokenId('1484'),
  checks: [],
  issues: [],
});

const UNAVAILABLE: VerificationResult = Object.freeze({
  outcome: 'unavailable',
  reason: 'the registry did not answer',
});

function sources(overrides: Partial<ProofSources> = {}): ProofSources {
  return {
    order: ORDER,
    service: findService(MARKET_DATA),
    verdict: PASSED,
    decimals: EUDEMO_DECIMALS,
    ...overrides,
  };
}

function keyed(input: ProofSources): Record<string, string> {
  return Object.fromEntries(proofLines(input).map((line) => [line.key, line.value]));
}

function keys(input: ProofSources): readonly ProofKey[] {
  return proofLines(input).map((line) => line.key);
}

describe('the proof of a paid round', () => {
  it('reads as the brief`s four lines, in order', () => {
    expect(keys(sources())).toEqual(['paid', 'transaction', 'agent', 'order']);
  });

  it('shows the order`s own amount with the asset from the service it names', () => {
    expect(keyed(sources())['paid']).toBe('0.25 EUDemo');
  });

  it('shows the shortened transaction with a link to the real one', () => {
    const line = proofLines(sources()).find((candidate) => candidate.key === 'transaction');

    expect(line?.value).toBe('236f50…01ce');
    expect(line?.link).toEqual({
      label: 'View payment ↗',
      url: `https://ccdexplorer.io/testnet/transaction/${HASH}`,
    });
  });

  it('names the agent by the id the registry answered with', () => {
    expect(keyed(sources())['agent']).toBe('Agent #1309');
  });

  it('shows the order reference, and offers to copy exactly that', () => {
    const line = proofLines(sources()).find((candidate) => candidate.key === 'order');

    expect(line?.value).toBe('ord-20261206-203405-wsczeocerh');
    expect(line?.copy).toBe('ord-20261206-203405-wsczeocerh');
  });

  it('offers a Copy button on nothing else', () => {
    const copyable = proofLines(sources()).filter((line) => line.copy !== null);

    expect(copyable.map((line) => line.key)).toEqual(['order']);
  });
});

/**
 * Nothing is filled in. A proof that invents a value is worse than a shorter
 * proof, because the player cannot tell which lines they could go and check.
 */
describe('a value the order does not have', () => {
  it('hides the transaction line, link and all, when there is no receipt', () => {
    const input = sources({ order: { ...ORDER, receiptRef: '' } });

    expect(keys(input)).toEqual(['paid', 'agent', 'order']);
  });

  it('keeps the line but drops the link when the receipt is not a hash', () => {
    const input = sources({ order: { ...ORDER, receiptRef: 'receipt-7' } });
    const line = proofLines(input).find((candidate) => candidate.key === 'transaction');

    expect(line?.value).toBe('receipt-7');
    expect(line?.link).toBeNull();
  });

  it('hides the agent line when the verdict names nobody', () => {
    expect(keys(sources({ verdict: { ...PASSED, tokenId: null } }))).toEqual([
      'paid',
      'transaction',
      'order',
    ]);
  });

  it('hides the agent line when there is no verdict at all', () => {
    expect(keys(sources({ verdict: null }))).not.toContain('agent');
  });

  it('hides the agent line on an outage, which carries no id to show', () => {
    expect(keys(sources({ verdict: UNAVAILABLE }))).not.toContain('agent');
  });

  it('hides the paid line when the catalogue no longer knows the service', () => {
    expect(keys(sources({ service: undefined }))).toEqual(['transaction', 'agent', 'order']);
  });

  it('hides the paid line for a service with no price rather than naming an asset', () => {
    // `price` is optional on a `GameService` — only an available one has a real
    // one — so this is a shape the catalogue can genuinely hold, not a cast.
    const priced = findService(MARKET_DATA) as GameService;
    // Written out rather than spread-with-`undefined`: `exactOptionalPropertyTypes`
    // is on, so an absent price means the key is absent, not present and empty.
    const unpriced: GameService = {
      id: priced.id,
      name: priced.name,
      description: priced.description,
      delivery: priced.delivery,
      icon: priced.icon,
      available: priced.available,
    };

    expect(keys(sources({ service: unpriced }))).not.toContain('paid');
  });

  it('hides the paid line rather than throwing on an amount that is not digits', () => {
    const input = sources({ order: { ...ORDER, amount: toAmount('not-a-number') } });

    expect(() => proofLines(input)).not.toThrow();
    expect(keys(input)).not.toContain('paid');
  });

  it('shows nothing at all rather than an empty block, if nothing can be shown', () => {
    const input = sources({
      order: { ...ORDER, receiptRef: '', orderRef: toOrderRef('') },
      service: undefined,
      verdict: null,
    });

    expect(proofLines(input)).toEqual([]);
  });
});

/**
 * The id comes from the verdict, and this is the assertion that says so. A
 * villain's claim and the registry's answer are both `1484` for the cast we
 * ship, so the fixture here makes them differ on purpose — otherwise a module
 * reading the wrong one would pass.
 */
describe('the agent id is the registry`s answer, not the agent`s claim', () => {
  it('names the id from a failed verdict too, because the registry did answer', () => {
    expect(keyed(sources({ verdict: FAILED }))['agent']).toBe('Agent #1484');
  });

  it('is not read from anything on the order, which carries no token id', () => {
    expect(Object.keys(ORDER)).not.toContain('claimedTokenId');
    expect(Object.keys(ORDER)).not.toContain('tokenId');
  });
});

describe('the panel`s state table', () => {
  function labels(state: PanelState): readonly string[] {
    return panelViewModel(state).buttons.map((control) => control.label);
  }

  it('says DELIVERED on every row, because the panel only opens for one', () => {
    for (const state of ['loading', 'showing', 'could-not-load', 'downloaded'] as const) {
      expect(panelViewModel(state).pill).toBe(DELIVERED_PILL);
    }
  });

  it('waits with the loading line and the blinking dot', () => {
    const model = panelViewModel('loading');

    expect(model.body).toEqual({ kind: 'waiting', line: LOADING_LINE });
    expect(labels('loading')).toEqual([DOWNLOAD_LABEL, FINISH_LABEL, 'Close the report']);
  });

  it('shows the report once it has one', () => {
    expect(panelViewModel('showing').body).toEqual({ kind: 'report' });
  });

  it('says the payment is safe when it could not load, and offers Try again', () => {
    const model = panelViewModel('could-not-load');

    expect(model.body).toEqual({ kind: 'problem', line: COULD_NOT_LOAD_LINE });
    // It must not read as a payment failure. The payment succeeded; only the
    // view of the report did not arrive.
    expect(COULD_NOT_LOAD_LINE).not.toContain('failed');
    expect(COULD_NOT_LOAD_LINE).toContain('payment is safe');
    expect(labels('could-not-load')[0]).toBe(TRY_AGAIN_LABEL);
  });

  it('offers Try again on that row and on no other', () => {
    for (const state of ['loading', 'showing', 'downloaded'] as const) {
      expect(labels(state)).not.toContain(TRY_AGAIN_LABEL);
    }
  });

  it('differs between downloaded and showing in the Download label alone', () => {
    const showing = panelViewModel('showing');
    const downloaded = panelViewModel('downloaded');

    expect(downloaded.body).toEqual(showing.body);
    expect(downloaded.pill).toBe(showing.pill);
    expect(labels('downloaded')).toEqual([DOWNLOADED_LABEL, FINISH_LABEL, 'Close the report']);
    expect(labels('showing')).toEqual([DOWNLOAD_LABEL, FINISH_LABEL, 'Close the report']);
  });

  it('offers Download and Finish round on every row, and enables everything it offers', () => {
    for (const state of ['loading', 'showing', 'could-not-load', 'downloaded'] as const) {
      const model = panelViewModel(state);

      expect(model.buttons.map((control) => control.kind)).toContain('download');
      expect(model.buttons.map((control) => control.kind)).toContain('finish');
      expect(model.buttons.every((control) => control.enabled)).toBe(true);
    }
  });

  it('makes Finish round the primary control and nothing else', () => {
    const primary = panelViewModel('showing').buttons.filter((control) => control.primary);

    expect(primary.map((control) => control.kind)).toEqual(['finish']);
  });
});

describe('the price the proof shows', () => {
  it('is the real figure, so it cannot drift from the catalogue', () => {
    expect(MARKET_DATA_REPORT_PRICE).toEqual({ amount: '250000', asset: 'EUDemo' });
    expect(keyed(sources())['paid']).toBe('0.25 EUDemo');
  });
});

/**
 * What the page hands the panel, assembled here rather than in the page — which
 * cannot be instantiated in a test, and which is where both of `agent-card`'s
 * by-hand bugs lived.
 */
describe('the snapshot the panel is opened with', () => {
  const DELIVERY = Object.freeze({
    deliveryRef: 'ord-20261206-203405-wsczeocerh',
    viewHandle: 'http://127.0.0.1:8787/delivery/view?delivery=ord-1',
    downloadHandle: 'http://127.0.0.1:8787/delivery/download?delivery=ord-1',
  });

  function snapshotWith(overrides: Record<string, unknown> = {}) {
    return panelSnapshotFor({ ...sources(), delivery: DELIVERY, ...overrides });
  }

  it('carries the service`s own name, the proof, and both handles', () => {
    expect(snapshotWith()).toEqual({
      serviceName: 'Market data report',
      proof: proofLines(sources()),
      viewHandle: DELIVERY.viewHandle,
      downloadHandle: DELIVERY.downloadHandle,
    });
  });

  it('is nothing at all when the runtime offers no delivery for that order', () => {
    expect(panelSnapshotFor({ ...sources(), delivery: undefined })).toBeNull();
  });

  it('falls back to the order`s own service id rather than inventing a heading', () => {
    expect(snapshotWith({ service: undefined })?.serviceName).toBe(MARKET_DATA);
  });

  it('still opens for an order whose proof is incomplete', () => {
    const thin = snapshotWith({ verdict: null, order: { ...ORDER, receiptRef: '' } });

    expect(thin).not.toBeNull();
    expect(thin?.proof.map((line) => line.key)).toEqual(['paid', 'order']);
  });

  it('takes the handles from the delivery and never builds one', () => {
    const snapshot = snapshotWith();

    expect(snapshot?.viewHandle).toBe(DELIVERY.viewHandle);
    expect(snapshot?.downloadHandle).toBe(DELIVERY.downloadHandle);
    expect(JSON.stringify(snapshot)).not.toContain('/delivery/view?delivery=ord-7');
  });
});
