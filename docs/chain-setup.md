# On-chain setup

What each party needs on Concordium testnet, and how this project's parties were set up. Addresses and token ids are public.

Both agents are registered in the Concordium Agent Registry: CIS-8004 contract `12802.0`, with CIS-8 contract `12801.0`. Registration, card hosting and funding were done by hand, outside this repo.

## Player

|         |                                                                                                                                                            |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account | `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG`                                                                                                       |
| Needs   | a testnet account; allow-listed for EUDemo; an EUDemo balance                                                                                              |
| How     | create the account in Concordium Wallet for Web (testnet); allow-list and fund it through the [Allow List dApp](https://allowlist.testnet.concordium.com/) |
| Setting | `CCD_PLAYER_ACCOUNT`, `CCD_PLAYER_SIGNING_KEY` (export the key yourself; never commit it)                                                                  |

## Facilitator

|         |                                                                   |
| ------- | ----------------------------------------------------------------- |
| Account | `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`              |
| Needs   | a testnet account holding CCD; no EUDemo, no allow-list entry     |
| How     | create the account; request test CCD in Concordium Wallet for Web |
| Setting | `CCD_FACILITATOR_ACCOUNT`, `CCD_FACILITATOR_SIGNING_KEY`          |

## Verified agent — token 1309

|                |                                                                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token          | 1309, address `JyP9USAPxy4jtXQMrtKT9`                                                                                                                       |
| Payment wallet | `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1`, returned by the registry's `get_agent_wallet`                                                         |
| Name on card   | Voxel Guard Merchant                                                                                                                                        |
| Agent Card     | [gist 8767e8b7…](https://gist.github.com/ATrnd/8767e8b7ab5784c815b47780232e9677) — `agent-card.json`, served raw to the registry                            |
| Needs          | registered (agent id 1309 in `12802.0`); the SHA-256 of the card bytes matches the on-chain `metadata_hash`; the payment wallet is on the EUDemo allow list |
| Setting        | `AGENT_TOKEN_ID=1309`                                                                                                                                       |

**Do not edit token 1309's Agent Card** — any change breaks its hash match and it would verify as an impostor.

## Impostor — token 1484

|              |                                                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token        | 1484, address `JyP9XjhfyVMA6MyyU4S8Y`                                                                                                                                  |
| Name on card | Voxel Guard Courier                                                                                                                                                    |
| Agent Card   | [gist 3138383e…](https://gist.github.com/ATrnd/3138383e94eea8c5355ae9773edc418f) — `agent-card.json`, served raw to the registry                                       |
| Needs        | registered (agent id 1484 in `12802.0`), then the card **edited after registration**, so it still loads but its SHA-256 no longer matches the on-chain `metadata_hash` |
| Result       | registry check: `hash_matches_on_chain: false`, issue on `metadata_hash`                                                                                               |

## Stranger

No token and no registration. It claims no identity, so the registry is never asked and it is reported as not in the Agent Registry.

## Player's wallet (age proof)

A testnet identity in Concordium Wallet for Web with a date of birth at least 18 years ago. On testnet the identity provider is a mock and the attributes are self-entered. Accounts restored from a legacy backup file cannot create zero-knowledge proofs.
