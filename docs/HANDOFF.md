# Voxel Guard — handoff

## Where it stands

A whole round has been played by hand and delivered a real report. The selling
agent is its own process, paying itself on chain; the server hash-chains what
it witnesses, **with that head on Concordium where it cannot rewrite it**. A
real wallet's proof has passed twice; the `failed` verdict never has. The
player-facing page opens front-on to the torii gate standing on a lit floor, and
**clicking it opens the service window** — the first player-facing interface,
listing what is sold at the price and agent count the game's own data states.
24 capabilities, 338 reqs, 2196 tests.

## The active change

**None.** `service-window` was built, checked by hand and archived on 2026-12-06
as the **29th** archived change; `game-torii` and `start-pose` on 2026-12-05.
`openspec/changes/` holds only `archive/`. `handoff/next.md` has what comes
next, in order.

**`service-window`** built the modal the gate opens from
`docs/visual-spec/03b-service-window.md`: four cards, the three ways of closing,
a focus trap whose order the browser's own would get wrong, and two plain events
the page only logs. The gate gained a third state so the window makes it busy
for hover **without** turning the portal amber — amber means a round — which
forced `game-scene`'s "Portal colour per state" to be re-worded rather than
extended. The price and the agent count come from a new browser-side catalogue;
**the count is 3**, decided the same day, and the round flow owes a cast that
size. Its by-hand round took the window's shape and content and **left four
state checks to the video run**.

**`game-torii`** put the gate on the floor — 233 boxes as two instanced meshes,
the portal wall, hover and click — from `docs/visual-spec/03-torii-gate.md` and
its data file. Its by-hand round cleared **framing** and **glow colours** (a
pillar light sampled exactly #3ee07a, the first proof here that an unlit colour
skips tone mapping) and stopped deliberately short.

**`start-pose`** then moved the opening view to a **front view**: camera
`(0, 17.5, 123)` looking at `(0, 32, 8.5)`, fov unchanged at 40° (distance
115.4, polar 97.2°, azimuth 0), replacing `(34, 22, 86)` → `(0, 13, 14)`. It
modified three `game-scene` requirements, moved the pose in the brief that is
its authority, relabelled three briefs' start-pose screenshots rather than
re-shooting them, and cleared **resize**, the **115° look-up limit** and **one
more pan at the limits**. **The framing gets one more look when the robots
arrive.**

**Seven by-hand checks are owed at the video run**, listed in
`handoff/obligations.md`: the gate's front and side views, the grid's rim from
straight above at distance 400, a line pixel reading about #296348, and the
service window's hover, Tab ring, closing routes and narrow layout. None
depends on the start pose, all seven are held by test where a test can hold
them, and **nothing from `game-scene`'s own backlog is left** — its five
deferred checks are all settled. **Sampling a colour on this machine needs
a Display-P3-to-sRGB conversion first** — raw, the pillar light reads #48de7e.

## Topic files — read only the ones your task needs

- [`status.md`](handoff/status.md) — capabilities, tests, what is archived
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order
- [`game-page-plan.md`](handoff/game-page-plan.md) — the real game page

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **open decisions** `openspec/config.yaml`.
