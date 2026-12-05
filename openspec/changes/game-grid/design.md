# Design

## Context

`web/src/scene/` currently holds four modules: `camera-limits.ts` (pure
arithmetic, imports no three), `light-rig.ts`, `game-scene.ts` (the renderer,
the camera, the controls, the frame loop) and a deliberately narrow
`index.ts` that publishes only `createGameScene` and four plain types. The
scene has one `scene.add` call, for the four lights.

That shape came out of one constraint: **a `WebGLRenderer` cannot be built
under Vitest**, so anything only reachable through one is unprovable except by
hand. `camera-limits.ts` exists because of it, and the grid brief arrives
having reached the same conclusion independently — decision 7 asks for the
maths in a three-free module so tests can pin the numbers without a browser.
So this change extends a pattern rather than introducing one.

What is new is that a shader is not TypeScript. The numbers have to be right
in two languages at once, and GLSL cannot be unit-tested here at all.

## Goals / Non-Goals

**Goals:**

- The floor the brief describes, every value from the brief.
- One source for every constant, shared by the tests and the shader, so the two
  cannot drift.
- The line, halo, glow-pool and fade arithmetic proven in the failing
  direction, with no browser.
- A by-hand check that names what it can and cannot settle before the gate
  exists.

**Non-Goals:**

- The gate, the portal, the robots, minor lines, the dark surface, the sky
  gradient, edge types A and C.
- Any animation or reaction to anything.
- Changing the renderer, the camera, the controls or the light rig.
- Pixel-exact agreement with the reference screenshots.

## Decisions

### The maths module owns the constants, and the shader is assembled from it

Decision 7 asks for a three-free module so the numbers can be tested. Taken
literally that gives two copies of each constant — one in TypeScript, one in
the GLSL string — which is the drift the decision exists to prevent.

So the shader source is **assembled**, not pasted: `grid-maths.ts` exports the
constants, and `grid-floor.ts` builds the GLSL by interpolating them, or passes
them as uniforms set from the same exports. A test then asserts the shader
string contains no bare numeric literal that should have come from the module.
`grid-maths.ts` imports `VOXEL_SIZE` from `camera-limits.ts`, which already has
it, rather than declaring a second 0.16.

### Uniforms, not `#define`, for everything the brief calls a value

Both work. Uniforms win because they keep the GLSL free of interpolation for
the values a reader will want to compare against the brief's table, and because
the brief itself lists them as uniforms with their values. They are set once at
build time; nothing changes per frame, which is decision 2.

### three 0.187 runs the brief's shader as written — four findings

Checked against the installed package, not from memory:

1. **`linearToOutputTexel` is still there**, signature `vec4 → vec4`,
   generated at `node_modules/three/src/renderers/webgl/WebGLProgram.js:741`
   and prepended unconditionally to every non-raw fragment shader. It is
   skipped only for `RawShaderMaterial` — so the brief's instruction to use
   `ShaderMaterial` is load-bearing, not stylistic. With
   `renderer.outputColorSpace` at sRGB it applies an identity matrix and then
   `sRGBTransferOETF`, which is exactly the brief's step 8.
2. **The uniform must therefore hold the linear colour**, and it does for free:
   `new Color(0x3ee07a)` converts sRGB → linear on construction because
   `ColorManagement.enabled` is true, which `game-scene.ts` already sets
   explicitly. That yields the brief's ≈ (0.048, 0.745, 0.195), and
   `linearToOutputTexel` turns it back into (0.24314, 0.87843, 0.47843) on the
   way out. No hand conversion anywhere.
3. **`gl_FragColor` is still the right form.** three macro-aliases it to its
   own `layout(location = 0) out highp vec4 pc_fragColor` whenever
   `glslVersion` is left at its `null` default
   (`WebGLProgram.js:776-780`). So the shader must **not** declare its own
   `out vec4`, and `glslVersion` must not be set to GLSL3.
4. **Derivatives need nothing.** `dFdx`/`dFdy` are core in GLSL ES 3.00 and
   three emits no extension directive for them. `material.extensions` in 0.187
   is only `{ clipCullDistance, multiDraw }` — **`extensions.derivatives` no
   longer exists**, so writing it would be a dead line that reads like a guard.
   Nothing to do, recorded so nobody adds it.

