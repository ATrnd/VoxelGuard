# Voxel Guard — handoff

## Where it stands

A whole round has been played by hand and delivered a real report. The selling
agent is its own process, paying itself on chain; the server hash-chains what
it witnesses, **with that head on Concordium where it cannot rewrite it**. A
real wallet's proof has passed twice; the `failed` verdict never has. The
player-facing page opens front-on to the torii gate standing on a lit floor,
clicking it opens the service window, and **choosing a service brings three
robots out of the portal** — the game's own cast, one stranger, one legit agent
and one villain, identical until a check has run.
25 capabilities, 352 reqs, 2390 tests.

## The active change

**None.** `agents` was built, checked by hand and archived on 2026-12-06 as the
**30th** archived change, with `service-window` the same day; `game-torii` and
`start-pose` on 2026-12-05. `openspec/changes/` holds only `archive/`.
`handoff/next.md` has what comes next, in order.

**`agents`** put the game's cast on screen from `docs/visual-spec/05-robots.md`:
the 2,212 visible voxels of the robot as instanced meshes, four looks, a 57-cube
flame, the quest marker, the selection ring, stepping out of the portal, and
pointer priority over the gate. **The reveal needs no role** — a failed agent
that claimed an identity is the villain and one that claimed nothing is not, so
the look is a function of claim, stage and verdict and `game-events` and
`round-runtime` kept their rules untouched. Choosing a service now starts a real
round through the existing runtime, the first time a player action has. Its
by-hand round found one bug: the data bakes the smile in, so **swapping faces
left holes in the visor** — the neutral face two, the X eyes four — fixed by
drawing the visor as a complete plate a face only recolours. **Leaving and the
verdict looks are owed**, both needing a verification or a payment.

**`service-window`** built the modal the gate opens from
`docs/visual-spec/03b-service-window.md`: four cards, the three ways of closing,
a focus trap whose order the browser's own would get wrong, and two plain events.
The gate gained a third state so the window makes it busy for hover **without**
turning the portal amber — amber means a round — which forced `game-scene`'s
"Portal colour per state" to be re-worded rather than extended. The price and the
agent count come from a browser-side catalogue; **the count is 3**, and `agents`
discharged the obligation to read it rather than restate it. Its by-hand round
took the window's shape and content and **left four state checks to the video
run**.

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
more pan at the limits**. The framing was owed one more look when the robots
arrived; `agents`' round was that look, and **the pose stands**.

**Nine by-hand checks are owed at the video run**, listed in
`handoff/obligations.md`: the gate's front and side views, the grid's rim from
straight above at distance 400, a line pixel reading about #296348, the
service window's hover, Tab ring, closing routes and narrow layout, and the
robots' leaving and verdict looks. None depends on the start pose, all nine are
held by test where a test can hold them, and **nothing from `game-scene`'s own
backlog is left** — its five deferred checks are all settled. **Sampling a
colour on this machine needs a Display-P3-to-sRGB conversion first** — raw, the
pillar light reads #48de7e.

**No decision in `openspec/config.yaml` is open any more.** The agents' starting
look and how the villain's credentials are broken both closed with `agents` on
2026-12-06. The favicon is still unsettled and was never on that list — it is
in `handoff/next.md`, and must not be invented.

## Topic files — read only the ones your task needs

- [`status.md`](handoff/status.md) — capabilities, tests, what is archived
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order
- [`game-page-plan.md`](handoff/game-page-plan.md) — the real game page

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **open decisions** `openspec/config.yaml`.
