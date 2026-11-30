# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand with real money in the middle**. The selling
agent is now its own process: it states its own price and establishes its own
payment on the chain before parting with a report. No delivery wiring, no log,
no player-facing UI.

17 capabilities and 190 requirements in `openspec/specs/`, 1002 tests, 16
changes archived, no active change.

## The next change

**`agent-delivery`**, not yet proposed: the real delivery port through the
server to the agent, and the browser round that pays and delivers over real
sockets.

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
