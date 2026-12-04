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

21 capabilities and 287 requirements in `openspec/specs/`, 1630 tests, 21
changes archived, no active change.

## The next change

**`age-proof-browser`** — the browser half of the age check, and the by-hand
round that finally puts a real proof through it. See `handoff/next.md`.

`age-proof-unlock` was archived on 2026-12-04 with two new capabilities —
`age-proof` and `age-gate` — and 39 new requirements across seven. It built the
**server half**: one range over date of birth and nothing disclosed, the request
anchored on chain before any wallet sees it, the judgement made in our own
process, a session gate that starts locked and expires, and a server-observed
log entry with nowhere to put a birthdate.

What it does **not** close is the thing worth saying first: **no age proof has
ever been produced by a real wallet, and nothing in it has signed, submitted or
spent anything.** Every path was probed in the failing direction against
stand-ins, which is not the same as demonstrated. `handoff/obligations.md` also
records three narrower limits it leaves behind — a local-time age cutoff inside
the SDK, an audit anchor nobody can find again, and an in-flight cap that is
not a defence against a determined caller.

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
