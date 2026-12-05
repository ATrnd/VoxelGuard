# Tasks

**Every value comes from `docs/visual-spec/03-torii-gate.md` and its data file.
The "shader as maths" section is normative; the appendix shader is reference
only. Nothing visual is invented, and where the brief is silent the work stops.
The change spends nothing. Sections 1–5 end with `npm run check`; section 6 is
by hand in a browser and also clears the checks owed since specs 01 and 02.**

## 1. The gate's data, where the game may read it

- [x] 1.1 Copy `docs/visual-spec/data/03-torii-boxes.json` to
      `web/src/assets/torii-boxes.json` unchanged, and add `resolveJsonModule`
      to `web/tsconfig.json` — nothing in the repo imports a `.json` file yet,
      Vite and Vitest both manage without it and only `tsc` objects. Verify the
      typecheck fails without the option and passes with it.
- [x] 1.2 Add the byte-for-byte test: the assets copy and the docs source are
      identical as bytes, not as parsed values. Verify in the failing direction
      by altering a scratch copy, and record in the test that
      `docs/visual-spec/data/` is exempt from prettier for this reason.
- [x] 1.3 Add `web/src/assets/torii.ts`: import the JSON, validate it once
      against its own header, and return a typed frozen array. Verify 233
      boxes, 225 lit and 8 lights, 12 materials with the brief's count for
      each, the bounding box (−252, 0, −94) to (252, 552, 48), beam tips at
      y 420, antenna top at y 552, the opening 224 × 244, every off-centre box
      having a mirror twin except thirteen — and, in the failing direction,
      that a header disagreeing with the boxes is refused rather than trusted.

## 2. The gate's arithmetic, in a module that imports no three

- [x] 2.1 Add `web/src/scene/gate-maths.ts`, importing `VOXEL_SIZE` from
      `camera-limits.ts` and `PILLAR_OFFSET_VOXELS` from `grid-maths.ts`
      rather than declaring either again, and mirror the box placement: centre
      and size in voxels to a position and scale in units. Verify the pillar
      centres come out at ± 142 voxels = ± 22.72 units and three grid cells
      from the origin, that the data's first box lands where the brief says,
      and that nothing is scaled by the voxel size twice.
- [x] 2.2 Mirror the plaque tilt: −0.105 rad about the pivot (0, 352, 36),
      applied after placing. Verify the 51 tilted boxes, the 49 glyph dots in
      7 × 7 at 8-voxel pitch, and — the one that catches a wrong sign without
      a screen — that after the tilt the plaque's lowest box sits further
      toward +z than before it.
- [x] 2.3 Mirror the portal's plane and colours: centre (0, 122, 0) voxels,
      size 224 × 244, free #3ee07a and round running #f5b041 with the brief's
      linear triples. Verify both colours, that the state picks between them
      with nothing in between, and that an unknown state is refused rather
      than defaulted.
- [x] 2.4 Mirror the portal's time and the input rules: time is seconds × 1.2
      wrapped at 3600 s; the hover target is 2500 only while hovered **and**
      free; the ease is `min(1, dt × 8)`; a release beyond 6 CSS pixels is not
      a click. Verify the wrap either side of an hour, that a busy gate gives
      neither hover nor click, and that the threshold is compared in CSS
      pixels so a dense screen behaves the same.

## 3. The gate itself

- [x] 3.1 Add `web/src/scene/torii-gate.ts`: two `InstancedMesh`es over one
      unit `BoxGeometry`, 225 lit and 8 lights, each instance placed by a
      matrix from 2.1 and 2.2, per-instance colour from the data's hex,
      frustum culling off on both. Verify the counts, that the colour is
      carried per instance rather than per mesh, and that the instance colour
      and matrix are both marked for upload.
- [x] 3.2 Build the two materials: lit is `MeshStandardMaterial`, roughness
      0.75, metalness 0, flat shaded, no emissive, **its own colour white**;
      lights are `MeshBasicMaterial` #3ee07a with `toneMapped` false. Verify
      each setting; in the failing direction that the lit material's colour is
      white, since three multiplies it by the instance colour and anything
      else tints the whole gate; and that neither mesh casts or receives a
      shadow, both of which default to on.
- [x] 3.3 Give the gate a dispose that releases both geometries and both
      materials. Verify it, and that building two gates shares nothing.

## 4. The portal wall

- [x] 4.1 Add `web/src/scene/gate-portal.ts`: one plane 224 × 244 voxels at
      (0, 122, 0) facing +z with no rotation, both sides, render order 10, and
      the material — `ShaderMaterial`, transparent, `CustomBlending` with
      source SRC_ALPHA, destination ONE and the add equation, depth test on
      and depth write **off**, tone mapping off. Verify the size, centre and
      every material setting, that the render order puts it after the grid's
      −10, and record in the test why the preset was not used: it is the same
      on colour, differs on alpha, and the brief names factors.
- [x] 4.2 Write the shader from the brief's "shader as maths": the uv passed
      through, the hash and value noise, sway, two fold layers, streaks, the
      vertical ramp, the rim glow, and `#include <colorspace_fragment>` at the
      end. Verify it declares no `out vec4`, never sets `glslVersion`, and is
      never a `RawShaderMaterial` — the include needs a prelude only the plain
      one gets.
- [x] 4.3 Take every uniform from `gate-maths.ts` and drive `uTime` from the
      frame loop, wrapped. Verify with a source test that the shader holds no
      number that should have come from the module, and that the colour
      uniform is the linear value for the current state.

