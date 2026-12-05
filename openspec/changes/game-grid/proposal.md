# Proposal

## Why

`game-scene` built the stage and left it empty: a renderer, a background, a
camera with its limits and a light rig, with nothing in the scene but the
lights. A player opening `game.html` sees a flat dark page, which is correct
and is also the whole of it. Everything that would make it a place waits for a
brief.

`docs/visual-spec/02-grid.md` landed and was approved on 2026-12-05. It is the
second brief, and it describes the floor: one flat plane with a custom unlit
shader — lines, halo, glow pool, a wavy edge fade, the material and its
blending — with every value written out, the whole shader given as arithmetic,
and four 1440 × 900 reference screenshots. Nothing below is guessed.

The floor is also the first thing that makes the camera's limits legible.
`game-scene`'s by-hand check could confirm the pose numerically and nothing
else, because there was nothing in frame to see them against; five of its
checks are owed in `docs/handoff/obligations.md` for exactly that reason. A
grid does not discharge them — they need the gate — but it is the first object
whose lines a reader can count.

## What Changes

- A grid floor in `web/src/scene/`: one `PlaneGeometry` of 380.16 units a side
  at y 0.01, rotated flat, render order −10, frustum culling off, drawn with a
  custom `ShaderMaterial`.
- **The arithmetic mirrored in a three-free module**, `grid-maths.ts`, beside
  `camera-limits.ts`: the line and halo intensity, the glow pool's falloff, the
  wavy fade, the noise, and every constant. The shader is built from that
  module's values, so what a test pins is what the screen draws.
- Lines every 47⅓ voxels — a third of the 142-voxel pillar offset, so lines run
  through both future pillar centres — 1.55 voxels wide in world units, with
  analytic screen-space anti-aliasing, a halo of five times the width at
  strength 0.35, in #3ee07a at brightness 0.25.
- A glow pool fixed at the gate centre, `0.3 + 0.7 × exp(−(d / 420)²)`.
- A wavy edge fade at radius 880 voxels over a 501-voxel band, wobbled ±45 % by
  one octave of value noise sampled on a circle, discarding past the edge.
- The material: transparent, custom blending of source × ONE + destination ×
  (1 − source alpha) added, depth test on and depth write **off**, front side,
  tone mapping off.

### Deliberately not done

- The gate, the portal wall and the robots — out of this brief's scope.
- The circle (A) and ragged (C) edge types, minor lines, the dark surface and
  the sky gradient. Decision 4 builds wavy type B only.
- Any animation, drift, or reaction to the hover light, a round starting,
  agents, or selection. Decision 2 makes the grid static, and
  `game-scene`'s existing requirement already forbids the camera moving by
  itself; this adds a floor that does not move either.
- Any render target, bloom or post-processing. Decision 9 says the grid's
  brightness depends on blending additively onto the sRGB-encoded framebuffer,
  and `game-scene`'s "Renderer and stage" requirement already forbids all
  three — so the two agree, and nothing here relaxes it.
- The dev-only pixel-ratio flag the brief offers for screenshot comparison.
  See `design.md`: the brief's own second option is taken instead.

### Recorded assumptions

- Values were measured from three 0.169 through React Three Fiber; the
  installed three is 0.187.0. **Checked against the installed package: the
  shader works as the brief writes it.** `linearToOutputTexel(vec4) → vec4` is
  still generated and prepended to every `ShaderMaterial` fragment shader
  (`node_modules/three/src/renderers/webgl/WebGLProgram.js:741`) and skipped
  only for `RawShaderMaterial`, which is why the brief insisting on
  `ShaderMaterial` matters. Three further findings are in `design.md`.
- The reference shader in the brief's appendix is reference only. The built
  shader follows the "shader as maths" section, which is the normative one, and
  takes decision 6's rewrite of the reversed smoothstep.
- The wobble's exact shape may differ slightly between GPUs (decision 5). It is
  not compared pixel for pixel, and the test pins the range it must stay in
  rather than the shape it takes.
- The screenshots were taken at pixel ratio 1; the renderer caps at 1.5, so
  distant lines will look about a third thinner and crisper than the reference.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `game-scene`: five requirements added — the grid floor, its wavy fade, its
  exact colour, that it is static and stays behind the stage, and that its
  arithmetic is pinned without a browser.

**No existing requirement is modified, and that is a judgement worth stating.**
The closest call is `Renderer and stage`'s "First load" scenario, whose *"the
3D view fills the window on a flat #14171f background"* could be read as "and
nothing else is drawn". It describes the background, which stays flat and
#14171f with the grid drawn over it, so the scenario stays true as written.
The requirement's own sentence — no fog, sky, horizon, environment map,
shadows or post-processing — is untouched by a mesh that is none of those, and
its "Unlit colours stay exact" scenario is the first thing the grid actually
exercises.

## Impact

- **New**: `web/src/scene/grid-maths.ts`, `web/src/scene/grid-floor.ts`, their
  tests, and a source guard for the material's settings.
- **Changed**: `web/src/scene/game-scene.ts` — one more `scene.add` and one
  more thing to dispose.
- **Untouched**: the camera, the controls, the light rig, the page, the build,
  every service and the server.
- **Spends nothing.** No chain call, no payment, no API key. The by-hand step
  is a browser at 1440 × 900.
