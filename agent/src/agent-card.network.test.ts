import { describe, expect, it } from 'vitest';

import { createRegistryClient, type RegistrySettings } from '@voxel-guard/concordium-registry';

import { createOwnWalletLookup } from './own-wallet.js';

/**
 * The agent's on-chain identity, which this change was not allowed to touch.
 *
 * **Not part of `npm run check` or the pre-commit hook** — `vitest.config.mjs`
 * excludes `*.network.test.ts`, and only `npm run test:network` runs it. Expect
 * it to fail when the registry or the card host is down; that is its job.
 *
 * This is a **regression guard, not a feature test**. `merchant-agent` moved
 * the merchant into its own process and gave it a report to sell; its
 * non-goals say the Agent Card, its gist and the agent's on-chain identity are
 * untouched. Those live outside this repository, so the only way to assert
 * "untouched" is to ask the registry what it still thinks — which is also the
 * one thing no stand-in can tell you.
 *
 * It asks through `createRegistryClient` directly rather than through the
 * server's badge check: the agent may not import the server, and that boundary
 * is the point of the change.
 */

const TESTNET: RegistrySettings = {
  registryUrl: 'https://agent-registry-mcp.concordium.com/mcp',
  network: 'testnet',
  registryTimeoutMs: 25000,
};

/**
 * The agent this process sells as.
 *
 * Written down rather than read from `.env`, so the case still runs on a
 * machine with no settings and so a mis-set `AGENT_TOKEN_ID` cannot make it
 * pass by checking a different agent.
 */
const AGENT = {
  tokenId: '1309',
  address: 'JyP9USAPxy4jtXQMrtKT9',
  /** Its CIS-8004 payment-routing wallet, which here equals its owner. */
  wallet: '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1',
} as const;

/** The two checks this file is about, by the names the registry uses. */
type Checks = Readonly<Record<string, unknown>>;

function checksOf(payload: unknown): Checks {
  const report: { readonly checks?: unknown } =
    typeof payload === 'object' && payload !== null ? payload : {};
  return typeof report.checks === 'object' && report.checks !== null
    ? (report.checks as Checks)
    : {};
}

describe(`the Agent Card for agent ${AGENT.tokenId}`, () => {
  it('still fetches, and still hashes to its on-chain metadata hash', async () => {
    const answer = await createRegistryClient(TESTNET).checkBadge(AGENT.address);

    expect(answer.ok).toBe(true);
    if (!answer.ok) return;

    const checks = checksOf(answer.payload);

    // The card is still reachable, and its bytes still hash to what the chain
    // pinned. Agent 1484's card was edited after pinning and fails the second
    // of these while passing the first — so these are genuinely two facts, and
    // asserting only the first would not notice an edited card.
    expect(checks.card_fetched).toBe(true);
    expect(checks.hash_matches_on_chain).toBe(true);
  });

  it('is still the agent the chain knows, with nothing failing', async () => {
    const answer = await createRegistryClient(TESTNET).checkBadge(AGENT.address);

    expect(answer.ok).toBe(true);
    if (!answer.ok) return;

    const checks = checksOf(answer.payload);

    expect(checks.on_chain_agent_found).toBe(true);
    // Every boolean check the registry reports holds. Broader than the two
    // above on purpose: this is what would notice a check being added that
    // this agent fails.
    const failed = Object.entries(checks).filter(([, value]) => value === false);
    expect(failed).toEqual([]);
  });

  it('is still paid at the wallet the agent sells against', async () => {
    // The identity half of the change's non-goal. If the registry ever
    // answered with a different wallet, the agent would start accepting
    // payments to an address it does not control — and `wire.ts` asks this
    // same question on every readiness attempt.
    const wallet = await createOwnWalletLookup(
      createRegistryClient(TESTNET),
      AGENT.tokenId as never,
    ).find();

    expect(wallet).toEqual({ outcome: 'wallet', account: AGENT.wallet });
  });
});
