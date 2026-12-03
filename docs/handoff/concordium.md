# Concordium facts

Testnet only. Every setting named here is documented in `.env.example`, which
is the authoritative list; the requirements are in `openspec/specs/x402-payment`
and `openspec/specs/agent-badge-check`. **Public addresses only below — no key,
ever.**

## The registry

- `https://agent-registry-mcp.concordium.com/mcp`, over MCP, the default for
  `CCD_REGISTRY_URL`. Plain http is refused. Timeout 15000 ms, longer than the
  node's, because a badge check fetches the agent's card over the internet
  before answering.
- Two questions, and they are separate: **`check_badge`** by token id gives the
  verdict and the owner; **`get_agent_wallet`** by that same token id gives the
  CIS-8004 payment-routing wallet. The payee is only ever the second answer —
  see `handoff/decisions.md`.

## The node

`grpc.testnet.concordium.com:20000`, 5000 ms timeout (`CCD_NODE_*`).

## EUDemo

- A PLT with **6 decimals**; `1000000` atomic units is 1 EUDemo.
- Its token id is spelled **`EUDemo`** by the registry, the chain and x402
  alike (`EUDEMO_ASSET` in `server/src/price.ts`).
- The one service costs **0.25 EUDemo** = `250000` atomic units.
- `CCD_PAYMENT_CAP_ATOMIC=1000000` is a backstop against a wrong price, not a
  limit the demo runs up against.

## x402

- The **merchant** is the agent: it states its own price and establishes its own
  payment on the chain before delivering. It holds no key and no account, so its
  settings have no field one could be put in.
- The **facilitator** belongs to the server, holds the fee-paying key, and
  listens on a fixed loopback port (`CCD_FACILITATOR_PORT=8789`) because an x402
  resource server asks a facilitator what it supports before serving anything.
  `AGENT_FACILITATOR_URL` must point at it. Start order does not matter: the
  agent retries and reports itself not ready on `/health` until it connects.
- Ports: server 8787, agent 8788, facilitator 8789, web dev server 5173. All on
  127.0.0.1, and that address is deliberately not a setting.

## Accounts and identities (public)

- Player, EUDemo is paid from it —
  `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG`
- Facilitator, pays the chain fee in CCD and holds **no** EUDemo —
  `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`
- Legit merchant agent, **token id 1309** (`AGENT_TOKEN_ID`), registry address
  `JyP9USAPxy4jtXQMrtKT9`, payment wallet
  `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` — which here **equals**
  its owner, which is why a fixture must have wallet ≠ owner.

## Anchoring the record

- The trust log's latest hash is written with a **register-data** transaction,
  signed by the **facilitator** account above — the one that already holds CCD
  and no EUDemo, because a register-data fee is paid in CCD.
- `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS`, optional, default 60000 — the same wait
  a settlement gets. A register-data transaction was observed finalising in
  about 7 s.
- Because the facilitator also settles payments, **everything that account
  signs goes through one queue**, so two transactions never claim the same
  nonce. An anchor releases the queue after submitting; a settlement holds it
  to the end, because the library will not let that call be divided. Moving
  anchors to their own account is owed before production — see
  `handoff/obligations.md`.
- The anchored bytes are at most 167 of the 256 a transaction may carry: a
  version, a position and two hashes. **No order reference and no address.**
- **An anchor costs about 5.8 CCD.** Measured by hand on 2026-12-03: the fee
  account went 19966.644427 → 19936.742820 CCD over four anchors and one
  settlement. Not sponsored, so it is the facilitator's own fee.

## Anchors written for real

All on 2026-12-03, by hand, from the harness. Each `prev` is the one above it,
which is the chain of anchors read from the chain alone.

- `986c98fc…feeb9` — the first, at entry 12. Names no predecessor.
- `1d6d90f1…4bbb3` — at entry 13, `prev` = `986c98fc…feeb9`. Decoded on
  ccdexplorer to confirm it.
- `7f16efdd…2e326` — **written with nobody pressing anything**, after the paid
  round below settled.
- `293c9345…b3f49` — at entry 18, pressed after the report was viewed and
  downloaded, to pin the three entries the automatic anchor could not reach.

The paid round that triggered the third: order
`ord-20261203-105006-yuzfgjujcz`, payment `f0476a73…20059`, 250000 EUDemo to
agent 1309's wallet.

## Payments made for real

`3fd36b2f…13605` (from the dev page) and `775fcf9f…e946` (a by-hand live
check): both finalized, each one `TokenTransfer` of 250000 EUDemo from the
player to agent 1309's own wallet.
