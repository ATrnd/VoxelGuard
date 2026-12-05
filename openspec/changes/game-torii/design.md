# Design

## Context

`web/src/scene/` holds `camera-limits.ts` and `grid-maths.ts` — both pure,
both importing no three — beside `game-scene.ts`, `light-rig.ts` and
`grid-floor.ts`. The pattern is settled by two changes now: a `WebGLRenderer`
cannot be built under Vitest, so the arithmetic moves somewhere a test can
reach and the browser is left only what a browser can judge.

This change is the first to strain it in three new directions. The shape comes
from a 39 KB data file rather than from constants. The scene gains **input**,
which means DOM listeners living beside `OrbitControls`. And the scene gains a
value that flows *in* from the page and an event that flows *out*, where before
everything was one-way.

## Goals / Non-Goals

**Goals:**

- The gate the brief describes, built from its data rather than retyped.
- Two draw calls, per-instance colour, no shadows, nothing tinted.
- The portal's flowing light from the brief's arithmetic, wrapped hourly.
- Hover and click over the whole gate, with the pointer never fighting the
  orbit controls.
- The state in and the click out as plain values, with no three type crossing.
- Everything the brief lists under "Tests without a browser" actually tested.

**Non-Goals:**

- The service window, the round flow, agents, any interface text.
- Any camera movement caused by a click.
- The amber portal by hand.
- Changing the renderer, the camera, the controls, the grid or the rig's
  values.

## Decisions

### The data is copied into `assets`, and a test guards the copy

Decision 1 says the game builds the gate from the data file and keeps its own
copy, because `eslint.config.mjs` will not let `web/src` import from `docs/`.
That copy is a duplicate, and duplicates drift — so the test that asserts it is
byte-for-byte identical to `docs/visual-spec/data/03-torii-boxes.json` is the
whole point of the decision, not a nicety.

This is also why `docs/visual-spec/data/` was added to `.prettierignore` in the
commit that landed the brief. Prettier would have rewritten 39,187 bytes into
34,655 without changing a value, and the copy's test would then fail for a
reason that has nothing to do with the game.

### `resolveJsonModule` is not set, and this change has to set it

`tsconfig.base.json` does not enable it and nothing in the repo imports a
`.json` file today — this is the first. Vite 8 and Vitest both handle the
import without configuration; only `tsc --noEmit` objects. So
`web/tsconfig.json` gains `resolveJsonModule: true`, scoped to the workspace
that needs it rather than the base config.

`noUncheckedIndexedAccess` is on, so every indexed read off the parsed array is
`T | undefined`. Rather than scatter that through the builder, `assets/torii.ts`
validates the file once — the header's counts against the boxes actually
present — and returns a typed, frozen array. The validation is not ceremony: it
is where "233 boxes, 225 lit, 8 lights, 12 materials" is enforced, which is the
first thing the brief asks to be pinned.

### three 0.187 runs the brief's portal shader as written — four findings

Checked against the installed package, not from memory:

1. **`colorspace_fragment` is still there**, at
   `node_modules/three/src/renderers/shaders/ShaderChunk/colorspace_fragment.glsl.js:1-3`,
   and its body is still exactly `gl_FragColor = linearToOutputTexel( gl_FragColor );`.
   `#include <...>` is resolved for every fragment shader at
   `WebGLProgram.js:756`.
2. **It only works for a `ShaderMaterial`.** The include is textually resolved
   even for a `RawShaderMaterial`, but the raw prefix omits the prelude that
   defines `linearToOutputTexel` (`WebGLProgram.js:740-741`), so a raw material
   fails to compile rather than silently skipping the conversion. Same
   conclusion as the grid's: `ShaderMaterial` is load-bearing.
3. **`gl_FragColor` stays correct.** three emits
   `#define gl_FragColor pc_fragColor` beside its own output declaration
   (`WebGLProgram.js:778-779`), so the shader's write and the chunk's
   read-modify-write hit the same variable. Setting `glslVersion` to GLSL3
   would break both.
4. **Order matters if tone mapping is ever wanted**: `tonemapping_fragment`
   must precede `colorspace_fragment`. The portal sets `toneMapped: false` and
   has no tone-mapping step, so only the colour-space chunk is included — and
   that is the brief's intent, not an omission.

### The blend is written out again, and this time it coincides with a preset

