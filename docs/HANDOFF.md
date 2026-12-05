# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

A whole round has been played by hand, ending in a real report the player viewed
and downloaded. The selling agent is its own process, establishing its own
payment on chain before parting with a report. The server hash-chains what it
witnesses, and **that record's head is on Concordium where the server cannot
rewrite it** — a record rehashed throughout reads `intact` and `CONTRADICTED` at
once. No player-facing UI. 22 capabilities, 312 reqs, 1809 tests, 24 archived.

## The active change

**None.** `age-anchor-visibility` was archived on 2026-12-05 — the audit
anchor's success line is labelled, the server keeps its own index of the audit
anchors it submits, and `preflight:anchor` lists them and resolves any
transaction by hand. It spent nothing, and by hand it read `79843c2e…66db` and
`0af95df8…7f70` back off the chain as exactly entries 19 and 20's record
hashes. Next is **`browser-reported-log`** — see `handoff/next.md`.

**A real wallet's proof has been judged and passed, twice.** The checks, the
audit anchor, the log entry and the unlock have all met a real proof; entries 19
and 20 carry nothing personal, and each pass's audit anchor was read off the
chain carrying exactly that entry's record hash. A real proof is 6,377 bytes;
the round cost 39.89 CCD over nine anchors at ~4.43 each, four buying findings.
**Still unproven: the server's `failed` verdict has never met a real proof**,
because the wallet refuses an impossible request before producing one — see
`handoff/obligations.md`.

## Topic files

- [`status.md`](handoff/status.md) — capabilities, tests, the change
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **settings** `.env.example` · **open decisions**
`openspec/config.yaml`.
