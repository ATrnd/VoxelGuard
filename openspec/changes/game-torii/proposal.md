# Proposal

## Why

The stage has a floor and nothing standing on it. `docs/visual-spec/03-torii-gate.md`
landed and was approved on 2026-12-05 with the gate's 233 boxes as data, the
portal's shader as arithmetic, and six reference screenshots. It is also the
brief that finally makes the scene a place rather than a backdrop: the gate is
what a player will click to request a service, and the portal is the first
thing on screen that moves.

It unblocks the backlog too. Five by-hand checks have been owed since
`game-scene` because nothing in frame could settle them — framing, light
direction, glow colours, the look-up limit and resize — and `game-grid` added
a floor that settled two. The brief's own check list takes the remaining
three, which is why this change's by-hand section is longer than its
predecessors'.

## What Changes

- The gate: 233 boxes from the data file, drawn as **two instanced meshes over
  one unit cube** — 225 lit, 8 lights — with the colour carried per instance.
  Two draw calls.
- **A copy of the data inside `web/src/assets/`**, because the game may not
  import from `docs/` and lint enforces it. A test asserts the copy is
  byte-for-byte identical to the brief's.
- The lit material: `MeshStandardMaterial`, roughness 0.75, metalness 0, flat
  shaded, no emissive, its own colour **white** so the per-instance colour is
  not tinted. The light boxes: `MeshBasicMaterial` #3ee07a, tone mapping off.
- The 51 plaque boxes tilted −0.105 rad about the pivot (0, 352, 36), tipping
  **forward**, toward the camera.
- The portal wall: one plane 224 × 244 voxels at (0, 122, 0), both sides,
  render order 10, additive, depth test on and depth write off, tone mapping
  off, carrying the brief's flowing-light shader at speed 1.2 wrapped hourly.
- Hover and click over **the whole gate**, tested against a collider box that
  is never drawn. Pointer cursor and hover light only while the gate is free,
  re-checked when the state changes. A release within 6 CSS pixels is a click;
  anything further was a drag and orbits the camera.
- Two plain values crossing the scene handle: the gate's state in, and "gate
  clicked" out. No three type crosses it, which lint would refuse anyway.
- **The arithmetic in a three-free module**, reusing the grid's pillar offset
  and the scene's voxel size rather than declaring either again.

### Deliberately not done

- The service window (spec 03b), the round flow, agents, any interface text.
  The click is reported and the page logs it; there is no placeholder screen,
  which `openspec/config.yaml` forbids.
- Portal colour per agent verdict, the scanline draw-in, the dormant reveal and
  fade animations, other portal effects, other gate variants — decision 9.
- Any camera movement on a click. `game-scene`'s existing requirement says the
  camera moves only when the player moves it, and a click is not an exception:
  the threshold suppresses the **click**, never the orbit.
- The amber portal by hand. Decision 7 says the gate always shows free until
  the round flow exists, so #f5b041 is proven by test and `03-gate-round.png`
  waits.

### Recorded assumptions

- Values were measured from three 0.169; the installed three is 0.187.0.
  **Checked against the installed package: the brief's portal shader works as
  written.** `#include <colorspace_fragment>` still resolves for a
  `ShaderMaterial` and its body is still the single line
  `gl_FragColor = linearToOutputTexel( gl_FragColor );`. Details and three
  further findings are in `design.md`.
- The data file agrees with its own header: 233 boxes, 225 lit and 8 lights, 12
  materials, 51 tilted boxes at −0.105 rad about (0, 352, 36).
- Screenshots were taken at pixel ratio 1. The last by-hand round ran at ratio
  1 as well, so the thinner-lines caveat has not arisen on this machine.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `game-scene`: seven requirements added — the gate, its glowing parts, the
  portal's colour per state, its flowing light, hover, click, and that the
  gate's numbers are pinned without a browser. **One requirement is modified:**
  `Lighting`.

**Why `Lighting` has to be modified, when the last two changes modified
nothing.** Its third scenario reads *"GIVEN nothing in this change switches the
hover light on … THEN the hover light exists at intensity 0 and nothing in the
scene turns it on by itself"*. That was written in `game-scene` precisely
because the light was built with no caller, and this is the change that adds
one. Both the GIVEN and the second half of the THEN become false. The rewritten
scenario keeps what is still true — it is built dark — and replaces the
no-caller clause with the rule from decision 5: the pointer on a free gate is
the only thing that asks for it.

Nothing else is modified. `Grid is static and stays behind the stage` already
carries a scenario for an object standing on the floor, and the gate is simply
its first real instance; `Exact grid colour under any lighting` already names
the hover light and the portal as things that must not affect the grid, so both
only now become exercisable.

## Impact

- **New**: `web/src/assets/torii-boxes.json` (the copy), `web/src/assets/torii.ts`,
  `web/src/scene/gate-maths.ts`, `web/src/scene/torii-gate.ts`,
  `web/src/scene/gate-portal.ts`, `web/src/scene/gate-pointer.ts`, and their
  tests.
- **Changed**: `web/src/scene/game-scene.ts` (the gate added, the pointer wired,
  two more things to dispose), `web/src/scene/index.ts` (the new handle members'
  types), `web/src/game-page.ts` (logs "gate clicked"), `web/tsconfig.json`
  (`resolveJsonModule`, which is **not** currently set — see `design.md`).
- **Untouched**: the camera, the controls, the light rig's own values, the grid,
  the build, every service and the server.
- **Spends nothing.** No chain call, no payment, no API key.
