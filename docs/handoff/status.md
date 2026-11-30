# Status

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand with real money in the middle**: verification asks
the Concordium agent registry, and payment moves real testnet EUDemo over x402
to the agent's own on-chain wallet, confirmed by re-reading the chain. No
delivery, no log, no player-facing UI.

## Capabilities

**15 capabilities, 173 requirements.** Each one's requirements live in
`openspec/specs/<name>/spec.md` — read those, not a summary of them.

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
| `agent-identity`     | 9    | who an agent is; the one reveal operation               |
| `fake-services`      | 5    | deterministic stand-ins, never in production            |
| `payment`            | 5    | only a verified-legit agent can be paid; three outcomes |
| `shared-types`       | 5    | the vocabulary the browser and the server share         |
| `delivery`           | 4    | opaque reference, view and download                     |
| `round-steps`        | 4    | the six-step journey                                    |

## Tests

1002 (356 web, 356 server, 270 agent, 20 registry), plus 11 read-only live
checks run by hand per workspace (`npm run test:network --workspace …`,
excluded from `npm run check`) and **2 that spend real EUDemo**, gated again
behind `VG_ALLOW_LIVE_PAYMENT=yes`. The agent's live checks sit behind that
same gate but spend nothing; the one that calls the Anthropic API needs
`VG_ALLOW_LIVE_SUMMARY=yes` too.

## Archived changes

**15 archived**, in `openspec/changes/archive/` — the dated directories there
are the record of what was built and why. The most recent,
`2026-11-28-resolve-pending-payment`, keeps a submitted-but-unconfirmed payment
with its order and resolves it by asking the chain again.

Proven along the way and no longer at risk: a real EUDemo payment from the dev
page (tx hashes in `handoff/concordium.md`); the ledger path made absolute from
the module's own URL, so a restart from another directory cannot pay an order
twice; the `realPayment` switch, off by default and paired with
`realVerification` so the two cannot disagree about who the agent is.

## Active change

**`merchant-agent`, 55/55 tasks — built, confirmed by hand, and not yet
archived.** The agent is a running process: it listens on loopback, sells the
report, and establishes its own payment on the chain before parting with one.
§8 confirmed it against the real chain by hand on 2026-11-30 — figures matched
an independent SDK read, the payment check accepted a real paid order and
rejected one that paid somebody else, and one real Haiku 5.5 summary was
produced and then shown to be optional. **Next: archive it and promote its
specs**, then `agent-delivery`.
