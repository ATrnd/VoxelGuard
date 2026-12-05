# Tasks

**The pose was decided by hand on 2026-12-05 and is recorded in
`docs/handoff/decisions.md`: camera (0, 17.5, 123) looking at (0, 32, 8.5),
field of view unchanged at 40°. Nothing else about the camera moves, and no
limit moves with it. Nothing under `openspec/changes/archive/` is edited — those
are the record of what was true when each change landed. The change spends
nothing. Sections 1–2 end with `npm run check`; section 3 is by hand in a
browser.**

## 1. The pose, and the brief that is its authority

- [x] 1.1 Change `START_CAMERA_POSITION` to (0, 17.5, 123) and `START_TARGET`
      to (0, 32, 8.5) in `web/src/scene/camera-limits.ts`, leaving
      `FIELD_OF_VIEW` and every limit alone. Verify by derivation rather than
      by restating: the two constants imply distance ≈ 115.41 and polar
      ≈ 97.22°, so the numbers in the brief agree with each other.
- [x] 1.2 Verify the pose is legal under every limit already built, each probed
      against the constant that binds it: distance inside 20–400; polar under
      both the hard 115° **and** `allowedMaxPolarAngle` at this target height
      and distance (≈ 105.6°); the camera's y above the height floor of 1; the
      focus point inside the pan radius of 60 and its height inside 0–67.2. A
      pose outside any of these would be snapped back on the first frame, and
      the recorded numbers would silently not be the real ones.
- [x] 1.3 Update `docs/visual-spec/01-scene-camera-lighting.md`: decision 1,
      the camera table's Position, Target and derived distance/polar row, and
      the by-hand check's pose. It is the normative source the spec defers to
      for these numbers, so it moves rather than being annotated. Verify no
      occurrence of the old pose survives in it.

## 2. What the old numbers were written into

- [x] 2.1 Relabel the reference screenshots rather than replacing them: one
      line in `01-scene-camera-lighting.md`, `02-grid.md` and
      `03-torii-gate.md` saying that `01-first-load.png`, `02-grid-start.png`
      and `03-gate-start.png` were captured at the previous start pose. They
      are captured evidence and cannot be re-shot from this repo; inventing
      replacements is forbidden.
- [x] 2.2 Rewrite the three start-pose cases in
      `web/src/scene/camera-limits.test.ts`: the derived distance and polar
      angle, `is front-right and above the horizontal` → square on and looking
      slightly **up** (polar over 90°, camera x and z equal to and greater than
      the target's), and the height-floor case that expects ≈ 98.6° at the old
      pose, which becomes ≈ 105.6° and must still be tighter than 115°. Verify
      the pan-circle case still leaves the start target alone.
- [x] 2.3 Rewrite `web/src/scene/game-scene.test.ts`'s pose fixture and its
      distance cases, and `web/src/scene/gate-pointer.test.ts`'s camera. The
      pointer's rays are pose-dependent by construction, so verify a ray
      through the middle of the window still hits the collider and the corner
      rays that missed still miss — otherwise the test would keep passing while
      testing nothing.
- [x] 2.4 Verify the source guards still hold without being weakened:
      `game-scene.source.test.ts` asserts the pose comes from the brief and
      cannot be set from the address bar, and neither claim depends on the
      numbers.

## 3. By hand in a browser — spends nothing

**Done on 2026-12-05 at 1440 × 900, pixel ratio 1, and passed.** Head-on view
with the whole beam and the navy tips in frame, the first logged pose exactly
(0.0, 17.5, 123.0) → (0.0, 32.0, 8.5) at distance 115.4, polar 97.2°, azimuth
0.0°, and no snap on the first frame. Resize, the 115° look-up limit and one
more pan at the limits all passed and are struck from
`docs/handoff/obligations.md`.

- [x] 3.1 At 1440 × 900, pixel ratio 1: the page opens square on to the gate,
      both pillars standing on the grid with a line through each pillar's
      centre, the whole beam in frame, the portal filling the opening. The
      logged pose reads camera (0.0, 17.5, 123.0), target (0.0, 32.0, 8.5),
      distance 115.4, polar 97.2°, azimuth 0.0° — and nothing snaps on the
      first frame.
- [x] 3.2 Confirm the three checks owed from spec 01 that this pose makes
      judgeable, and that `handoff/obligations.md` lists for the video run:
      **resize** (fills the window, no stretch, proportions hold), the **115°
      look-up limit** with the gate in frame as in `06-limit-look-up.png`, and
      **one more pan at the limits** confirming the logged pose never exceeds
      one. They are better taken here than at the old pose.
- [x] 3.3 Record the result in `docs/handoff/status.md`, strike from
      `docs/handoff/obligations.md` whatever 3.2 cleared, and note in
      `docs/handoff/next.md` that the framing is to be looked at again when the
      robots arrive.

## Workflow follow-up

- `npm run check`, commit, push.
- Archive once section 3 is recorded.
- Verify after archiving that `openspec/specs/game-scene/spec.md` still carries
  **eighteen** requirements — three rewritten, none added and none dropped.
