# Tasks

Every value comes from `docs/visual-spec/05-robots.md`; nothing here restates a
number the brief holds. Four sections, each ending with `npm run check`, a
commit and a push, then a stop for the go-ahead.

## 1. The data and the numbers

- [x] 1.1 Copy `docs/visual-spec/data/05-robot.json` and `05-quest-marker.json`
      into `web/src/assets/` as `robot.json` and `quest-marker.json`, and verify
      a test reads each copy and its source as text and fails on any difference,
      as `torii-boxes.test.ts` already does for the gate
- [x] 1.2 Add `web/src/assets/agent-model.ts`, validating both copies once into a
      frozen narrow type and throwing on mismatch, and verify tests pin 7,224
      voxels, 2,212 visible, 18 lights, the body bounding box, the role counts
      and the face cell counts 9 / 9 / 13
- [x] 1.3 Add `web/src/scene/agent-maths.ts` (importing no three) holding the
      three palettes, and verify a test checks every hex per role for
      unverified, verified and villain, plus the face and light rule per look
- [x] 1.4 Add the flame to `agent-maths.ts` — the 57 cells over 5 levels, the
      mount, and `n`, `out`, `heat`, `k`, `w` and the colour mix — and verify
      tests pin the cell count and push order, the mount factors, and `k`, `w`
      and `heat` at a fixed `t` and seed
- [x] 1.5 Add the motion to `agent-maths.ts` — ease-out cubic, the walk-in per
      slot, the leave, the bob and the hidden-at-the-portal threshold — and
      verify tests pin each one and that a robot still walking in turns back
      from where it is
- [x] 1.6 Add the marker and ring to `agent-maths.ts` — the 5 cubes, their pitch
      and base, the marker's bob and spin, the colour per state and the ring's
      radii, segments, colour, opacity and height — and verify tests pin them
      and that the marker is hidden while paying, settled and dismissed

## 2. The cast

- [x] 2.1 Add the plain agent view state to `web/src/game/cast.ts` — id, slot,
      claimed, stage and verdict — and verify a test shows the eight states the
      brief names are all reachable and that `dismissed` is an agent no longer
      in the list
- [x] 2.2 Add the look table to `cast.ts`, deriving look and marker colour from
      claim, stage and verdict, and verify tests cover pass → verified + gold,
      a failed claim → villain + red, a failed claim-of-nothing → unverified +
      red, and unavailable → unchanged + silver
- [x] 2.3 Verify by test that the look is chosen with no role read, passed or
      reported, and that for any two true roles the pre-verdict look, face,
      lights, flame colours, marker colour and walk timing are equal
- [x] 2.4 Build the cast of three in `cast.ts`, one agent claiming nothing, one
      legitimate and one disguised, sizing it from
      `MARKET_DATA_REPORT_AGENT_COUNT`, and verify a test fails if that size is
      written out beside the count instead of read from it — discharging the
      obligation at `web/src/game/services.ts:49`
- [x] 2.5 Shuffle slot assignment per round, seeded, and verify tests show the
      shuffle is independent of role and that over many seeded rounds every
      role lands in every slot
- [x] 2.6 Reject a cast that is not one of each kind, and verify a test shows two
      of a kind or a kind missing cannot be formed

## 3. The robots in the scene

- [x] 3.1 Add `web/src/scene/agent-robots.ts` drawing the 2,212 visible voxels as
      one instanced body mesh plus one unlit mesh for the light voxels and
      glowing face cells, and verify the robot's shape by hand against
      `05-robot-front.png` and `05-robot-side.png` in task 4.4
- [x] 3.2 Recolour per instance on the one geometry for the three looks, keeping
      no second robot, and verify a source test reads the drawing code as text
      and fails on any colour it writes out itself
- [x] 3.3 Draw the flame as 57 unlit cubes updated per frame from the shared
      clock with the seed fixed per slot, and verify a source test shows every
      flame value comes from `agent-maths.ts`
- [x] 3.4 Draw the marker as one instanced mesh of 5 cubes and the selection ring
      on the floor following x and z but not the bob, and verify a source test
      shows both read their numbers from `agent-maths.ts`
