# 3 · Delivery: a report you can check

After a confirmed payment, the agent produces a market data report from live Concordium node reads. Each figure group carries the block hash it was read at.

## What the report contains

| Section               | Read with                                                                                                                           | Pinned to                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Purchase              | the payment transaction, read back with `getBlockItemStatus`                                                                        | the finalizing block from the answer                            |
| Chain                 | `getConsensusStatus()`                                                                                                              | `lastFinalizedBlock`                                            |
| Token (EUDemo)        | `getTokenInfo(EUDemo, lastFinalizedBlock)`: supply, decimals, paused, mintable, burnable, allow list, deny list, governance account | `lastFinalizedBlock`                                            |
| Recent window         | `getBlocksAtHeight` + `getBlockInfo` over 20 finalized blocks: seconds, block time, validators, transactions                        | `lastFinalizedBlock`                                            |
| In short (AI-written) | optional, Claude Haiku 5.5, from the figures above only                                                                             | labelled as AI-written; omitted if `ANTHROPIC_API_KEY` is empty |

Block-pinning applies to the agent's report figures (`agent/src/figures.ts`). The server's own status and balance reads are not pinned.

## Delivery

| Item      | Detail                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forms     | Markdown and JSON from one reading, kept per order                                                                                                                        |
| Routes    | `POST /delivery {order}` → `{deliveryRef, viewPath, downloadPath}` · `GET /delivery/view` (markdown) · `GET /delivery/download` (JSON, `content-disposition: attachment`) |
| Trigger   | automatic after a confirmed payment; the player opens it with **Open report**                                                                                             |
| Rendering | the report is treated as untrusted: parsed into DOM nodes with `textContent` only. No raw HTML, images, scripts or live links                                             |

**Code:** `agent/src/figures.ts`, `report.ts`, `summary.ts`, `chain.ts` · `server/src/delivery.ts` · `web/src/ui/delivery-panel.ts`
**Tests:** `agent/src/payment-check.test.ts`, `server/src/chain.test.ts`, delivery-panel renderer tests (hostile input); live: `agent/src/live-report.network.test.ts`
**Proof:** every report names its payment transaction and block hashes; the block each report was read at is listed in [payments](transactions/payments.md).
