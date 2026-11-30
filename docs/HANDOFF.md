# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand with real money in the middle**: the Concordium
registry decides the verdict, and real testnet EUDemo moves over x402 to the
agent's own on-chain wallet. No delivery, no log, no player-facing UI.

15 capabilities and 173 requirements in `openspec/specs/`, 1002 tests, 15
changes archived.

## The next change

**`merchant-agent` part one, 48/55 tasks — resume at task 8.2**, which is by
hand: confirming the live figures, the payment check, and a real AI summary.
8.2 and 8.3 spend nothing; 8.4 calls the Anthropic API. What is left is in
`handoff/next.md`.

## Topic files

- [`handoff/status.md`](handoff/status.md) — the capability table, the test
  counts, what is archived, where the active change stands.
- [`handoff/decisions.md`](handoff/decisions.md) — the design decisions and the
  reasoning no spec records.
- [`handoff/obligations.md`](handoff/obligations.md) — owed work, the one gap in
  what has been proven, deferred questions, open decisions.
- [`handoff/concordium.md`](handoff/concordium.md) — the registry, x402, EUDemo,
  the ports, and the accounts by public address.
- [`handoff/next.md`](handoff/next.md) — the next changes in order, with their
  review notes.

## Elsewhere

- **The working rules** are in `CLAUDE.md`.
- **How to run it** is in `README.md` and `web/src/dev/README.md`.
- **Settings** are in `.env.example`, which is authoritative.
- **Project context and open decisions** are in `openspec/config.yaml`.
