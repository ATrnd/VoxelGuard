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

**A real wallet has now built and approved a proof**, shown as a date-of-birth
range only: no birthdate, no address, no other attribute. **Our own server then
refused it for its size** — a 413, because every route was capped at 4 KiB and a
real presentation is larger. So the checks, the audit anchor, the log entry and
the unlock have **still only met stand-ins**. `age-proof-body-limit` fixes it
server-side; **§4.2 is then retried and spends ~11.6 CCD**, on top of ~17.4
already gone across three request anchors. `handoff/next.md` has what §4.2 and
§4.3 need, including the `AGE_MINIMUM_YEARS=120` fallback §4.3 will use.

## Topic files

- [`status.md`](handoff/status.md) — capabilities, tests, the change
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **settings** `.env.example` · **open decisions**
`openspec/config.yaml`.