The brief asks for source × SRC_ALPHA + destination × ONE. That **is** three's
`AdditiveBlending` on the colour channels — `WebGLState.js:679` resolves the
preset to `blendFuncSeparate(SRC_ALPHA, ONE, ONE, ONE)` when the context is not
premultiplied, which it is not. It is written out as `CustomBlending` anyway,
for the same reason every renderer setting is written out: the brief names
factors, and a preset is a name for factors somebody else chose. Spelled out,
the alpha factors follow the colour ones rather than three's hardcoded
(ONE, ONE) — a difference no one can see on an opaque backbuffer, and one that
stays visible to whoever next changes what the shader writes to alpha.

### Picking is a box test, not an invisible mesh

Decision 3 wants the whole gate clickable with a non-rendered collider.
`Raycaster.setFromCamera` builds the ray; `Ray.intersectsBox` tests it against
a `Box3` built with `setFromCenterAndSize`. Nothing is added to the scene, so
nothing can accidentally be drawn, picked by something else, or disposed
wrongly. The NDC conversion and the box test's inputs are plain numbers, so
both live in `gate-maths.ts` and are tested without a camera.

### The pointer listeners do not fight OrbitControls, and that was checked

`OrbitControls` registers `pointerdown` on the canvas and puts `pointermove`
and `pointerup` on `ownerDocument` only while a drag is live. It calls
`preventDefault()` in three places — key down, wheel, context menu — and
**never** on a pointer event, and it calls `stopPropagation()` nowhere. So a
second `pointerdown` listener on the same canvas sees every event. Its
`setPointerCapture` retargets later events to that same canvas, which is why
listening there for `pointerup` is right.

The cursor needs one care. `OrbitControls` writes `domElement.style.cursor`
only when its `cursorStyle` is `'grab'`; the default is `'auto'` and in that
state it never touches the cursor during normal operation. So
`canvas.style.cursor = 'pointer'` survives — **provided nothing ever sets
`controls.cursorStyle`**, which is recorded here and guarded by a source test.

### The hover light's switch is the gate's, and the existing guard stays honest

`game-scene.ts` carries `let hoverOn = false` with a source test forbidding
`hoverOn = true` — written in `game-scene` to prove nothing turned the light on.
The gate does not weaken that: it drives the existing `setHoverLight(on)` path
with a computed value, so the forbidden literal never appears and the guard
still means what it meant. What changes is the spec scenario behind it, which
is why `Lighting` is modified rather than quietly contradicted.

Decision 5 also makes the rule state-dependent: the light and the cursor come
on only while the gate is **free**, and both are re-evaluated when the state
changes, so a round starting under a resting pointer turns them off without the
pointer moving. That is a scenario in the delta and a test in the module.

### Two values cross the handle, and they are strings and a callback

`setGateState(state)` takes `'free' | 'round-running'`; `onGateClicked` is an
option the page supplies. Neither carries a three type, which the handle's
source test already forbids, and the page needs no three to use either. Until
the service window exists the page only logs the click — decision 6 — because
`openspec/config.yaml` forbids a placeholder screen.

### What is still only provable by hand

The gate's silhouette, the light direction across its faces, the exact green of
a pillar light, the portal's motion, and the framing. The tests pin the data,
the arithmetic, the materials' settings and the input rules; they cannot pin
what a GPU draws. The by-hand section says which is which.

## Risks / Trade-offs

- **The copy can drift from the brief.** Guarded by a byte-for-byte test, which
  is why the data file is exempt from prettier. If Machine B regenerates the
  file in a different format, that test fails loudly — which is the point, but
  it will look like a spurious failure the first time.
- **A 39 KB JSON gives TypeScript a very wide inferred type.** Validating once
  into a narrow type at the boundary keeps that out of the rest of the code, at
  the cost of a validation step that must itself be tested.
- **Two listeners on one canvas.** Checked against the installed
  `OrbitControls`, but it is a version-sensitive fact; it is recorded with
  file:line so the next three upgrade knows what to re-check.
- **The drag threshold is a heuristic.** 6 CSS pixels is the brief's number;
  a shaky hand on a trackpad may still lose a click. Measured in CSS pixels on
  purpose, so a dense screen does not make it stricter.
- **The amber portal ships unseen.** Proven by test only until the round flow
  exists. Recorded, not hidden.

## Open Questions

- Where the "gate is busy" message belongs. The brief says a later change; this
  one reports nothing when a busy gate is clicked.
- Whether a nearer agent should take the hover, which the brief flags for later
  changes. Nothing here makes that harder: the collider is one box and the test
  is one call.
