# Voxel Guard — handoff

## Where it stands

A whole round has been played by hand and delivered a real report. The selling
agent is its own process, paying itself on chain; the server hash-chains what
it witnesses, **with that head on Concordium where it cannot rewrite it**. A
real wallet's proof has passed twice; the `failed` verdict never has. The
player-facing page shows the torii gate standing on a lit floor, and clicking it
reports a click. 23 capabilities, 330 reqs, 2082 tests.

## The active change

**`start-pose` — decided, not yet proposed.** The game will open on a **front
view**: camera `(0, 17.5, 123)` looking at `(0, 32, 8.5)`, field of view
unchanged at 40° (distance ≈ 115.4, polar ≈ 97.2°, azimuth 0), replacing
`(34, 22, 86)` → `(0, 13, 14)`. It **MODIFIES** `game-scene`'s start-pose
requirement and rewrites the tests quoting the old numbers; it spends nothing.
Decided by hand on 2026-12-05 at the first sight of the gate — square on, the
gate reads as a gate and the opening as a way through. Reasoning in
`handoff/decisions.md`, shape in `handoff/next.md`. **The framing gets one more
look when the robots arrive.**

**`game-torii` is archived** (2026-12-05). The gate, its portal wall, hover and
click — built from `docs/visual-spec/03-torii-gate.md` and its 233-box data
file, spending nothing. Its by-hand round cleared **framing** and **glow
colours** (a pillar light sampled exactly #3ee07a, the first proof here that an
unlit colour skips tone mapping) and stopped deliberately short.

**Seven by-hand checks are owed at the video run**, listed in
`handoff/obligations.md`: the front and side views, light direction, the 115°
look-up limit, resize, one more pan at the limits, the grid's rim from straight
above at distance 400, and a line pixel reading about #296348. **Sampling a
colour on this machine needs a Display-P3-to-sRGB conversion first** — raw, the
pillar light reads #48de7e.

## Topic files — read only the ones your task needs

- [`status.md`](handoff/status.md) — capabilities, tests, what is archived
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order
- [`game-page-plan.md`](handoff/game-page-plan.md) — the real game page

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **open decisions** `openspec/config.yaml`.
