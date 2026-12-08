# Concordium integration

Voxel Guard runs on Concordium **testnet**. Every Concordium feature listed here is called from the player-facing game at `/` and has been tested on chain.

## Features

| #   | Feature                                                              | Used for                                                      | Proof                                                        |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | [Agent Registry (CIS-8004) over MCP](01-agent-registry.md)           | Verify an agent before paying it; find its payee wallet       | Read-only, no transaction                                    |
| 2   | [x402 payment in EUDemo (PLT), fee sponsored](02-payment-x402.md)    | Pay an agent 0.25 EUDemo for a report                         | [all payments](transactions/payments.md)                     |
| 3   | [Node reads for the report](03-delivery-report.md)                   | Report figures, each tagged with the block it was read at     | [block hashes per report](transactions/payments.md)          |
| 4   | [V1 verifiable presentation, 18+ in zero knowledge](04-age-proof.md) | Unlock the age-restricted shop without sharing a birthdate    | [all request and audit anchors](transactions/age-anchors.md) |
| 5   | [Trust log checkpoints (register-data)](05-trust-log.md)             | Write the state of the server's hash-chained log to the chain | [all checkpoints](transactions/trust-log-checkpoints.md)     |
| 6   | [Concordium Wallet for Web](06-wallet-and-keys.md)                   | Connect, then produce the age proof                           | Confirmed by manual testing                                  |

Supporting pages: [proof on chain](07-proof-on-chain.md) (45 testnet transactions) · [security and failure handling](08-security.md) · [how it was built](09-how-it-was-built.md) · [known issues](../known-issues.md).

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>game at :5173<br/>holds no key"] -->|HTTP| S["Server :8787<br/>verify · pay · deliver · age check<br/>player key · facilitator key"]
  S --- F["Facilitator :8789<br/>(inside the server)<br/>sponsors fees"]
  S -->|x402 GET /report| A["Merchant agent :8788<br/>sells the report<br/>holds no key"]
  A -->|verify / settle| F
  S -->|MCP check_badge, get_agent_wallet| R["Agent Registry MCP<br/>agent-registry-mcp.concordium.com"]
  A -->|get_agent_wallet| R
  S -->|gRPC| N["Concordium testnet node"]
  A -->|gRPC| N
  F -->|gRPC| N
  B -.->|injected API| W["Concordium Wallet for Web"]
```

| Process                             | Port | Holds                                                   |
| ----------------------------------- | ---- | ------------------------------------------------------- |
| Web (Vite)                          | 5173 | nothing                                                 |
| Server                              | 8787 | `CCD_PLAYER_SIGNING_KEY`, `CCD_FACILITATOR_SIGNING_KEY` |
| Facilitator (in the server process) | 8789 | uses the facilitator key                                |
| Merchant agent                      | 8788 | no Concordium key; optional `ANTHROPIC_API_KEY`         |

All three back-end listeners bind to `127.0.0.1` (a constant, not a setting).

## SDKs

| Package                                  | Version | Used in            |
| ---------------------------------------- | ------- | ------------------ |
| `@concordium/web-sdk`                    | 12.1.0  | web, server, agent |
| `@concordium/browser-wallet-api-helpers` | 3.3.0   | web                |
| `@x402/core`, `@x402/concordium`         | 2.32.0  | server, agent      |
| `@grpc/grpc-js`                          | 1.14.7  | server, agent      |

The registry MCP client is hand-written (`packages/concordium-registry`), no MCP SDK.
