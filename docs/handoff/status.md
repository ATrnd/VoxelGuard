# Status

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**: verification asks the Concordium agent registry, payment moves
real testnet EUDemo over x402 to the agent's own on-chain wallet confirmed by
re-reading the chain, and the report the agent produced for that payment came
back through the server to the browser. No log, no player-facing UI.

## Capabilities

**17 capabilities, 190 requirements.** Each one's requirements live in
`openspec/specs/<name>/spec.md` — read those, not a summary of them. The counts
below are the promoted ones; `agent-delivery` adds to five of them and its
deltas are promoted when it is archived, not before.

| capability           | reqs | what it owns                                            |
| -------------------- | ---- | ------------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                    |
| `server-runtime`     | 21   | where the server listens, configured, and its routes    |
| `round-runtime`      | 20   | the player's actions, guards, findings, unresolved      |
| `dev-round-page`     | 16   | the harness: a round played by hand, and only in dev    |
| `x402-payment`       | 14   | how EUDemo is priced, paid, and confirmed on chain      |
| `agent-badge-check`  | 13   | what the registry is asked, what each answer means      |
| `agent-verification` | 12   | an outage is never a verdict; a verdict says why        |
| `game-events`        | 11   | the fifteen events, recordable by construction          |
| `orders`             | 11   | a payment's promise, outliving its round                |
| `merchant-agent`     | 9    | the selling agent as its own party: price, payment, one |
| `agent-identity`     | 9    | who an agent is; the one reveal operation               |
| `market-data-report` | 8    | what is sold: chain figures, both forms, the AI summary |
| `fake-services`      | 5    | deterministic stand-ins, never in production            |
| `payment`            | 5    | only a verified-legit agent can be paid; three outcomes |
| `shared-types`       | 5    | the vocabulary the browser and the server share         |
| `delivery`           | 4    | opaque reference, view and download                     |
| `round-steps`        | 4    | the six-step journey                                    |

## Tests

1162 (399 web, 467 server, 276 agent, 20 registry), plus 11 read-only live
checks run by hand per workspace (`npm run test:network --workspace …`,
excluded from `npm run check`) and **2 that spend real EUDemo**, gated again
behind `VG_ALLOW_LIVE_PAYMENT=yes`. The agent's live checks sit behind that
same gate but spend nothing; the one that calls the Anthropic API needs
`VG_ALLOW_LIVE_SUMMARY=yes` too.

## Archived changes

**16 archived**, in `openspec/changes/archive/` — the dated directories there
are the record of what was built and why. The most recent,
`2026-11-30-merchant-agent`, made the selling agent its own process: its own
price, its own payment check on the chain, the market data report in both
forms, one report per order, and an optional AI summary written by Haiku 5.5.

Proven along the way and no longer at risk: a real EUDemo payment from the dev
page (tx hashes in `handoff/concordium.md`); the ledger path made absolute from
the module's own URL, so a restart from another directory cannot pay an order
twice; the `realPayment` switch, off by default and paired with
`realVerification` so the two cannot disagree about who the agent is.

## Active change

**`agent-delivery`, sections 1–8 done, not archived.** The delivery port runs
from the browser through the server to the agent, and the by-hand round of
2026-12-01 paid 0.25 EUDemo for real and received the real report — order
`order-2`, transaction `b6c67b6d…`, finalized in block `483932db…`. That closed
both items owed to it.

Two tasks are deliberately still open, so it is **not ready to archive**: 6.1,
an automated spends-nothing live check that the agent sells at the URL the
server builds; and 6.4, the by-hand probe of a delivery for an order nothing
bought. Nothing is unproven by their absence — the by-hand round exercised the
same seam for real — but neither exists yet.

Proven by that round and no longer at risk: a payment made _through_ the agent
over a real socket, which no test can do because the x402 client scheme needs a
node to read the payer's nonce before it can sign; and the order parameter the
server sends with it. It also found a mislabelled figure (§8) and a test that
failed whenever a dev server was running (§7).
