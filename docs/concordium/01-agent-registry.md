# 1 · Agent Registry and verification

An agent is verified against the Concordium Agent Registry (CIS-8004 badges) before the player can pay it. The browser never decides a verdict; the server does.

## How it works

| Step                    | Detail                                                                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint                | `https://agent-registry-mcp.concordium.com/mcp` (`CCD_REGISTRY_URL`); plain http refused                                                                               |
| Protocol                | MCP JSON-RPC 2.0 over `fetch`: `initialize` → `notifications/initialized` → `tools/call`. JSON and `text/event-stream` both handled; one session-recovery retry on 404 |
| Tool `check_badge`      | `{ id: <token address>, network }` → `badge_valid`, a set of boolean checks, `issues`, `token_id`                                                                      |
| Tool `get_agent_wallet` | `{ token_id, network }` → the agent's payment wallet                                                                                                                   |
| Claim guard             | A claimed token address must be base58, 15–30 characters; anything else is refused before the registry is asked                                                        |
| Verdict order           | `on_chain_agent_found === false` → **stranger** · `card_fetched === false` → **unavailable** · `badge_valid === true` → **legit** · otherwise → **villain**            |
| Token id                | Taken from the registry's answer, never from the request                                                                                                               |
| Payee                   | Only from `get_agent_wallet`. The agent finds its own wallet the same way, by `AGENT_TOKEN_ID`; it is never a setting                                                  |
| Failures                | Every failure is a value from a closed set; an unreachable registry is `unavailable`, never a verdict                                                                  |

On the game card, the real checks are grouped into four rows:

| Row                          | Registry checks                                          |
| ---------------------------- | -------------------------------------------------------- |
| Listed in the Agent Registry | `on_chain_agent_found`                                   |
| Owner's identity verified    | `badge_present`, `badge_well_formed`                     |
| Agent Card matches the chain | `has_agent_uri`, `card_fetched`, `hash_matches_on_chain` |
| Agent is active              | `status_active`                                          |

A row passes only if every check in it passes. When the answer carries more than those four checks, the card also shows "N of M checks passed" over all of them.

## The staged cast

Each round, three agents arrive in random slots. Two are staged on purpose.

| Agent                    | Claims                  | Registry answer                                                                    | Verdict                                               |
| ------------------------ | ----------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Legit, token **1309**    | `JyP9USAPxy4jtXQMrtKT9` | `badge_valid: true`, all checks pass                                               | Passed — "Agent #1309"                                |
| Impostor, token **1484** | `JyP9XjhfyVMA6MyyU4S8Y` | Found, card fetched, **`hash_matches_on_chain: false`** (issue on `metadata_hash`) | Failed — "Impostor", "Claims to be #1484"             |
| Stranger                 | nothing (`null`)        | Registry not asked                                                                 | Failed — "Unknown agent", "not in the Agent Registry" |

Token 1484's Agent Card was **deliberately edited after it was registered**, so it still fetches but no longer hashes to the on-chain `metadata_hash`. This is the attack the game teaches players to catch.

The impostor also offers a lower price (0.10 EUDemo vs 0.25) as bait. Prices are attached when the cast is formed; the card code never reads a role.

Verification signs and submits nothing. It spends nothing.

## Registration

Agent 1309 was put in the registry by two CIS-8004 calls on contract `12802.0`, both signed by its own wallet on 2026-11-19, before any round was played. Times are UTC (block time).

| UTC              | Call          | Transaction                                                                                                                    | Fee (CCD) |
| ---------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------- |
| 2026-11-19 20:55 | `register`    | [`66a8fbd6…4e3b`](https://ccdexplorer.io/testnet/transaction/66a8fbd6ce9f8367a8ab212b63a49ff6549be24ba50a39d2e3442d7dd2c54e3b) | 15.358596 |
| 2026-11-19 21:03 | `setAgentURI` | [`545c6146…4133`](https://ccdexplorer.io/testnet/transaction/545c614646c0ef173ddd2fa3230046065769508566588b70014b4aacf2214133) | 14.286229 |

`setAgentURI` points the registry at the Agent Card gist, and its bytes carry the `metadata_hash` every later check compares against. **These are setup calls, not part of the 55 in-game transactions** in [proof on chain](07-proof-on-chain.md): they built the identity the game then verifies. How both agents were set up by hand: [on-chain setup](../chain-setup.md).

**Code:** `packages/concordium-registry/src/registry.ts` · `server/src/badge-check.ts` · `server/src/payee.ts` · `agent/src/own-wallet.ts` · `web/src/game/cast-identities.ts`
**Tests:** `registry.test.ts`, `badge-check.test.ts`, `payee.test.ts`, `own-wallet.test.ts`, `verification.test.ts`; live: `badge-check.network.test.ts` (asserts the three answers above against the real registry)
**Proof:** no transaction by design. See the live test above.
