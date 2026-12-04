# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

A whole round has been played by hand, ending in a real report the player viewed
and downloaded. The selling agent is its own process, establishing its own
payment on chain before parting with a report. The server hash-chains what it
witnesses, and **that record's latest hash is on Concordium where the server
cannot rewrite it** — a record edited and rehashed throughout reads `intact` and
`CONTRADICTED` at once. No player-facing UI.

21 capabilities, 287 requirements, 1758 tests, 21 changes archived.

## The active change

**`age-proof-browser`** — the age check's browser half, part way through its
by-hand round. The server half is archived; the browser half is built.

**A real wallet has been asked, and shows a date-of-birth range only** — no
birthdate, no address, no other attribute. **Nothing has been approved yet, so
no proof has been judged**: the server's checks, the audit anchor, the log entry
and the unlock have still only met stand-ins. **§4.2 is next and spends ~11.6
CCD**; about 11.6 has gone already on two request anchors, one wasted by §4.1a's
finding — an installed wallet answers nothing until the site is connected, so
the browser now connects first. `handoff/next.md` has what §4.2 and §4.3 need,
including the `AGE_MINIMUM_YEARS=120` fallback planned for §4.3, awaiting
confirmation.

## Topic files

- [`status.md`](handoff/status.md) — capabilities, tests, the change
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order

**Working rules** in `CLAUDE.md`; **running it** in `README.md` and
`web/src/dev/README.md`; **settings** in `.env.example`; **open decisions** in
`openspec/config.yaml`.
