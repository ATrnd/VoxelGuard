# Status

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**: verification asks the Concordium agent registry, payment moves
real testnet EUDemo over x402 to the agent's own on-chain wallet confirmed by
re-reading the chain, and the report the agent produced for that payment came
back through the server to the browser. No log, no player-facing UI.

## Capabilities

**17 capabilities, 200 requirements.** Each one's requirements live in
`openspec/specs/<name>/spec.md` — read those, not a summary of them.

| capability           | reqs | what it owns                                            |
| -------------------- | ---- | ------------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                    |
| `server-runtime`     | 26   | where the server listens, configured, and its routes    |
| `round-runtime`      | 21   | the player's actions, guards, findings, unresolved      |
| `dev-round-page`     | 18   | the harness: a round played by hand, and only in dev    |
| `x402-payment`       | 15   | how EUDemo is priced, paid, and confirmed on chain      |
| `agent-badge-check`  | 13   | what the registry is asked, what each answer means      |
| `agent-verification` | 12   | an outage is never a verdict; a verdict says why        |
| `game-events`        | 11   | the fifteen events, recordable by construction          |
| `orders`             | 11   | a payment's promise, outliving its round                |
| `merchant-agent`     | 9    | the selling agent as its own party: price, payment, one |
| `agent-identity`     | 9    | who an agent is; the one reveal operation               |
| `market-data-report` | 8    | what is sold: chain figures, both forms, the AI summary |
| `fake-services`      | 5    | deterministic stand-ins, never in production            |
| `payment`            | 5    | only a verified-legit agent can be paid; three outcomes |
| `shared-types`       | 6    | the vocabulary the browser and the server share         |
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

**17 archived**, in `openspec/changes/archive/` — the dated directories there
are the record of what was built and why. The most recent,
`2026-12-01-agent-delivery`, wired delivery from the browser through the server
to the agent: the server keeps the report it bought, answers a delivery for an
order, and serves it in both forms; the browser resolves the server's relative
paths into handles; and the harness views and downloads the real report.

Proven along the way and no longer at risk: a real EUDemo payment from the dev
page (tx hashes in `handoff/concordium.md`); the ledger path made absolute from
the module's own URL, so a restart from another directory cannot pay an order
twice; the `realPayment` switch, off by default and paired with
`realVerification` so the two cannot disagree about who the agent is; and **a
refusal now meaning "nothing was signed" and nothing else**, so an agent that
settles and then cannot deliver is no longer recorded as never paid — which
would have let the next attempt pay twice.

## Active change

**None.** `agent-delivery` was archived on 2026-12-01 with ten new requirements
promoted across five capabilities. Next up is the hash-chained log — see
`handoff/next.md`.

Its by-hand round on 2026-12-01 paid 0.25 EUDemo for real and received the real
report: order `order-2`, transaction `b6c67b6d…`, finalized in block
`483932db…`, saved as `voxel-guard-report-order-2.json`. That closed both items
it owed — a payment made _through_ the agent over a real socket, which no test
can do because the x402 client scheme needs a node to read the payer's nonce
before it can sign, and the order parameter the server sends with it. The
automated, spends-nothing version of that agreement is now
`server/src/agent-sells.network.test.ts`.

The round also earned its keep by finding two things no test had: a figure
labelled "Finalization rounds completed" that was really a node-session
counter, and so went backwards; and `entry.test.ts` failing on the fixed
facilitator port whenever a dev server was running.
