# Design

## Context

`docs/visual-spec/05-robots.md` is the authority for every value here; this
document only records what the brief leaves to the build, and the places where
the brief and the code as it stands do not line up. The brief's own decisions
1–11 are not repeated.

Three things already in the tree decide most of the shape:

- The gate's precedent. `web/src/assets/torii.ts` imports a byte-identical copy
  of the brief's data file and validates it once into a narrow frozen type;
  `web/src/scene/gate-maths.ts` holds every number, imports no three, and the
  drawing code is assembled from its exports with a `*.source.test.ts` reading
  the drawing code as text. The robots follow both patterns exactly.
- The round runtime already forbids itself the cast. `round-runtime`'s
  "The player's actions are the only way in" requires that agents be supplied
  from outside and that the runtime decide neither who arrives nor how many. So
  the cast builder is new game-layer code, not a runtime change.
- The scene may import no service. `game-scene`'s "A page of its own" is linted,
  so the scene cannot read `game/services.ts` to learn the agent count. The page
  reads it and passes it in as a plain number.

## Goals / Non-Goals

**Goals.** The robot model, its four looks, the flame, the marker, the ring, the
motion, hover and selection; a cast of three, one of each kind, sized from the
service data; "service chosen" starting a round; the by-hand check in the
brief's "How to check the rebuild".

**Non-Goals.** The agent card (spec 07). Wiring verification and payment to the
player's actions — the verdict and payment looks are proven by test here. The
caption bar. Any leaving effect, hover highlight, the question face, the
player's own robot (brief decision 11).

## Decisions

### The look is a function of (claim, stage, verdict) — never of a role

This is the one place the brief and the existing specs could have collided.
`game-events`' "Verification finished reports only pass or fail" forbids an
event stating whether an agent is legit, a villain or a stranger, and
`round-runtime`'s "What a verification found is not part of the game's state"
keeps the role unestablished. The brief nonetheless needs a failed *disguised*
agent to turn into the villain and a failed agent that *claimed nothing* to stay
grey.

Those are the same thing said two ways. The brief itself words the reveal as a
claim plus a verdict — "a failed **disguised** agent" against "an agent that
**claimed nothing**" — and whether an agent claimed an identity is public from
the moment it arrives (`Agent.claimedTokenId`, `web/src/game/agent.ts:50`). So:

| claim | verdict | look | marker |
|---|---|---|---|
| any | not yet verified | unverified | silver |
| any | unavailable | unchanged | silver |
| claimed an identity | passed | verified | gold |
| claimed an identity | failed | villain | red |
| claimed nothing | failed | unverified | red |

No role crosses any boundary, nothing is logged that must not be, and the
villain's look is still a surprise because the claim alone never distinguishes
the villain from the legit agent. This is why `game-events`, `round-runtime` and
`round-progression` need no delta.

### The plain state that crosses the handle

One flat record per agent, all plain values:

`{ id, slot: 0 | 1 | 2, claimed: boolean, stage, verdict }`, where `stage` is
`arriving | standing | paying | settled | leaving` and `verdict` is
`none | passed | failed | unavailable`.

The scene is handed the whole cast at once (`setAgents(list)`) and diffs it
itself; it reports back `onAgentSelected(id)`. The eight states the brief names
are this product, not an enum: unverified = `verdict none`, passed/failed/
unavailable = the verdict, failed-disguised and failed-claimed-nothing = the
verdict with `claimed`, and paying/settled/dismissed = the stage (`dismissed`
being an agent that has left the list).

### The visor is a plate, not a face drawn on top

Found by hand, after the first by-hand round: the neutral face left two holes
beside the mouth. The data bakes the *smile* in — its nine `glyph` voxels stand
where nine visor voxels would otherwise be — so the visor's front face is only
complete while the robot is smiling. Swapping in another overlay removed the
smile's cells without restoring the visor under them. `neutral` lost two cells;
the X eyes would have lost four.

So the whole front face is drawn every frame as a complete 11 × 7 plate in the
visor colour, and a face only **recolours** the cells it occupies. The plate is
derived from the data (the visor cells at that depth plus the baked face) and
asserted to be the solid rectangle it spans, so a regenerated model with a
different visor fails a test rather than showing a hole.

