# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**. The selling agent is its own process: it states its own price and
establishes its own payment on the chain before parting with a report, and the
delivery port now runs from the browser through the server to it. No log, no
player-facing UI.

17 capabilities and 190 promoted requirements in `openspec/specs/`, 1162 tests,
16 changes archived, and `agent-delivery` active.

## The next change

**Finish `agent-delivery`.** It is built and its by-hand round ran on
2026-12-01 — 0.25 EUDemo paid for real, the real report viewed and downloaded,
both owed items closed. Two tasks are deliberately still open, so it is not
ready to archive: see `handoff/next.md`.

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
