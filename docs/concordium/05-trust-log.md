# 5 · Trust log and on-chain checkpoints

The server keeps an append-only, hash-chained record of what it decided: each verification, payment, delivery and age check. After paid rounds, the head of that record is written to Concordium as a `register-data` transaction (a checkpoint), so the record cannot be rewritten afterwards without the chain showing it.

In the code, checkpoints are named `anchor` (`anchor.ts`, `POST /anchor`, `preflight:anchor`). "Request anchor" and "audit anchor" are Concordium's own terms for the age-check records.

| On-chain record                                 | Bytes                                                                 | Written                                                 | Waits for finalization                        |
| ----------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------- |
| Trust-log checkpoint (ours)                     | JSON `{v, seq, hash, prev}`, 164–165 bytes (the first: 90, no `prev`) | after paid rounds settle, or on demand (`POST /anchor`) | yes, and the bytes are read back and compared |
| Age request anchor `CCDVRA` (Concordium format) | CBOR, 61 bytes                                                        | before the wallet sees the request                      | yes                                           |
| Age audit anchor `CCDVAA` (Concordium format)   | CBOR, 61 bytes                                                        | after a pass                                            | no                                            |

| Item                 | Detail                                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Transaction          | `Transaction.registerData` → `signAndFinalize` → `sendTransaction`; expiry 300 s; nonce read inside the signing queue      |
| Size limit           | 256 bytes (chain limit), checked before submitting                                                                         |
| Contents             | hashes only: no order reference, no account address, no personal data                                                      |
| Chain of checkpoints | each checkpoint's `prev` is the previous checkpoint's transaction hash, so the sequence can be walked from the chain alone |
| Read-back            | `npm run preflight:anchor -w @voxel-guard/server -- <tx>` resolves any checkpoint or age anchor, read-only, free           |
| Cost                 | about 6.4 CCD per trust-log checkpoint (larger payload), 4.4–5.7 per age anchor                                            |

**Code:** `server/src/anchor-node.ts`, `anchor-bytes.ts`, `anchor.ts`, `anchoring.ts`, `log-chain.ts`, `recording.ts`
**Tests:** `anchor.test.ts`, `anchor-bytes.test.ts`, `anchor-index.test.ts`, `anchoring.test.ts`, `anchor-standing.test.ts`, `log-chain.test.ts`; live (gated): `anchor.network.test.ts`
**Proof:** [16 checkpoints](transactions/trust-log-checkpoints.md). The one written automatically after a paid round, with nobody pressing anything: [`7f16efdd…d326`](https://ccdexplorer.io/testnet/transaction/7f16efddd48863fe7823a08e13d4dc50b724e7a3b78062173945b4e17ce2d326).
