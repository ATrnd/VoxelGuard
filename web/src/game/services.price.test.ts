/**
 * That the browser's copy of the price is the price the agent actually charges.
 *
 * The agent states its own price, as its own party: `agent/src/price.ts` is the
 * source of truth, and `eslint.config.mjs` forbids `web` importing `agent` —
 * one direction of the rule that keeps the merchant a separate process rather
 * than a module. `@voxel-guard/shared-types` cannot hold the value either,
 * because it ships no JavaScript, only the {@link Price} type.
 *
 * So the catalogue carries a third copy, and this test is what stops it drifting.
 * It reads the agent's source as **text**: reading a file is not importing it,
 * so the boundary is untouched, which is the same move
 * `web/src/assets/torii-boxes.test.ts` makes against `docs/`.
 *
 * Asserting the figure against the brief instead would let both copies drift
 * together away from what the agent charges — the exact failure this exists to
 * catch. A drift in production surfaces as a refused payment rather than a wrong
 * charge, which is survivable; this makes it not happen at all.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { EUDEMO_DECIMALS, MARKET_DATA_REPORT_PRICE } from './services';

/** `web/src/game/` → the repository root. */
const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const AGENT_PRICE = `${REPO}agent/src/price.ts`;

/**
 * The agent's figures, pulled out of its source text.
 *
 * Pinned patterns, not a parse. If the agent's file is restructured so one stops
 * matching, the extraction returns nothing and the test fails loudly — which is
 * the point. A regular expression that quietly matched nothing would make this
 * whole file pass while proving no parity at all, so each one is asserted to
 * have found something before it is compared.
 */
async function agentFigures(): Promise<{ amount: string; asset: string; decimals: string }> {
  const source = await readFile(AGENT_PRICE, 'utf8');

  const amount = /MARKET_DATA_REPORT_PRICE[^;]*?amount:\s*'(\d+)'/s.exec(source);
  const asset = /EUDEMO_ASSET:\s*EudemoAsset\s*=\s*'([A-Za-z]+)'/.exec(source);
  const decimals = /EUDEMO_DECIMALS\s*=\s*(\d+)/.exec(source);

  expect(amount?.[1], `no amount found in ${AGENT_PRICE}`).toBeDefined();
  expect(asset?.[1], `no asset found in ${AGENT_PRICE}`).toBeDefined();
  expect(decimals?.[1], `no decimals found in ${AGENT_PRICE}`).toBeDefined();

  return {
    amount: amount?.[1] ?? '',
    asset: asset?.[1] ?? '',
    decimals: decimals?.[1] ?? '',
  };
}

describe("the catalogue's price", () => {
  it('is the amount the agent charges, to the atomic unit', async () => {
    const agent = await agentFigures();

    expect(MARKET_DATA_REPORT_PRICE.amount).toBe(agent.amount);
  });

  it('names the asset the agent prices in', async () => {
    const agent = await agentFigures();

    // Where this one matters most: `@x402/concordium` resolves an unknown asset
    // name against a table holding USDR only, so a wrong name here does not
    // throw — it silently buys the wrong token.
    expect(MARKET_DATA_REPORT_PRICE.asset).toBe(agent.asset);
  });

  it('is read at the same number of decimals the agent uses', async () => {
    const agent = await agentFigures();

    expect(String(EUDEMO_DECIMALS)).toBe(agent.decimals);
  });

  it('would notice a changed figure on either side', async () => {
    const agent = await agentFigures();

    // The failing direction, against a deliberately wrong copy rather than
    // against the real one: a comparison that cannot fail proves nothing about
    // the three above.
    expect('250001').not.toBe(agent.amount);
    expect(`${MARKET_DATA_REPORT_PRICE.amount}0`).not.toBe(agent.amount);
  });

  it('reads an agent file that still declares all three figures', async () => {
    const source = await readFile(AGENT_PRICE, 'utf8');

    // If any of these names is renamed, the patterns above stop matching and
    // this test says which one went, rather than leaving a vacuous pass.
    expect(source).toContain('MARKET_DATA_REPORT_PRICE');
    expect(source).toContain('EUDEMO_ASSET');
    expect(source).toContain('EUDEMO_DECIMALS');
  });
});
