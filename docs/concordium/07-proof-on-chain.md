# 7 · Proof on chain

Every Concordium testnet transaction this project made: **45**, all finalized. Each one was confirmed with a free node read; times are block times (UTC). Links open ccdexplorer.io.

Two further confirmed transactions are deliberately **not** counted here: a 2026-11-04 `register-data` signed by a third account, which is prior art and not this project's, and the EUDemo faucet's funding of the player, which the faucet sent. The 12 request anchors are an established floor rather than a proven ceiling — the SDK in use cannot enumerate an account's transactions, so each one is confirmed individually and the count is bounded above by the explorer's own total for the account.

| Type                             | Count  | Full list                                                          |
| -------------------------------- | ------ | ------------------------------------------------------------------ |
| EUDemo payment (`TokenTransfer`) | 15     | [payments](transactions/payments.md)                               |
| Age request anchor `CCDVRA`      | 12     | [age anchors](transactions/age-anchors.md)                         |
| Age audit anchor `CCDVAA`        | 5      | [age anchors](transactions/age-anchors.md#audit-anchors-ccdvaa--5) |
| Trust-log checkpoint             | 13     | [checkpoints](transactions/trust-log-checkpoints.md)               |
| **Total**                        | **45** |                                                                    |

## Parties

| Role                                             | Address                                              |
| ------------------------------------------------ | ---------------------------------------------------- |
| Player (pays EUDemo)                             | `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG` |
| Facilitator (sponsors fees, signs register-data) | `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL` |
| Agent 1309 payment wallet                        | `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` |

## Best example per type

| Type                 | Transaction                                                                                                                    | Why                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Payment              | [`236f50b6…01ce`](https://ccdexplorer.io/testnet/transaction/236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce) | First payment from the game page: one `TokenTransfer` of 250000 atomic units — 0.25 EUDemo — fee sponsored, player's cost 0 |
| Age request anchor   | [`d1cc708a…51ad`](https://ccdexplorer.io/testnet/transaction/d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad) | The first passed age check's request                                                                                        |
| Age audit anchor     | [`79843c2e…66db`](https://ccdexplorer.io/testnet/transaction/79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db) | Written 14 s after that request; carries the hash of the server's record of the pass                                        |
| Trust-log checkpoint | [`7f16efdd…d326`](https://ccdexplorer.io/testnet/transaction/7f16efddd48863fe7823a08e13d4dc50b724e7a3b78062173945b4e17ce2d326) | Written automatically after a paid round settled                                                                            |

## Costs, measured

| Item                 | Cost                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------- |
| One paid round       | 0.25 EUDemo; the player pays no CCD. Sponsored fee 6.6–8.5 CCD, paid by the facilitator |
| Age anchor           | 4.4–5.6 CCD each, so a passed check (request + audit) 8.9–11.2 CCD                      |
| Trust-log checkpoint | 5.1–6.7 CCD, about 6.3 on average                                                       |
| All 45               | 3.75 EUDemo; 282.37 CCD of fees (116.05 sponsored payment fees, 166.32 register-data)   |

Fees rose between 4 and 7 December, which is why the ranges are wide.

Any **age** anchor can be read back for free, and the tool says which of the two kinds it is: `npm run preflight:anchor -w @voxel-guard/server -- <transaction>`. A trust-log checkpoint is registered data too, but it carries no age-anchor tag, so the same command reports it as "registered data, but neither kind of age anchor" — which confirms the chain has it and does not decode it.
