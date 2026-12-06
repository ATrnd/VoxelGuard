# Proposal

## Why

Clicking the gate opens the service window, and choosing a service currently
reports an event and nothing more: no round starts and the floor in front of the
portal stays empty. `docs/visual-spec/05-robots.md` was approved on 2026-12-06
with decisions 1–4 confirmed by the owner, so the agents' look is no longer an
open decision and the robots can be built from a measured source instead of
guessed. This is the first change that puts the game's own cast on the screen,
and the first that makes a player action start a round.

## What Changes

- A new capability `agents`: the robot model drawn from `05-robot.json`, its four
  looks, the 57-cube flame, the quest marker and selection ring, stepping out of
  the gate, idle motion, the verdict reveal, leaving, hover and selection, and
  pointer priority over the gate.
- Every value in the brief's Values tables lands in a three-free module read by
  both the tests and the scene code, the same way `gate-maths.ts` and
  `grid-maths.ts` already serve the gate and the grid.
- Both data files are copied into the assets layer and imported at build time,
  with tests asserting the copies are byte-for-byte identical to the ones under
  `docs/visual-spec/data/` — the same rule the gate's boxes already follow.
- The service window's existing "service chosen" event is wired to the existing
  round runtime, so choosing the market data report starts a round whose cast
  arrives as three robots, one of each kind (decision 4). The cast size is read
  from `MARKET_DATA_REPORT_AGENT_COUNT`, never declared again.
- Robots receive only plain state through the scene handle: no type from the
  rendering library crosses it, and the scene keeps importing no service — the
  page passes the agent count in as a plain number.
- "agent selected" leaves the scene as a plain report carrying the agent's id,
  which the page logs for now. The agent card is spec 07 and not in this change.
- A robot standing in front of the gate takes the pointer before the gate, so
  clicking a robot never opens the service window. This makes two of
  `game-scene`'s requirements incomplete as worded.
- `openspec/config.yaml`'s open decision "the agents' starting look" is closed by
  the brief's decision 1 and removed from that list.

Not in this change: the agent card and removing its role clues (spec 07), wiring
verification and payment to the player's actions, and the caption bar.

## Capabilities

### New Capabilities

- `agents`: the agent robots in the scene — their model and looks, the flame,
  the quest marker and selection ring, how they arrive, move, reveal a verdict,
  are selected and leave, and how the round's cast of three is formed.

### Modified Capabilities

- `game-scene`: `Requirement: Gate click` and `Requirement: Gate hover` are
  re-worded. Both currently make the whole gate the target for any pointer that
  lands on it, including the box behind a robot; neither admits something drawn
  in front of the gate taking the pointer first, and `Gate click` names
  "gate clicked" as the only thing a click can report.

## Impact

- **New** `web/src/scene/agent-maths.ts` (three-free, the brief's numbers),
  `web/src/scene/agent-robots.ts` and the marker, flame and ring meshes it owns,
  `web/src/assets/robot.json` + `quest-marker.json` and their loader, and a
  game-layer cast builder.
- **Modified** `web/src/scene/game-scene.ts` (the handle gains plain agent state
  and an "agent selected" report), `web/src/scene/gate-pointer.ts` (priority),
  `web/src/game-page.ts` (the wiring), `openspec/config.yaml`.
- The round runtime is used as it stands and is not modified: it already
  requires that agents be supplied from outside and that it decide neither who
  arrives nor how many. One gap it leaves is recorded in `design.md` and owed to
  the change that wires payment — what is in flight names only *whether* a
  payment is running, not whose, so the marker's "paying" state is proven by
  test here and cannot yet be driven by the runtime.
- No change to `game-events`, `round-progression` or `round-runtime`: the
  villain-versus-stranger reveal is derived from the agent's own claim plus a
  plain pass or fail, so no role crosses a boundary that forbids it.