One redundancy, kept anyway: decision 8's `precision highp float;` is already
emitted by three for every fragment shader (`WebGLProgram.js:296-335`, default
`highp`). Re-declaring the same default precision is legal and harmless, and
the brief asks for it by name with a reason attached, so it stays — belt and
braces rather than load-bearing.

### The blend is written out, not `AdditiveBlending`

three's `AdditiveBlending` preset is ONE + ONE. The brief specifies ONE +
(1 − source alpha), which is identical **only because the shader always writes
alpha 0**. Writing it out as `CustomBlending` with `blendSrc = OneFactor`,
`blendDst = OneMinusSrcAlphaFactor` and `blendEquation = AddEquation` keeps the
dependency on that alpha visible, so a later change that writes a non-zero
alpha gets the behaviour the brief described rather than a preset's.

### The grid is built and added like the lights, and published like nothing

`createGridFloor()` returns a handle from a sibling module; `createGameScene`
adds its mesh in a second `scene.add` beside the lights' and disposes its
geometry and material alongside the renderer. It is **not** published on the
`GameScene` handle: that interface is four plain members and a source test
forbids a three type in it, and nothing outside the scene has any business
holding a floor. It is also not re-exported from `index.ts`, which stays
narrow.

Nothing touches it per frame. That is the testable form of decision 2, and it
is also why the grid needs no place in `runCameraFrame`.

### The screenshot comparison is made at pixel ratio 1.5, not at 1

The brief offers two ways to handle the reference screenshots having been taken
at pixel ratio 1: a dev-only flag forcing ratio 1, or comparing at the 1.5 cap
and expecting thinner distant lines. **The second is taken.**

A query flag would have to be read somewhere, and the two candidates are both
wrong. `game-scene.ts` cannot: a source test forbids it reading `location.search`
or `URLSearchParams` at all, which exists to keep a camera pose out of the
address bar. `game-page.ts` could, behind `import.meta.env.DEV` — but
`openspec/config.yaml`'s core rules say "no demo-only screens or code paths",
and the sanctioned home for development-only behaviour is the `dev` layer,
which the game page is forbidden to import.

So the cost is paid in the check rather than the code: the by-hand step expects
distant lines about a third thinner than the reference and says so. If that
proves too hard to judge by eye, the flag is a small follow-up in
`game-page.ts` — and that is a decision to take deliberately, not a line to
slip in now.

### What a test can prove about a shader, stated honestly

The TypeScript mirror proves the arithmetic. It does **not** prove the GLSL
computes it — the two are checked against each other by reading, and by the
by-hand comparison. Three things narrow that gap: the shader is assembled from
the module's constants so the inputs cannot differ; a source test asserts the
shader's structure line by line against the brief's "shader as maths"; and
anything the mirror gets wrong shows up as a number the by-hand check can read
off the screen, because the brief gives the expected pixel colour.

## Risks / Trade-offs

- **The mirror and the shader can still drift in their logic**, as opposed to
  their constants. Mitigated above; not eliminated. The honest statement is
  that the numbers are proven and the translation is reviewed.
- **The wobble is not reproducible across GPUs** (decision 5). The test pins
  the range and the bump count, never the shape.
- **Additive blending on an sRGB framebuffer is not physically principled**,
  and the brief knows it: the grid is tuned for how it lands on screen. Adding
  post-processing later would change it, which is called out in decision 9 and
  is already forbidden by `game-scene`.
- **Depth write off means draw order matters.** Render order −10 puts the floor
  first; the portal wall is to be +10. Nothing enforces that ordering yet
  beyond the two numbers, because there is only one object.
- **Line placement cannot be confirmed against the pillars** until the gate
  exists. The test pins ± 142 voxels arithmetically and the by-hand step counts
  cells against the screenshot instead.

## Open Questions

- Whether the dev-only pixel-ratio flag is wanted after all. Recorded as a
  decision above with its reasoning; cheap to revisit once somebody has tried
  the comparison at 1.5.
- Where the portal's tinting of the floor is specified. Decision 2 says the
  floor seen through the amber portal looks tinted "and that is the portal", so
  the portal's brief owns it; nothing here does anything about it.
