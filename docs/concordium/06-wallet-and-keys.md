# 6 · Wallet and keys

## Who holds what

| Party                                          | Concordium key                | Signs                                                                                   |
| ---------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------- |
| Browser                                        | none                          | nothing                                                                                 |
| Server — player account `CCD_PLAYER_ACCOUNT`   | `CCD_PLAYER_SIGNING_KEY`      | EUDemo transfers                                                                        |
| Server — facilitator `CCD_FACILITATOR_ACCOUNT` | `CCD_FACILITATOR_SIGNING_KEY` | payment fees and every `register-data` transaction (trust-log checkpoints, age anchors) |
| Merchant agent                                 | none                          | nothing; settles through the facilitator over HTTP                                      |
| Concordium Wallet for Web                      | the player's own credentials  | the age proof only                                                                      |

Keys live only in the server's `.env` (git-ignored). Config errors only show the setting's name.

## Concordium Wallet for Web

Used only for the age proof. Payment is signed server-side, so the wallet is never asked to pay.

| Item       | Detail                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------- |
| Discovery  | `detectConcordiumProvider(2000)` (`@concordium/browser-wallet-api-helpers` 3.3.0)                   |
| Ability    | `requestVerifiablePresentationV1` checked by presence, without calling it                           |
| Connected? | `getMostRecentlySelectedAccount()` (no prompt); shortened account shown as 4+4 characters           |
| Connect    | `requestAccounts()`; an empty list counts as declined                                               |
| Proof      | `requestVerifiablePresentationV1(request)`, prompt timeout 180 s                                    |
| Answers    | `proof`, `declined`, `no-answer`, `absent`, `too-old`, `prompt-open`. None of them is an age result |

Confirmed by hand on 2026-12-04: the extension showed the request as a zero-knowledge proof of age 18 or older, as a date-of-birth range only.

**Code:** `web/src/services/wallet.ts`, `age-flow.ts`
**Tests:** `wallet.test.ts`, `wallet.source.test.ts` (the wallet module holds no key), `age-lock-round.test.ts`
