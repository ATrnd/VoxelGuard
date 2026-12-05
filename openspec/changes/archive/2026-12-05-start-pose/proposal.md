# Proposal

## Why

The gate went up in `game-torii` and was seen at the brief's own start pose for
the first time. Square on and further back, the gate reads as a gate and the
opening reads as a way through — which is what a player has to understand
before anything else on the page means anything. The three-quarter pose is the
better photograph of the model, showing depth, the machinery block and the
taller antenna, and the worse **first frame**, because it puts the gate at an
angle a newcomer has to interpret.

Decided by hand on 2026-12-05 and recorded in `docs/handoff/decisions.md`. The
reason it is a change of its own rather than part of `game-torii` is that
`game-torii`'s by-hand round compared the screen against six reference
screenshots taken at the old pose; moving the camera mid-round would have left
nothing matching and nothing concludable.

## What Changes

- The start pose becomes camera **(0, 17.5, 123)** looking at
  **(0, 32, 8.5)**. Field of view stays 40°. Distance ≈ 115.4, polar ≈ 97.2°,
  azimuth 0 — replacing `(34, 22, 86)` → `(0, 13, 14)`, distance ≈ 80.1,
  polar ≈ 83.6°.
- `docs/visual-spec/01-scene-camera-lighting.md` is **updated, not annotated**.
  It is the normative source the spec points at for these numbers — the spec
  says "the start pose" and "the brief's pose" and never states them — so
  leaving the brief alone would leave the authority for the pose saying the old
  one. Its decision 1, its camera table and its by-hand check all move.
- The brief's screenshots **stay as they are and are relabelled**. They are
  captured evidence, not editable text: `01-first-load.png`,
  `02-grid-start.png` and `03-gate-start.png` were all taken at the old pose,
  and each brief now says so beside them rather than implying they show the
  opening frame.
- Three `game-scene` requirements are **modified**, because their text becomes
  false or incomplete at the new pose: `Renderer and stage` (the first frame is
  now a front view), `Grid floor` and `Torii gate` (their "Start pose"
  scenarios describe the old framing and point at old-pose screenshots).
- The tests that pin the old numbers are rewritten: `camera-limits.test.ts`'s
  start-pose, height-floor and pan-circle cases, `game-scene.test.ts`'s pose
  fixture and its distance cases, and `gate-pointer.test.ts`'s camera, whose
  centre-of-window ray has to keep hitting the gate at the new pose.

### Deliberately not done

- **No change to any limit.** The new pose was checked against all of them and
  nothing clamps it, so moving one would be unprompted.
- **No re-shot screenshots.** Nobody can re-capture the brief's references from
  this repo, and inventing replacements is forbidden. They are relabelled.
- **No camera movement, animation or transition.** The page still opens at the
  pose and the camera still moves only when the player moves it.
- **No new framing rules.** Resize behaviour, the field of view and the orbit
  limits are untouched.

### Recorded assumptions

- The pose is legal under every limit already built, checked arithmetically
  rather than assumed: distance 115.41 inside 20–400; polar 97.22° under both
  the hard 115° and the floor-derived limit at this distance (≈ 105.6°); camera
  y 17.5 clear of the height floor of 1; focus point 8.5 units from the origin
  against a pan radius of 60; focus height 32 inside 0–67.2. A start pose
  outside any of these would be snapped back on the first frame, and the
  recorded numbers would silently not be the real ones.
- **The framing gets one more look when the robots arrive.** A front view is
  judged on where the agents stand and walk, and there are none yet. This is
  the right pose for a gate standing alone and not yet a verdict on a round
  being played.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `game-scene`: three requirements modified, none added, none removed.
  `Renderer and stage`, `Grid floor` and `Torii gate`.

**Why three, when the decision is one number.** There is no single
"start pose" requirement to modify: the spec deliberately delegates the
numbers to the brief and refers to "the start pose" symbolically, which is why
the brief is where the pose actually moves. What the spec does carry is three
claims that stop being true — that the first frame shows the camera at a pose
whose framing is described elsewhere, and two "Start pose" scenarios whose
described framing (*"both pillars fill most of the window height, the top beam
is cut by the top edge"*) is specific to the old pose and points at a
screenshot taken there.

## Impact

- **Changed**: `web/src/scene/camera-limits.ts` (two constants),
  `web/src/scene/camera-limits.test.ts`, `web/src/scene/game-scene.test.ts`,
  `web/src/scene/gate-pointer.test.ts`,
  `docs/visual-spec/01-scene-camera-lighting.md`, and a relabelling line in
  `02-grid.md` and `03-torii-gate.md`.
- **Untouched**: the renderer, the controls, every limit, the light rig, the
  grid, the gate, the portal, the pointer's own rules, the build, every service
  and the server. No file under `openspec/changes/archive/` is edited — those
  are the record of what was true when each change landed.
- **Spends nothing.** No chain call, no payment, no API key.