It also restores an invariant worth having: 2,135 static voxels plus the 77-cell
plate is 2,212, exactly the data's visible count. A cell-counting test would
never have caught the holes — the question has to be asked of every plate cell,
*does something draw you* — which is what `agent-robots.test.ts` now does for
all three faces.

### One clock, one geometry

A single scene clock drives walking, bobbing, the flame, the marker spin and the
reveal (brief decision 9), with the flame seed fixed from the slot index so
screenshots and tests repeat. One body geometry recoloured per instance, never a
second robot kept for the other look (decision 8).

### What the runtime lacks

Mapped against the brief's eight states, the runtime covers six under other
names and leaves two gaps:

| brief state | runtime today |
|---|---|
| unverified | `AgentStatus` `arrived` / `picked`, role unestablished |
| passed | `verified-passed` |
| failed, disguised | `verified-failed` + the agent's own claim |
| failed, claimed nothing | `verified-failed` + the agent's own claim |
| unavailable | `check-unavailable` |
| paying | **gap** — only round-wide `InFlight.paying: boolean` |
| settled | `paid` (order-level `OrderStatus` is a separate thing) |
| dismissed | `sent-away` |

Two gaps, neither blocking this change:

1. **Per-agent paying.** `round-runtime`'s "What is in flight is visible without
   being part of the game" names only *whether* a payment is running, not whose.
   One payment per round is already capped, so the page can infer the payer
   while that cap holds — but it is an inference, not a reported fact. This
   change proves the `paying` and `settled` marker rules by test and does not
   drive them from the runtime. Re-wording that requirement to name the paying
   agent is **owed to the change that wires payment**, which is also when the
   by-hand check can reach those states.
2. **No cast concept in the game layer.** `Cast`, `CastRole` and `defaultCast()`
   exist only in `web/src/dev/round-session.ts`, whose `defaultCast()` has a
   single legit member, and nothing anywhere imports
   `MARKET_DATA_REPORT_AGENT_COUNT` — the obligation recorded at
   `web/src/game/services.ts:49` and `web/src/game/services.test.ts:111` is
   still open. The cast builder this change adds is the thing that discharges
   it; the dev harness keeps its own wider cast (it needs the `outage` role),
   and is left alone.

### Where the files go

| file | why |
|---|---|
| `web/src/assets/robot.json`, `quest-marker.json` | byte-identical copies, imported at build time (decision 10) |
| `web/src/assets/agent-model.ts` | validates the copies once into a frozen narrow type, as `torii.ts` does |
| `web/src/scene/agent-maths.ts` | three-free: looks, flame, motion, marker, ring — read by the tests and by the drawing code |
| `web/src/scene/agent-robots.ts` | the meshes and the per-frame update |
| `web/src/game/cast.ts` | the cast of three, sized from the service data, and the look table above |
| `web/src/game-page.ts` | "service chosen" → request a round → hand the cast to the scene; logs "agent selected" |

## Risks / Trade-offs

- **2,212 instances × 3 robots plus 57 flame cubes × 3, updated per frame.** The
  flame is the only per-frame write; if it costs too much, the fallback is one
  shared flame animation phase-shifted per slot, which the fixed seed already
  makes equivalent in shape. Measured in the by-hand check, not guessed.
- **The four images the brief names arrived late**, from Machine B on
  2026-12-06: `05-before-verdict-stranger`, `05-verdict-villain-caught`,
  `05-verdict-stranger-failed` and `05-front-pose`. Two are cited by scenarios
  in the `agents` spec, so the verdict comparison is part of the by-hand check
  rather than owed after it.
- **Decision 4 is complete as written** (confirmed by the owner 2026-12-06): the
  bracket closes after "stay unused.", the three slots are the first row in
  front of the portal and the grid's other slots stay unused. Nothing is
  missing and nothing is inferred.
- **Pointer priority touches a tested guarantee.** `game-scene`'s "The whole
  gate is the target" is checked against a box that is never drawn, and that box
  now has robots in front of it. The delta adds the occlusion case rather than
  weakening the existing one.

## Migration Plan

Additive. The gate keeps its three states and its green portal while the service
window is open; a round running still turns the portal amber, which is now
reachable from the page for the first time. `openspec/config.yaml`'s open
decision "the agents' starting look" is closed by the brief's decision 1 and
removed from that list.

## Open Questions

None blocking. The four missing images and the truncated decision-4 clause are
for the owner; neither stops the build.
