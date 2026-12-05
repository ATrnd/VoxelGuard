# Tasks

**Every value comes from `docs/visual-spec/02-grid.md`, and its "shader as
maths" section is normative — the appendix shader is reference only. Nothing
visual is invented, and where the brief is silent the work stops. The change
spends nothing. Sections 1–4 end with `npm run check`; section 5 is by hand in
a browser.**

## 1. The grid's numbers, in a module that imports no three

- [x] 1.1 Add `web/src/scene/grid-maths.ts` beside `camera-limits.ts`,
      importing `VOXEL_SIZE` from it rather than declaring a second 0.16, and
      importing no three. Give it the brief's constants in voxels: cell 47⅓,
      line width 1.55, halo multiple 5 at strength 0.35, brightness 0.25,
      colour #3ee07a, pool 420, fade radius 880, softness 501, wobble 0.45,
      plane factor 1.35, lift 0.01, render order −10. Verify the derived
      values the brief states: plane side 380.16 units, cell 7.573 units,
      `w = 1.55 / 47.3333 = 0.032746`, and pillar lines at ± 142 voxels =
      ± 22.72 units.
- [x] 1.2 Mirror `gridLines`: `drawW = clamp(w, D, 0.5)`, `aa = 1.5 · D`,
      `g = 1 − |2·fract(uv) − 1|`, `l = 1 − smoothstep(drawW − aa, drawW + aa,
      g)` written that way round per decision 6, `l ×= clamp(w / drawW, 0, 1)`,
      then `l = mix(l, w, clamp(2·D − 1, 0, 1))`, combined as
      `l.x + l.y − l.x·l.y`. Verify at a line centre, half a cell away where it
      must be 0, and in the failing direction: at `D > 0.5` the result is the
      cell's average brightness rather than a line, which is what stops moiré.
- [x] 1.3 Mirror `gridHalo`: `dw = max(wh, 2·D)`, `f = clamp(1 − g/dw, 0, 1)`,
      `h = f²·(wh/dw)`, `h = mix(h, wh/3, clamp(2·D − 1, 0, 1))`, combined the
      same way. Verify it is widest beside a line and zero far from one, and
      that its peak is the brief's 0.35 share of the total rather than 0.35 of
      the line.
- [x] 1.4 Mirror the glow pool, `0.3 + 0.7 × exp(−(d / 420)²)`. Verify 1.0 at
      the centre, the half-way distance, and that it tends to 0.3 and never
      below it at the fade radius and beyond.
- [x] 1.5 Mirror the edge fade: `R = 880 × (1 + 0.45 × (n − 0.5))`,
      `f = clamp((R − d) / 501, 0, 1)`, `fade = f²(3 − 2f)`, nothing drawn at
      `fade ≤ 0`. Verify full brightness inside `R − 501`, zero at `R`, the
      smoothstep's midpoint, and that `R` stays inside 682–1078 voxels for
      every direction.
- [x] 1.6 Mirror the sine hash and the one-octave value noise, sampled on a
      circle of radius 1.7 around (3.1, 7.7). Verify it is seamless — the
      sample at angle 0 equals the sample at 2π — that it varies rather than
      sitting flat, and that it makes about ten bumps around the circle.
      Record decision 5 in the test: the wobble's exact shape may differ
      between GPUs, so the range and the bump count are pinned and the shape is
      not.
- [x] 1.7 Add the headline number as its own test: the intensity at the centre
      of a line at the origin is `0.25 × (1 + 0.35) = 0.3375`, and the screen
      colour over #14171f is about #296348. Verify by computing it from the
      module rather than writing 0.3375 down.

## 2. The shader, assembled from those same numbers

- [x] 2.1 Add `web/src/scene/grid-floor.ts` with the vertex shader: world
      position through `modelMatrix`, `vP = w.xz / 0.16` as a varying in
      voxels, clip position from `projectionMatrix × viewMatrix × w`. Verify
      the fragment stage never reaches for `modelMatrix`, which three does not
      declare there.
- [x] 2.2 Write the fragment shader following the brief's "shader as maths",
      with `precision highp float` (decision 8), the reversed smoothstep in
      decision 6's form, `discard` past the edge, and
      `gl_FragColor = vec4(lineC × I, 0.0)` — not a hand-declared `out vec4`,
      which three's own output macro already provides. Verify it declares no
      `out vec4` and does not set `glslVersion`.
- [x] 2.3 Take every uniform value from `grid-maths.ts` — `uVoxel`, `uColor`,
      `uSpacing`, `uThickness`, `uBrightness`, `uHalo`, `uRadius`, `uSoft`,
      `uPool` — set once at build time and never per frame. Verify with a
      source test that the shader string holds no numeric constant that should
      have come from the module, so the tests and the screen cannot drift.

## 3. The mesh, the material and the colour

- [x] 3.1 Build the geometry: one `PlaneGeometry` of 380.16 units a side with
      1 × 1 segments, rotated −90° about X so it lies flat and faces up,
      positioned at (0, 0.01, 0), render order −10, frustum culling off.
      Verify each in a test — geometry and meshes need no renderer — including
      that the size is derived as `2 × radius × 1.35` rather than typed.
- [x] 3.2 Build the material: `ShaderMaterial`, transparent, `CustomBlending`
      with `blendSrc` ONE, `blendDst` ONE_MINUS_SRC_ALPHA and `blendEquation`
      ADD, depth test on, depth write **off**, front side, `toneMapped` false.
      Verify every one, and in the failing direction that depth write is off
      and tone mapping is off, since both default to on and either would be
      wrong. Verify too that it is a `ShaderMaterial` and never a
      `RawShaderMaterial`, with the reason in the test: `linearToOutputTexel`
      is prepended only for the former, and the grid's colour depends on it.
