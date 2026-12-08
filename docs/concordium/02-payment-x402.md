# 2 · Payment: x402 in EUDemo, fee sponsored

The player pays the verified agent **0.25 EUDemo** for a report, using the x402 protocol over Concordium. A facilitator sponsors the transaction fee, so the player pays no CCD.

## Parties

| Role               | Process                      | Key                                                           |
| ------------------ | ---------------------------- | ------------------------------------------------------------- |
| Payer (the player) | server                       | `CCD_PLAYER_SIGNING_KEY` — signs the EUDemo transfer          |
| Facilitator        | server, own listener on 8789 | `CCD_FACILITATOR_SIGNING_KEY` — pays the fee; holds no EUDemo |
| Merchant           | agent process                | none                                                          |

The browser holds no key. It asks the server to pay.

## EUDemo

| Item     | Value                                                      |
| -------- | ---------------------------------------------------------- |
| Token id | `EUDemo` (protocol-level token)                            |
| Decimals | 6 — 1,000,000 atomic = 1 EUDemo                            |
| Price    | `250000` atomic = 0.25 EUDemo                              |
| On chain | `TokenUpdate` transaction carrying a `TokenTransfer` event |
| Amounts  | atomic units as strings, compared as `bigint`              |

## Round trip

1. Browser → `POST /pay {order, claimedToken, amountAtomic}`.
2. Server guards, in order: ledger readable and no earlier attempt for the order · **re-verify the agent** through the registry · payee from `get_agent_wallet` · amount equals the server's own price · under `CCD_PAYMENT_CAP_ATOMIC` · balance sufficient · ledger written as `recorded` **before** signing.
3. Server → agent `GET /report?order=…` → `402` with `PAYMENT-REQUIRED`.
4. Server builds the payload (`@x402/concordium/exact/client`), spend controls allow only `EUDemo` up to the cap → `GET` again with `PAYMENT-SIGNATURE`.
5. Agent verifies, refuses a request with no order, then settles through the facilitator (`POST /settle`: sign fee, submit, wait for finalization, 60 s).
6. Agent reads the transaction back from the node and checks it paid **this agent** at least its price, finalized. Only then it produces the report.
7. Server stores the report, ledger → `settled`, answers the browser.

| Item          | Value                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Libraries     | `@x402/core`, `@x402/concordium` 2.32.0, scheme `exact`                                                                    |
| Network id    | the literal testnet CAIP-2 id                                                                                              |
| Headers       | `PAYMENT-REQUIRED`, `PAYMENT-SIGNATURE`, `PAYMENT-RESPONSE`                                                                |
| Signing queue | one queue for everything the facilitator signs, so a payment and a register-data transaction never race for the same nonce |

## Outcomes

| Outcome | Meaning                      | Card offers                            |
| ------- | ---------------------------- | -------------------------------------- |
| paid    | finalized on chain           | View payment, then the report          |
| pending | submitted, not yet confirmed | Check again (reads status, never pays) |
| failed  | nothing moved                | Retry                                  |
| unsure  | value may have moved         | Check again, never Retry               |

`refused` is possible only before the signature exists. After it, the worst case is `pending`.

**Fee sponsorship, read off the chain:** on all 15 payments the facilitator `39N2jBEw…bE3b2thNdL` paid the fee (6.6–8.5 CCD) and the player's own cost was `0`.

**Code:** `server/src/payment.ts`, `payer.ts`, `paying.ts`, `facilitator.ts`, `ledger.ts`, `signing-queue.ts` · `agent/src/merchant.ts`, `deliver.ts`, `payment-check.ts`
**Tests:** `payer.test.ts`, `facilitator.test.ts`, `payment.test.ts`, `paying.test.ts`, `x402-gate.test.ts`, `agent/src/round-trip.test.ts`; live (gated `VG_ALLOW_LIVE_PAYMENT=yes`): `payment.network.test.ts`, `agent-sells.network.test.ts`
**Proof:** 15 settled payments, 3.75 EUDemo in total. Best example: [`236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce`](https://ccdexplorer.io/testnet/transaction/236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce). Full list: [payments](transactions/payments.md).
