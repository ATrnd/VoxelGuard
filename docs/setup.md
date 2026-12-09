# Setup

Voxel Guard is three processes talking to Concordium testnet. A full run needs funded testnet accounts and a wallet with a testnet identity. **Without the full setup, parts of the flow cannot be reached** — see [what works with what](#what-works-with-what).

A Claude Code helper walks through every step below: run `/setup` in Claude Code from the repo root. It checks settings by name and shape only and never reads, prints or asks for a key.

## 1. Prerequisites

| Item     | Requirement                                                                                                                                                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OS       | Any that runs Node 26 and Chrome. Only tested on macOS                                                                                                                                                                                             |
| Node     | **26.13.1** exactly (`.nvmrc`; `engines: >=26.13.1 <27.0.0`). Run `nvm use` in the repo root                                                                                                                                                       |
| Browser  | **Chrome**, with WebGL2                                                                                                                                                                                                                            |
| Wallet   | **Concordium Wallet for Web** extension, set to **testnet** in Network Settings ([concordium.com/wallet](https://www.concordium.com/wallet))                                                                                                       |
| Identity | A testnet identity in that wallet, with a date of birth at least 18 years ago. On testnet the identity provider is a mock and the attributes are self-entered. **Accounts restored from a legacy backup file cannot create zero-knowledge proofs** |

## 2. Accounts and funds

Two testnet accounts, each holding a different asset:

| Account     | Holds  | Used for                               | Suggested balance |
| ----------- | ------ | -------------------------------------- | ----------------- |
| Player      | EUDemo | paying 0.25 EUDemo per report          | 5 EUDemo          |
| Facilitator | CCD    | payment fees and every on-chain record | 100 CCD           |

| Get      | How                                                                                                                                                       |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test CCD | Request it in Concordium Wallet for Web on testnet                                                                                                        |
| EUDemo   | Get the player account allow-listed and funded through the Allow List dApp: [allowlist.testnet.concordium.com](https://allowlist.testnet.concordium.com/) |

Costs: one paid round 0.25 EUDemo (the player pays no CCD; the facilitator sponsors a 6.6–8.5 CCD fee) · one trust-log checkpoint about 6.4 CCD · one age check about 9–11.4 CCD if it passes, about 4.4–5.7 if not. **An order does not survive a page reload**, so a reload mid-round means paying again.

## 3. Install

```sh
nvm use
npm install
npm run check        # typecheck, lint, format:check, test — 3,188 tests, spends nothing
```

## 4. Configure

```sh
cp .env.example .env
```

`.env` is git-ignored. Then edit it **yourself, in your own editor**:

| Setting                             | Required        | Notes                                                                                                |
| ----------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| `CCD_NETWORK`                       | yes             | `testnet` (the only value accepted)                                                                  |
| `CCD_NODE_ADDRESS`, `CCD_NODE_PORT` | yes             | a testnet gRPC node, e.g. `grpc.testnet.concordium.com` / `20000`. The port has no default           |
| `WEB_ORIGIN`                        | yes             | `http://localhost:5173` — must match the browser address exactly (`127.0.0.1` is a different origin) |
| `CCD_PLAYER_ACCOUNT`                | yes             | player account address                                                                               |
| `CCD_PLAYER_SIGNING_KEY`            | yes, **secret** | 64 hex characters                                                                                    |
| `CCD_FACILITATOR_ACCOUNT`           | yes             | facilitator account address                                                                          |
| `CCD_FACILITATOR_SIGNING_KEY`       | yes, **secret** | 64 hex characters                                                                                    |
| `CCD_PAYMENT_CAP_ATOMIC`            | yes             | most one payment may move, atomic EUDemo (≥ `250000`)                                                |
| `AGENT_TOKEN_ID`                    | yes             | `1309`                                                                                               |
| `AGENT_URL`                         | yes             | `http://127.0.0.1:8788` (read by the server and the agent)                                           |
| `AGENT_FACILITATOR_URL`             | yes             | `http://127.0.0.1:8789`                                                                              |
| `AGE_MINIMUM_YEARS`                 | yes             | `18`                                                                                                 |
| `AGE_IDENTITY_PROVIDERS`            | yes             | comma-separated testnet IdP indices, e.g. `0,1,2,3`                                                  |
| `ANTHROPIC_API_KEY`                 | no, **secret**  | leave empty for a report without the AI summary                                                      |

Every other setting in `.env.example` has a default. **The placeholder keys in `.env.example` are not valid: the server refuses to start until both signing keys are 64 hex characters.** Config errors only show the setting's name.

## 5. Run

Three terminals, any order (server first avoids a short not-ready wait):

```sh
npm run dev:server   # 127.0.0.1:8787, facilitator on 8789
npm run dev:agent    # 127.0.0.1:8788
npm run dev:web      # localhost:5173 — the origin `WEB_ORIGIN` must name
```

Open **http://localhost:5173/**. Controls and the round are in [how to play](how-to-play.md).

Checks: `curl http://127.0.0.1:8787/health` → `{"up":true,"network":"testnet"}` · `curl http://127.0.0.1:8788/health` → `{"ready":true}` · `npm run preflight:anchor -w @voxel-guard/server` prints both balances, read-only.

`/dev.html?dev-round` is a development and testing harness. It is not part of the demo and is not meant for judging.

## What works with what

| Set up                                                                      | Scene, gate, robots | Verify                              | Pay + report | Age proof |
| --------------------------------------------------------------------------- | ------------------- | ----------------------------------- | ------------ | --------- |
| `npm run dev:web` only                                                      | yes                 | no (shows CHECK UNAVAILABLE)        | no           | no        |
| Server with all settings, keys any valid 64-hex, accounts unfunded          | yes                 | **yes** (read-only, spends nothing) | no           | no        |
| + real keys, player funded with EUDemo, facilitator with CCD, agent running | yes                 | yes                                 | **yes**      | no        |
| + wallet extension with a testnet identity                                  | yes                 | yes                                 | yes          | **yes**   |
