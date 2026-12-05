# Design

## Context

`web/src/scene/camera-limits.ts` holds `START_CAMERA_POSITION` and
`START_TARGET`, and `game-scene.ts` is the only thing that reads them — once
each, to place the camera and the controls' target before the first frame
renders. So the pose itself is a two-line change. Everything else in this
change is the consequence of the old numbers having been written down in four
other places: the brief, two spec scenarios, and three test files.

The one place they are **not** written down is the live spec. It says "the
camera is at the start pose, field of view 40°" and "the camera starts at the
brief's pose", pointing at `docs/visual-spec/01-scene-camera-lighting.md` for
the values, exactly as it points at the brief for the renderer's settings. That
is why the brief is edited rather than annotated: it is the authority the spec
defers to, and an authority that still says `(34, 22, 86)` is worse than no
record at all.

## Goals / Non-Goals

**Goals:**

- The game opens front-on, at the decided numbers, from the first frame.
- Every written copy of the old pose either moves or says which pose it
  describes.
- The tests that proved the old pose prove the new one, including the ones that
  derive distance and polar angle rather than restating them.
- Nothing else about the camera moves.

**Non-Goals:**

- Changing any limit, the field of view, the resize behaviour or the controls.
- Re-shooting the brief's reference screenshots.
- Any transition, animation or easing into the pose.
- Deciding the framing for a round with agents in it — that waits for them.

## Decisions

### The brief is edited, and its screenshots are relabelled rather than replaced

Two kinds of thing live in `docs/visual-spec/`: authored text and captured
images. The text is normative and is edited — decision 1, the camera table's
Position, Target and derived row, and the by-hand check's pose all become the
new numbers. The images cannot be edited at all, and inventing replacements is
forbidden, so each brief gains one line saying its start-pose screenshot was
captured at the previous pose. That keeps them useful as evidence of everything
else they show — the grid's spacing, the gate's silhouette, the portal — while
removing the implication that they are what a player now sees first.

This is the reason the change exists as its own step rather than as part of
`game-torii`: those screenshots were the references that round was judged
against.

### The derived numbers stay derived

`camera-limits.test.ts` does not assert that the distance is 80.1 because the
brief says so; it asserts that the position and the target **imply** 80.1, so
the four numbers in the brief agree with each other. That is the test worth
keeping, and it is kept with the new values: distance ≈ 115.41 and polar
≈ 97.22° follow from `(0, 17.5, 123)` and `(0, 32, 8.5)` and from nothing else.

Two of its neighbours have to move with it for a reason that is not cosmetic.
`the height floor … is tighter than it at the start pose` computes
`allowedMaxPolarAngle(START_TARGET.y, <distance>)` and expects ≈ 98.6°, which is
`acos((1 − 13) / 80.1)`. At the new pose the same arithmetic gives ≈ 105.6°,
and it is still tighter than the brief's 115°, so the claim survives with new
numbers. The pan-circle case asserts the start target is left alone by the
clamp, which stays true at z 8.5 — the point being that the start pose is
inside the pan circle, not that it is at z 14.

### The camera is now looking up, and that is what polar 97.2° means

The old pose sat just **above** the horizontal at 83.6°; the new one sits just
**below** it at 97.2°, looking slightly up at a gate whose beam is 67 units
over the floor. One existing test says so explicitly — `is front-right and
above the horizontal` — and it becomes `is square on and looking slightly up`.
It is not a weakened test: it still pins the sign of the thing it was pinning,
which is where the camera sits relative to what it looks at.

### The pointer's test camera moves, and its centre ray has to keep hitting

`gate-pointer.test.ts` builds a camera at the start pose and fires a ray
through the middle of the window to prove the collider is hit, and through the
corners to prove it is missed. Those are pose-dependent by construction: they
are what make "a ray through the opening" mean what it means on screen. The
camera moves to the new pose and the hit and miss points are re-checked against
it, so the test keeps testing the collider rather than quietly testing nothing.

### What this change cannot settle

Whether a front view is the right first frame for a round being **played**. It
is the right first frame for a gate standing alone, which is all there is to
look at today. The agents, the service window and the roadmap bar each arrive
with a brief of their own, and the first of those is the moment to look at the
framing again. Recorded in the proposal and in `docs/handoff/decisions.md` so
it is revisited deliberately rather than rediscovered.

## Risks / Trade-offs

- **The brief's screenshots no longer show the opening frame.** Mitigated by
  relabelling rather than deletion, but anyone comparing the live page against
  `01-first-load.png` from now on has to read the label first. The alternative —
  leaving the brief's numbers stale — trades a label for a lie.
- **Three MODIFIED requirements in a small change.** Each one is a claim that
  becomes false, so the alternative is a spec that contradicts the page. The
  blocks are copied whole, because OpenSpec refuses a MODIFIED block that drops
  a scenario and a renamed scenario reads as dropped.
- **The pose is unproven in a browser until the by-hand step.** The arithmetic
  says nothing clamps it; only a browser can say it looks right, which is what
  the last section is for.

## Open Questions

- None for this change. The framing question it defers is named above and in
  `docs/handoff/decisions.md`, and belongs to whichever brief brings the agents.
