# Voxel Guard

A game that makes trusting AI agents simple for everyday users, built on Concordium testnet.

![Voxel Guard: verify before you pay](docs/img/voxel-guard-banner.png)

## The round in 60 seconds

1. **Click the torii gate** to see the services on offer.
2. **Choose Market data report** (0.25 EUDemo). Three agents walk out of the portal.
3. **Click an agent** to open its card. All three look the same; one offers a lower price.
4. **Press Verify** on each. The verdict comes from the Concordium Agent Registry and shows on the card and on the robot:
   - **Agent #1309** — verified: blue, smiling, gold marker.
   - **Impostor** — its Agent Card no longer matches the chain: red X eyes, red marker.
   - **Unknown agent** — not in the registry: grey, red marker.
5. **Pay 0.25 EUDemo** to the verified agent. Pay is blocked on the other two.
6. **Open report** to read and download it, with its proof on chain.
7. **Finish round**, then reload the page to start a new one.

Separately, the **Age-restricted shop** unlocks only with a zero-knowledge proof that you are over 18, without sharing a birthdate.

## Technical implementation

**Concordium features used:**

- **Agent Registry (CIS-8004)** — every agent is verified over the registry's MCP endpoint before payment; the server re-verifies before signing.
- **x402 payment in EUDemo (protocol-level token)** — the player pays the agent's registry wallet; a facilitator sponsors the transaction fee.
- **Node reads pinned to blocks** — the delivered report's figures each name the block they were read at.
- **V1 verifiable presentations** — an 18+ range proof from Concordium Wallet for Web, with Concordium's request and audit anchors on chain.
- **register-data transactions** — the server's hash-chained trust log is checkpointed on chain after paid rounds.
- **Concordium Wallet for Web** — wallet connection and the age proof.

**Documents:**

- [Concordium integration overview](docs/concordium/README.md) — architecture, keys, SDK versions
- [Agent Registry and verification](docs/concordium/01-agent-registry.md)
- [x402 payment in EUDemo](docs/concordium/02-payment-x402.md)
- [Delivery and the report](docs/concordium/03-delivery-report.md)
- [Zero-knowledge 18+ proof](docs/concordium/04-age-proof.md)
- [Trust log and on-chain checkpoints](docs/concordium/05-trust-log.md)
- [Wallet and keys](docs/concordium/06-wallet-and-keys.md)
- [Proof on chain](docs/concordium/07-proof-on-chain.md) — 55 testnet transactions
- [Security and failure handling](docs/concordium/08-security.md)
- [How it was built](docs/concordium/09-how-it-was-built.md)
- [Setup](docs/setup.md)
- [On-chain setup](docs/chain-setup.md)
- [How to play](docs/how-to-play.md)
- [The game world](docs/showcase.md)
- [Vision and roadmap](docs/vision.md)
- [Planned UI](docs/planned-ui.md)
- [Known issues](docs/known-issues.md)
- [Development](docs/development.md) — the three processes, the by-hand harness, the live checks and their gates, the layer boundaries

## Quick start

### Requirements

| Requirement | Detail                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Node        | 26.13.1 (`nvm use`)                                                                                                          |
| Browser     | desktop Chrome with WebGL2                                                                                                   |
| Wallet      | Concordium Wallet for Web, set to testnet, with a testnet identity at least 18 years old (not restored from a legacy backup) |

### On-chain parties

| Party          | Account / token                                                                                               | Must be                                                                                                           | Holds                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Player         | account `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG`                                                  | a testnet account, **allow-listed for EUDemo**                                                                    | **EUDemo** (0.25 per round); no CCD needed — fees are sponsored |
| Facilitator    | account `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`                                                  | a testnet account                                                                                                 | **CCD** for fees and on-chain records; no EUDemo                |
| Verified agent | token **1309** (`JyP9USAPxy4jtXQMrtKT9`), payment wallet `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` | **registered** in the Agent Registry; its Agent Card matches the on-chain record; wallet on the EUDemo allow list | receives EUDemo                                                 |
| Impostor       | token **1484** (`JyP9XjhfyVMA6MyyU4S8Y`)                                                                      | **registered**, then its Agent Card **edited** so it no longer matches the on-chain record                        | —                                                               |
| Stranger       | none                                                                                                          | **not registered**; claims nothing                                                                                | —                                                               |

How each party was set up on chain: [on-chain setup](docs/chain-setup.md). Test CCD comes from the wallet extension; EUDemo from the [Allow List dApp](https://allowlist.testnet.concordium.com/).

### Run

```sh
nvm use && npm install
cp .env.example .env     # then add your own keys and settings: docs/setup.md
npm run dev:server       # terminal 1
npm run dev:agent        # terminal 2
npm run dev:web          # terminal 3 → http://localhost:5173/
```

Claude Code helper — checks your setup by setting name only, never reads or asks for keys:

```
/setup
```

Full guide: [setup](docs/setup.md). Without funded accounts and the wallet, only part of the flow can be reached: see [what works with what](docs/setup.md#what-works-with-what). `/dev.html?dev-round` is a development harness, not part of the demo.

## Repository

| Path        | Contents                                                           |
| ----------- | ------------------------------------------------------------------ |
| `web/`      | the game: scene (three.js), UI, services                           |
| `server/`   | verification, payment, delivery, age check, facilitator, trust log |
| `agent/`    | the merchant agent that sells the report                           |
| `packages/` | shared types, the Agent Registry MCP client                        |
| `openspec/` | specs and the 35 archived changes                                  |
| `docs/`     | the documentation above                                            |

## Licence

[MIT](LICENSE). Third-party: `three` (MIT), `@concordium/web-sdk` and `@concordium/browser-wallet-api-helpers` (Apache-2.0), `@x402/core` and `@x402/concordium` (Apache-2.0), Inter and JetBrains Mono fonts (OFL-1.1).