- [x] 3.3 Set `uColor` from `new Color(0x3ee07a)`, which yields the brief's
      linear ≈ (0.048, 0.745, 0.195) because colour management is on. Verify
      the linear triple in a test, and that `getHex()` returns 0x3ee07a — so
      the value handed to `linearToOutputTexel` is the one the brief assumes.

## 4. Into the scene

- [x] 4.1 Add the floor in `createGameScene` as its own `scene.add` beside the
      lights', and dispose its geometry and material with the renderer. Verify
      the existing `scene.add(rig.fill, rig.key, rig.rim, rig.hover)` line is
      untouched, that the floor is not published on the `GameScene` handle, and
      that `index.ts` stays as narrow as it is.
- [x] 4.2 Verify the grid is static, in the failing direction: nothing in the
      frame loop names it, no uniform is written after build, and the source
      holds no `uTime`, no clock and no listener. This is decision 2, and it is
      the one thing a later change is most likely to break by accident.

## 5. By hand in a browser — spends nothing

- [x] 5.1 Run the module's tests first (the automated half of the brief's
      check), then open `/game.html` at 1440 × 900, start pose, pointer off the
      canvas, and compare with `img/02-grid-start.png`, ignoring the gate it
      also shows. **Expect distant lines about a third thinner than the
      reference**, which was taken at pixel ratio 1 while the renderer caps at
      1.5. Check line placement in the same look: a line through the origin
      and through x = ± 22.72 units, and — with no pillars to check against —
      count the cells from the centre line to the bottom edge of the window
      against the screenshot.
- [x] 5.2 Colour and width: a line pixel near the centre reads about #296348 on
      #14171f, with a soft halo a few pixels either side; lines at the bottom
      of the screen are visibly wider than those in the middle.
- [x] 5.3 Falloff, fade and moiré: lines brightest around the centre and dim
      outward; at the far zoom limit the disc's rim is wavy and fades with no
      hard edge (`02-grid-far.png`, taken from slightly further out, and
      `02-grid-top-down.png`); toward the distance lines merge into a smooth
      faint haze with no flicker while orbiting slowly.
- [x] 5.4 No reaction: nothing about the grid changes over time. The hover
      light cannot be switched on yet — there is no gate to hover over — so
      confirm instead that the light is still at rest and the grid is
      unchanged after a minute at the start pose, and record the hover-light
      half as owed with the gate.
- [x] 5.5 Record the result in `docs/handoff/status.md`, and in
      `docs/handoff/obligations.md` note which of the scene's deferred by-hand
      checks the floor has now made possible and which still wait for the gate.

## Verification evidence

**The brief's prose and the brief's formula disagree about the wavy edge, and
the formula wins.** Decision 5 and the Values table say the noise makes "about
10 bumps around the circle". Sampling the brief's own formula — one octave of
value noise on a circle of radius 1.7 about (3.1, 7.7) — gives **four** broad
lobes, stable at 360, 720, 1440, 3600 and 7200 samples, with the radius
running 760.5 to 1071.2 voxels inside the 682–1078 the wobble allows.
`img/02-grid-top-down.png` shows a few broad lobes rather than ten ripples, so
the screenshot agrees with the formula and not with the prose. The formula is
built, the test pins four lobes and says why, and the prose is recorded here as
a mis-description rather than silently satisfied.

**Two of this plan's own expectations were wrong, and the tests caught both.**
`g` in the shader is `1 − |2·fract(uv) − 1|`, which runs at **twice** the
offset from a line — so the halo reaches zero at half its width, not at its
width, and the quarter-way sample sits at an eighth. And the halo is exactly
five times the line width, which is not the same number as five times the
brief's rounded 0.032746 and does not survive six decimal places; it is
asserted as the relationship now, with the rounded figure checked to five.

**Section 1–4 checks**: `npm run check` passes all four stages. The scene layer
is 7 test files and 134 tests, of which 63 are new here.

**Section 5 — by hand, 2026-12-05, on `/game.html`. Passed.** Green lines in
two directions, brightest near the centre, wider toward the camera, fading out
with no horizon line and no band; it matches `02-grid-start.png` by eye.

**It was compared at pixel ratio 1, the same as the screenshots**, so the
caveat this plan carried — distant lines about a third thinner at the 1.5 cap
— did not arise, and the dev-only pixel-ratio flag the brief offered and
`design.md` declined was not needed on this machine. On a denser screen the
caveat would still apply.

**What the report covers and what it does not.** It confirms the look at the
start pose. It does not separately report the pixel reading of about #296348,
the close-up, or the rim at the far zoom limit — so the four-lobe finding
above still rests on the formula and on `02-grid-top-down.png`, and not yet on
anybody having seen the rim in this build. Those are recorded in
`docs/handoff/obligations.md` rather than claimed here.

**Deferred: the hover-light half of "nothing moves".** The light cannot be
switched on until there is a gate to hover over. The rest of 5.4 — that
nothing about the grid changes over time — held.

## Workflow follow-up

- Stop after each section: report, `npm run check`, commit, push, and wait for
  the go-ahead before the next one.
- Archive once `npm run check` passes and section 5 is recorded.
- Verify the archived result and that `openspec/specs/game-scene/spec.md`
  carries the five added requirements alongside its existing six.
