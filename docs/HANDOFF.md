# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**. The selling agent is its own process: it states its own price and
establishes its own payment on the chain before parting with a report, and the
delivery port runs from the browser through the server to it. **The server now
keeps a hash-chained record of everything it witnesses** — each verification
with its checks, each payment, each delivery — readable in the harness and
proven breakable by hand. No player-facing UI.

18 capabilities and 225 requirements in `openspec/specs/`, 1258 tests, 19
changes archived, no active change.

## The next change

**`browser-reported-log`** — the browser's half of the trust trail, and the
second of the three log changes. See `handoff/next.md`.
`unique-order-refs` was archived on 2026-12-02 with five new requirements across
two capabilities: an order reference is now unique across sessions, so the first
paid press of a round is the one that pays.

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
