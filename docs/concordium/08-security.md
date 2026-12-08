# 8 · Security and failure handling

## Money

| Guard                                                                                                              | Where                                                           |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| The browser holds no key and cannot send a verdict, payee or amount the server trusts                              | `server/src/http.ts` (request parsers reject unexpected fields) |
| The server re-verifies the agent before every payment                                                              | `server/src/payment.ts`                                         |
| Payee comes from the registry, never from a request                                                                | `server/src/payee.ts`, `agent/src/merchant.ts`                  |
| Exact price, `CCD_PAYMENT_CAP_ATOMIC` cap, balance check — all before signing                                      | `server/src/payment.ts`, `payer.ts`                             |
| Ledger written before submission; one attempt per order; an unreadable ledger refuses rather than reading as empty | `server/src/ledger.ts`                                          |
| x402 spend controls allow only `EUDemo` up to the cap                                                              | `server/src/payer.ts`                                           |
| The agent checks on chain that the transaction paid it before delivering                                           | `agent/src/deliver.ts`, `payment-check.ts`                      |
| One signing queue for the shared facilitator account (no nonce races)                                              | `server/src/signing-queue.ts`                                   |
| Automated tests never spend; live tests require `VG_ALLOW_LIVE_PAYMENT=yes`                                        | `*.network.test.ts`                                             |

## Failures are never verdicts

| Situation                               | Shown as                                               |
| --------------------------------------- | ------------------------------------------------------ |
| Registry unreachable                    | CHECK UNAVAILABLE, with Try again                      |
| Payment submitted but unconfirmed       | PAYMENT PENDING, with Check again                      |
| Value may have moved                    | Check again, no Retry                                  |
| Node slow or silent during an age check | "We couldn't complete the check. Nothing was decided." |
| Report fails to load after payment      | "Your payment is safe." with Try again                 |

## Data

| Rule                | Detail                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Secrets             | Two signing keys and an optional Anthropic key, in a git-ignored `.env`. Config errors only show the setting's name.            |
| Personal data       | The age proof reveals no attribute. On-chain records and the trust log hold hashes only: no session, address or order reference |
| Untrusted content   | The agent's report (including AI text) is rendered as plain DOM text: no HTML, images, scripts or live links, for security      |
| Before verification | A card shows no name, id or claim — only the agent's position and its offer price                                               |
| Network exposure    | Server, facilitator and agent listen on `127.0.0.1` only; CORS allows exactly `WEB_ORIGIN`                                      |
| Request size        | 4 KiB per route; 64 KiB for the age proof only                                                                                  |