## 5. Hover, click, and into the scene

- [x] 5.1 Add the collider: a box 504 × 420 voxels by 14 units deep centred at
      (0, 33.6, 0) units, never added to the scene. Verify a ray through the
      opening hits, one past the beam misses, and that the whole gate counts
      and not only the opening.
- [x] 5.2 Add `web/src/scene/gate-pointer.ts`: pointer position to NDC, the
      ray, the box test, and the press-to-release distance. Verify the NDC
      conversion at the corners and centre of a window, and the click and drag
      decisions, all without a camera or a DOM.
- [x] 5.3 Wire the listeners on the canvas beside the controls: hover sets the
      cursor to pointer and asks for the hover light, both only while free;
      the state changing re-evaluates both without the pointer moving; a
      release within 6 CSS pixels of the press reports "gate clicked" once.
      Verify every listener added is removed on dispose, and add a source
      guard that nothing sets `controls.cursorStyle`, which would fight the
      cursor.
- [x] 5.4 Add `setGateState` and `onGateClicked` to the scene handle, add the
      gate and the portal to the scene on their own `scene.add` lines, dispose
      both, and have `web/src/game-page.ts` log the click. Verify no three
      type appears in either new handle member, that the existing `scene.add`
      lines and `let hoverOn = false` are untouched, and that `index.ts` stays
      narrow.

## 6. By hand in a browser — spends nothing

**Done on 2026-12-05 at 1440 × 900, pixel ratio 1, and stopped deliberately
short.** The round took what only the gate could settle — framing at the start
pose, glow colours, hover, click and the portal's motion — and seven checks were
moved to the video run, where they get one sitting with the app open.
`docs/handoff/obligations.md` carries that list and is the authority on what is
owed; the part-done tasks below stay unticked and say which half passed.

**One decision came out of the round and is deliberately not in this change:**
the game will open on a front view, camera (0, 17.5, 123) looking at
(0, 32, 8.5). It lands afterwards as `start-pose`, because these checks compare
the screen against six screenshots taken at the old pose. See
`docs/handoff/decisions.md`.

- [ ] 6.1 At 1440 × 900, pixel ratio 1, start pose: compare with
      `03-gate-start.png` and `01-first-load.png`. The top beam is cut by the
      top edge in the same place, the navy beam ends show at the top corners,
      the slabs sit at the same height on screen, and a grid line runs through
      each pillar's centre. Then orbit to roughly the front and the side and
      compare with `03-gate-front.png` and `03-gate-side.png`, including the
      taller antenna on the +x side and the machinery block at the back.
      **This clears the framing check owed since spec 01.**
      **PART DONE:** the start-pose comparison passed — beam cut, navy ends,
      slab height, a grid line through each pillar's centre, the portal to the
      floor, pose exact at distance 80.1 and polar 83.6°. **The front and side
      comparison was not made** and is owed at the video run.
- [ ] 6.2 Light direction and glow: front faces brightest, −x faces darker,
      undersides darkest, no shadows anywhere. A pillar light pixel reads
      exactly #3ee07a; the portal rim beside a pillar is bright green; the
      floor and grid show through the portal; a grid line pixel near a slab
      reads about #296348; no bloom halo. **This clears the light-direction
      and glow-colour checks owed since 01, and the #296348 reading owed since
      02.**
      **PART DONE: the glow colours cleared.** A pillar light sampled exactly
      #3ee07a — the first proof in this project that an unlit colour reaches the
      screen untouched by tone mapping — the rim bright along both pillars and
      the beam's underside and absent along the floor, the grid and the far side
      of the gate visible through the portal, nothing behind it darkened, no
      bloom halo, hard voxel edges. Sampling needs care on this machine: the
      display is Display P3 and the raw screenshot value is #48de7e, which
      converts to #3ee07a in sRGB. **Light direction was looked at but not
      separately reported, so it is not claimed**, and **the #296348 grid
      reading was not taken.** Both owed at the video run.
- [x] 6.3 Hover, click and the portal: the pointer into the opening brightens
      the gate within half a second as in `03-gate-hover.png`, cursor a
      pointer, lights, portal and grid unchanged; pointer off returns to
      `03-gate-start.png`; a click without dragging logs "gate clicked" once;
      a drag orbits instead. Then watch for fifteen seconds — folds drifting
      smoothly and continuously, the rim steady, nothing pulsing or flashing.
- [ ] 6.4 The rest of what is owed from 01 and 02: the look-up limit at 115°
      with the gate in view, as in `06-limit-look-up.png`; a resize, which now
      has something with proportions to be judged against; one more pan at the
      limits, confirming the logged pose never exceeds one; and the grid's rim
      from straight above at distance 400 — four broad lobes, no hard edge,
      which is the finding `game-grid` left unseen.
      **NOT DONE, by decision.** All four move to the video run, and the
      look-up limit and the resize are better judged there anyway: they will be
      looked at after `start-pose` lands, at the pose the game actually opens
      on.
- [x] 6.5 Record the result in `docs/handoff/status.md`, and strike from
      `docs/handoff/obligations.md` every by-hand check this round cleared.

## Workflow follow-up

- Stop after each section: report, `npm run check`, commit, push, and wait for
  the go-ahead before the next one.
- Archive once `npm run check` passes and section 6 is recorded.
- Verify the archived result and that `openspec/specs/game-scene/spec.md`
  carries eighteen requirements — the eleven it has plus the seven added here,
  with `Lighting` rewritten rather than duplicated.