- [x] 3.5 Drive walking, bobbing, the marker and the reveal from one clock, the
      reveal landing on the next frame, and verify a test shows no intermediate
      look between the unverified look and a verdict look
- [x] 3.6 Give the scene handle `setAgents` and `onAgentSelected` taking and
      returning only plain values, and verify the existing lint boundary still
      passes and a test shows no type from the rendering library crosses the
      handle and the scene reads no service
- [x] 3.7 Hit-test the robot's visible voxels, its flame and its marker, with
      hidden things never catching the pointer, and verify tests pin the 6 CSS
      pixel click threshold, selection only while selectable, and the cursor
      reset when a hovered robot disappears
- [x] 3.8 Give robots pointer priority over the gate in `gate-pointer.ts`, and
      verify tests show a click on a robot drawn over the gate reports the agent
      and no "gate clicked", and that the gate's hover light stays out behind a
      robot

## 4. The wiring and the check

- [x] 4.1 Wire the service window's "service chosen" in `web/src/game-page.ts` to
      request a round and hand the round's cast to the scene as the agents
      arrive, and verify a test shows choosing the market data report starts a
      round whose cast is three
- [x] 4.2 Log "agent selected" with the agent's id in `game-page.ts`, and verify
      a test shows the id reaches the log and that nothing else consumes it yet
- [x] 4.3 Glide all robots back into the portal when the round resets, and the
      one agent the player sends away, and verify tests pin both against the
      leave timing in `agent-maths.ts`
- [x] 4.4 Run the brief's "How to check the rebuild" by hand at 1440 × 900,
      pixel ratio 1, from the front start pose — stepping out, sameness over two
      or three rounds, the marker, select and hover, and leaving — and record
      what it cleared and what it left in `docs/handoff/obligations.md`
- [x] 4.5 Remove "the agents' starting look" from the open decisions in
      `openspec/config.yaml`, settled by the brief's decision 1, and verify
      `npm run check` passes and `openspec validate agents --strict` is clean

## What the by-hand check found

Run on 2026-12-06 at 1440 × 900, pixel ratio 1, from the front start pose.

**Cleared:** stepping out — three robots appear at the portal centre together
and glide to left, centre and right, the later ones taking longer. Sameness —
three identical grey robots, neutral faces, unlit lights, pale flames, silver
markers, bobbing out of step, over several rounds. The marker — a blocky "!"
above each head, turning slowly, flat silver with no shading. Selection — a
thin green ring that stays flat on the floor and does not bob, moves to another
robot with only one ever shown, and empty floor changing nothing. Pointer
priority — hovering a robot in front of the gate gives a pointer cursor with no
gate hover light, and clicking it selects the agent without opening the service
window.

**Found and fixed, in `b1b496a`:** the neutral face left two holes beside the
mouth. The data bakes the smile in, so swapping faces removed its cells without
restoring the visor under them — the X eyes would have lost four more. The visor
is now drawn as a complete plate that a face only recolours. No cell count would
have caught it.

**Left owed:** leaving, and the verdict looks. Both need a verification or a
payment, which this change does not wire.

## Workflow follow-up

- Record as owed: the per-agent paying gap in `round-runtime`'s "What is in
  flight is visible without being part of the game", for the change that wires
  payment.
- Record as owed: by-hand step 5, the robots leaving. Nothing on the page can
  finish a round yet — the steps past choosing a service are verification and
  payment — so `runtime.endRound()` is wired to the runtime's own finished
  phase and reached by test, not by hand. It joins the by-hand check of the
  change that wires payment.
- Record as owed: the verdict looks by hand. The same reason — a verdict needs
  a verification — so verified, villain and the red markers are proven by test
  here and compared against `05-verdict-villain-caught.png` and
  `05-verdict-stranger-failed.png` then.
- Settled on the way through: "how the villain's credentials are broken" moved
  from `openspec/config.yaml`'s open list to its decided list, because
  promoting token 1484 into the player-facing game is what answers it. The
  open list is now empty.
- The four screenshots the brief names arrived from Machine B on 2026-12-06, so
  the verdict comparison is no longer waiting on an image — only on a
  verification, as recorded above.
- Archive the change once the by-hand check and the review are done.
