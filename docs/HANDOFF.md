# Voxel Guard — handoff

## Where it stands

A whole round has been played by hand and delivered a real report. The selling
agent is its own process, paying itself on chain; the server hash-chains what
it witnesses, **with that head on Concordium where it cannot rewrite it**. A
real wallet's proof has passed twice; the `failed` verdict never has. The
player-facing page shows a lit floor on a dark stage, nothing standing on it.
23 capabilities, 323 reqs, 1950 tests.

## The active change

**`game-torii` — proposed and approved, not yet applied.** The torii gate and
its portal wall, from `docs/visual-spec/03-torii-gate.md`: 22 tasks over six
sections, spending nothing. **Nothing is built — no file under `web/` has
changed for it.** `8cee447` is the brief and its 233-box data file, `107ce60`
the proposal, design, spec delta and tasks; `openspec validate game-torii
--strict` passes. It is the first change to **modify** a requirement rather
than only add — see `handoff/status.md`.

**Its section 6 is a by-hand round that clears a backlog**, all of it listed
in `handoff/obligations.md`: framing against `01-first-load.png`, light
direction, the 115° look-up limit, resize and one more pan at the limits (owed
since `game-scene`); the grid's rim from straight above at distance 400 — four
broad lobes, no hard edge — and a line pixel reading about #296348 (owed since
`game-grid`).

## Topic files — read only the ones your task needs

- [`status.md`](handoff/status.md) — capabilities, tests, what is archived
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order
- [`game-page-plan.md`](handoff/game-page-plan.md) — the real game page

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **open decisions** `openspec/config.yaml`.
