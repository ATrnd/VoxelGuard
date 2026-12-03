# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**. The selling agent is its own process: it states its own price and
establishes its own payment on the chain before parting with a report, and the
delivery port runs from the browser through the server to it. The server keeps a
hash-chained record of everything it witnesses — each verification with its
checks, each payment, each delivery — and **that record's latest hash is now
written to Concordium, where the server cannot rewrite it.** A record that was
edited and rehashed throughout reads `intact` and `CONTRADICTED` at the same
time, which is the first thing here that can say a record was rewritten. No
player-facing UI.

19 capabilities and 248 requirements in `openspec/specs/`, 1407 tests, 20
changes archived, no active change.

## The next change

**Age verification** — a real unlock gating other, locked features. See
`handoff/next.md`.

`log-anchor` was archived on 2026-12-03 with 23 new requirements across five
capabilities. Four anchors are on testnet, each naming the one before it, so one
transaction hash walks a reader back to the first with nothing but a node; an
anchor costs about 5.8 CCD and carries no order reference and no address. What
it does **not** close is written out in `handoff/obligations.md`: the entries
written since the last anchor, and a verifier somebody outside this repo could
run.

## Topic files

- [`handoff/status.md`](handoff/status.md) — the capability table, the test
  counts, what is archived, where the active change stands.
- [`handoff/decisions.md`](handoff/decisions.md) — the design decisions and the
  reasoning no spec records.
- [`handoff/obligations.md`](handoff/obligations.md) — owed work, the one gap in
  what has been proven, deferred questions, open decisions.
- [`handoff/concordium.md`](handoff/concordium.md) — the registry, x402, EUDemo,
  the ports, and the accounts by public address.
- [`handoff/next.md`](handoff/next.md) — the next changes, in order.

## Elsewhere

- **The working rules** are in `CLAUDE.md`.
- **How to run it** is in `README.md` and `web/src/dev/README.md`.
- **Settings** are in `.env.example`, which is authoritative.
- **Project context and open decisions** are in `openspec/config.yaml`.
