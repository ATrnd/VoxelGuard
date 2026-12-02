# Status

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**: verification asks the Concordium agent registry, payment moves
real testnet EUDemo over x402 to the agent's own on-chain wallet confirmed by
re-reading the chain, and the report the agent produced for that payment came
back through the server to the browser. **The server now keeps a hash-chained
record of everything it witnesses**, readable in the harness and provably
breakable by hand. No player-facing UI.

## Capabilities

**18 capabilities, 220 requirements.** Each one's requirements live in
`openspec/specs/<name>/spec.md` — read those, not a summary of them.

| capability           | reqs | what it owns                                            |
| -------------------- | ---- | ------------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                    |
| `trust-log`          | 12   | what the server witnessed, chained so an edit shows     |
| `server-runtime`     | 30   | where the server listens, configured, and its routes    |
| `round-runtime`      | 21   | the player's actions, guards, findings, unresolved      |
| `dev-round-page`     | 20   | the harness: a round played by hand, and only in dev    |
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
| `shared-types`       | 8    | the vocabulary the browser and the server share         |
| `delivery`           | 4    | opaque reference, view and download                     |
| `round-steps`        | 4    | the six-step journey                                    |

## Tests

1245 (409 web, 540 server, 276 agent, 20 registry), plus 11 read-only live
checks run by hand per workspace (`npm run test:network --workspace …`,
excluded from `npm run check`) and **2 that spend real EUDemo**, gated again
behind `VG_ALLOW_LIVE_PAYMENT=yes`. The agent's live checks sit behind that
same gate but spend nothing; the one that calls the Anthropic API needs
`VG_ALLOW_LIVE_SUMMARY=yes` too.

## Archived changes

**18 archived**, in `openspec/changes/archive/` — the dated directories there
are the record of what was built and why. The most recent,
`2026-12-02-hash-chain-log`, is the server's half of the trust trail: the
server writes down each verification with its checks, each payment and each
delivery **at the moment it does the work**, in a chain where every entry
carries its source and the hash of the entry before it. A pure verification
names the first broken link; the harness reads the record over `GET /log` and
says whether it holds together.

Before it, `2026-12-01-agent-delivery` wired delivery from the browser through
the server to the agent: the server keeps the report it bought, answers a
delivery for an order, and serves it in both forms; the browser resolves the
server's relative paths into handles; and the harness views and downloads the
real report.

Proven along the way and no longer at risk: a real EUDemo payment from the dev
page (tx hashes in `handoff/concordium.md`); the ledger path made absolute from
the module's own URL, so a restart from another directory cannot pay an order
twice; the `realPayment` switch, off by default and paired with
`realVerification` so the two cannot disagree about who the agent is; and **a
refusal now meaning "nothing was signed" and nothing else**, so an agent that
settles and then cannot deliver is no longer recorded as never paid — which
would have let the next attempt pay twice.

## Active change

**None.** `hash-chain-log` was archived on 2026-12-02 with 20 new requirements
promoted across four capabilities, one of them new. Next up is **unique order
references**, which the log's own by-hand round made urgent — see
`handoff/next.md`.

Its by-hand round on 2026-12-02 paid 0.25 EUDemo for real and produced a
seven-entry chain, every entry `server-observed` and the verdict intact:
order `order-3`, transaction
`b79bd9684593f802532cbcf4358c8ebfe28954686a9e57668965e96d02dc5b88`, last hash
`f7997f833496a036f8acd10002030024a9bc37d0fcbc970ce4998640403fbf44`. The tamper
was then performed by hand against the real file: editing the first entry's
claimed token gave `contents-do-not-match-hash` at 1, changing an entry's
source gave the same at 2 — proving provenance is inside the hash — deleting a
line gave `position-missing` at 3, and restoring from the backup read intact
again.

The round cost two wasted presses rather than one, because the ledger held both
`order-1` and `order-2`. That is what makes unique order references the next
change rather than a tidy-up: the waste grows by one every live round anybody
plays.
