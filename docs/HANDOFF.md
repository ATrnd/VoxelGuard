# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

A whole round has been played by hand, ending in a real report the player viewed
and downloaded. The selling agent is its own process, establishing its own
payment on chain before parting with a report. The server hash-chains what it
witnesses, and **that record's head is on Concordium where the server cannot
rewrite it** — a record rehashed throughout reads `intact` and `CONTRADICTED` at
once. No player-facing UI. 21 capabilities, 287 requirements, 1758 tests, 21
changes archived.

## The active changes

**`age-proof-browser`** — the age check's browser half, part way through its
by-hand round — and **`age-proof-body-limit`**, which unblocks it.

**§4.2 passed on 2026-12-04: a real wallet's proof was judged by the server and
the gate unlocked** — the checks, the audit anchor, the log entry and the unlock
have now met a real proof rather than a stand-in. Entry 19 is written and the
audit anchor is confirmed on chain, its hash equal to that entry's record hash.
**An age anchor costs ~4.43 CCD, not the ~5.8 assumed**, so a check is ~8.85;
26.58 has gone over six anchors, three of them buying findings. **§4.3, the
refusal, is next at ~4.43 CCD** and will use the `AGE_MINIMUM_YEARS=120`
fallback. Two things are owed first — see `handoff/obligations.md` §4.2b.

## Topic files

- [`status.md`](handoff/status.md) — capabilities, tests, the change
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **settings** `.env.example` · **open decisions**
`openspec/config.yaml`.
