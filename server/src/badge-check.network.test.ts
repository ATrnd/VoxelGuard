/**
 * The badge check against the real Concordium agent registry.
 *
 * **Not part of `npm run check` or the pre-commit hook** —
 * `vitest.config.mjs` excludes `*.network.test.ts`, and only
 * `npm run test:network` runs it. Expect it to fail when the registry or the
 * card host is down; that is its job.
 *
 * It is also the thing that would notice the registry changing how it talks,
 * which no stand-in can tell you.
 */

import { describe, expect, it } from 'vitest';

import { createBadgeCheck } from './badge-check.js';
import { createPayeeLookup } from './payee.js';
import { createRegistryClient, type RegistrySettings } from '@voxel-guard/concordium-registry';

const TESTNET: RegistrySettings = {
  registryUrl: 'https://agent-registry-mcp.concordium.com/mcp',
  network: 'testnet',
  registryTimeoutMs: 25000,
};

/**
 * The game's two known agents, by CIS-8004 token address.
 *
 * Resolved once by hand with the registry's `agent_of` tool and written down:
 * looking them up at run time would mean a second network call and would make
 * these cases slower and flakier for nothing.
 *
 * 1484's card was edited after it was pinned, so it still fetches but no longer
 * hashes to the on-chain `metadata_hash` — a permanently broken badge.
 */
const LEGIT = {
  tokenId: 1309,
  address: 'JyP9USAPxy4jtXQMrtKT9',
  /** Its CIS-8004 payment-routing wallet, which here equals its owner. */
  wallet: '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1',
} as const;
const VILLAIN = { tokenId: 1484, address: 'JyP9XjhfyVMA6MyyU4S8Y' } as const;

function badges() {
  return createBadgeCheck(createRegistryClient(TESTNET));
}

describe('the real agent registry', () => {
  it(`passes agent ${String(LEGIT.tokenId)} as legit`, async () => {
    const result = await badges().check(LEGIT.address);

    expect(result).toMatchObject({ outcome: 'passed', role: 'legit' });
    if (result.outcome !== 'passed') {
      return;
    }
    // Every check it reports holds.
    expect(result.checks.filter((check) => !check.passed)).toEqual([]);
    expect(result.issues).toEqual([]);
  });

  it(`fails agent ${String(VILLAIN.tokenId)} as villain`, async () => {
    const result = await badges().check(VILLAIN.address);

    expect(result).toMatchObject({ outcome: 'failed', role: 'villain' });
    if (result.outcome !== 'failed') {
      return;
    }
    // And says precisely why: the card no longer matches the chain.
    expect(result.checks).toContainEqual({ name: 'hash_matches_on_chain', passed: false });
    expect(result.checks).toContainEqual({ name: 'on_chain_agent_found', passed: true });
    expect(result.checks).toContainEqual({ name: 'card_fetched', passed: true });
    expect(result.issues.map((issue) => issue.field)).toContain('metadata_hash');
  });

  it('reports an unregistered token address as a stranger', async () => {
    // Well-formed, and nobody's badge.
    const result = await badges().check('JyP9ZZZZZZZZZZZZZZZZZ');

    expect(result.outcome).not.toBe('passed');
  });

  it('carries no non-boolean check into a result', async () => {
    const result = await badges().check(LEGIT.address);

    // The registry's `badge_embedding: "extension"` must not appear as a check.
    expect(JSON.stringify(result)).not.toContain('badge_embedding');
  });
});

describe('where the real registry says to pay', () => {
  it(`answers agent ${String(LEGIT.tokenId)} with its payment wallet`, async () => {
    const payee = await createPayeeLookup(createRegistryClient(TESTNET)).find(
      String(LEGIT.tokenId),
    );

    expect(payee.outcome).toBe('wallet');
    expect(payee).toMatchObject({ account: LEGIT.wallet });
  });

  it('answers with a wallet that is 50 base58 characters, payable as it stands', async () => {
    const payee = await createPayeeLookup(createRegistryClient(TESTNET)).find(
      String(LEGIT.tokenId),
    );

    expect(payee.outcome === 'wallet' && /^[1-9A-HJ-NP-Za-km-z]{50}$/.test(payee.account)).toBe(
      true,
    );
  });

  it('establishes the verdict and the token id in one answer', async () => {
    // The token id the payee lookup is keyed by comes from this same answer,
    // so a live run proves the two questions line up without a second lookup.
    const established = await badges().establish(LEGIT.address);

    expect(established.result.outcome).toBe('passed');
    expect(established.tokenId).toBe(String(LEGIT.tokenId));
  });
});
