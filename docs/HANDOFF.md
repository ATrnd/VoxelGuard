# Voxel Guard — handoff

## Where it stands

A whole round has been played by hand and delivered a real report. The selling
agent is its own process, paying itself on chain; the server hash-chains what
it witnesses, **with that head on Concordium where it cannot rewrite it**. A
real wallet's proof has passed twice; the `failed` verdict never has. The
player-facing page opens front-on to the torii gate standing on a lit floor,
clicking it opens the service window, and **choosing a service brings three
robots out of the portal** — the game's own cast, one stranger, one legit agent
and one villain, identical until a check has run. Selecting one opens its card,
and Verify asks the live registry who it is. **Pay now makes a real payment and
the report is delivered after it** — built, passing `npm run check`, and **not
yet put to the chain by hand**, which is the one thing it owes.
26 capabilities, 370 reqs (375 once archived), 2741 tests.

## The active change

**`agent-card-payment` — built, and its by-hand round is owed.**
`openspec/changes/agent-card-payment/` holds it; it is **not archived**, because
the one step that proves it has not been taken.

**Pay makes a real payment.** The card's Pay goes through the round runtime to
the server's existing `/pay`; the four payment states are driven by the real
outcomes; Check again asks `/payment-status` and never pays; one explorer link
points at the real transaction; and the paid card follows its order's delivery.
`web` went from 1393 tests to **1506**, the repo holds **2741**, and
`npm run check` passes. **Nothing has been paid** — every automated test stands
the payment ports in, and the live checks stayed behind
`VG_ALLOW_LIVE_PAYMENT=yes` and were not run.

Three things in it are worth knowing before reading the code. **A failure
stopped claiming what it cannot know**: the browser collapsed the server's
`refused` and `unknown` into one `failed` with "; it may still have moved value"
appended, so a player-facing safety rule — may we offer Retry? — rested on a
substring, and it contradicted `payment`'s own requirement that a failure means
no value moved; `unsure` is a fourth outcome now. **The three paying step texts
were removed from the brief rather than built**, because `/pay` is one call and
there are no real steps to map onto them. And **`InFlight.paying` names the
agent**, which discharges the obligation carried since `agents` and is what lets
one card of three show PAYING.

**What is owed is the by-hand round, and it spends 0.25 EUDemo.** The checklist
is in `docs/visual-spec/07b-payment.md`; the eight settings it needs are
present. Three of its states may not be reachable in one sitting — see
`handoff/obligations.md`.

Before it, `agent-card` was archived on 2026-12-06 as the **31st** archived
change, with `agents` and `service-window` the same day; `game-torii` and
`start-pose` on 2026-12-05. `handoff/next.md` has what comes after — **the
page's own wiring, lifted out so a test can construct it**.

**`agent-card`** built the panel beside a selected robot from
`docs/visual-spec/07-agent-card.md`, and wired Verify to the game's **real**
verification. Three things the brief could not settle were answered: the
registry answers with **no agent name**, so a verdict's title is the token id;
**no row carries an explorer link**, because a verification submits no
transaction; and **decision 14 makes the price a tell** — the villain undercuts
at 0.10 in plain sight, which overrides the brief's decision 1 and is recorded
in it. Pay only reports "pay requested". Its by-hand round **found two bugs,
both in the page's own wiring** — every Verify refused `out-of-order` because
the round's pick step was skipped, and an agent sent away replaying its exit
whenever another was sent — and the lesson is where they hid: `game-page.ts`
cannot be instantiated in a test and is asserted by reading it as text.
Narrowing that is scheduled after the payment wiring.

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

**Ten by-hand checks are owed at the video run**, listed in
`handoff/obligations.md`: the gate's front and side views, the grid's rim from
straight above at distance 400, a line pixel reading about #296348, the
service window's hover, Tab ring, closing routes and narrow layout, and the
card's edge placement, keyboard pass and fee-balance reading. **The robots'
leaving and verdict looks are no longer among them** — `agent-card`'s round
took both. None depends on the start pose, all ten are held by test where a
test can hold them, and **nothing from `game-scene`'s own backlog is left** — its five deferred checks are all settled. **Sampling a
colour on this machine needs a Display-P3-to-sRGB conversion first** — raw, the
pillar light reads #48de7e.

**No decision in `openspec/config.yaml` is open any more.** The agents' starting
look and how the villain's credentials are broken both closed with `agents` on
2026-12-06, and `agent-card` added three decided entries the same day: each
agent's own offer price, a verdict naming an agent by its token id, and a check
row carrying no explorer link. The favicon is still unsettled and was never on that list — it is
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
