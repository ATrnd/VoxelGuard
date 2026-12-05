# Design

## Context

`web/src/scene/` has been a stub since the repo began: a README and an
`index.ts` returning a string (`web/src/scene/index.ts:1-8`). `three` is
installed but **never imported anywhere in `web/src`**, there is no `<canvas>`,
and the only page the app serves is `web/index.html`, whose `?dev-round` branch
mounts the development harness (`web/src/dev/index.ts:14-17`).

`docs/visual-spec/01-scene-camera-lighting.md` landed on 2026-12-05 and is the
first brief that unblocks any of this. Its scope is deliberately narrow: the
renderer, the background, the camera, the orbit limits and the light rig. The
grid floor, the torii gate, the portal wall, the robots, the service window and
every interface panel are explicitly out and arrive with their own briefs. So
this change is the stage only — until the gate exists, a player sees the
background colour, and the camera, its limits and the framing are what is
actually built and judged.

That makes `game-scene` the scene half of Change 1 in
`docs/handoff/game-page-plan.md`. The roadmap bar, the other half, stays unbuilt
because its numbers (`E1`, 24 px, the locked state) are carried in that plan as
given and no brief defines them yet — inventing them is forbidden by
`openspec/config.yaml`.

## Goals / Non-Goals

**Goals:**

- A player-facing page, separate from the harness, that renders one full-window
  3D view with every renderer setting from the brief set explicitly.
- A camera the player can orbit, zoom and pan freely, held inside hard limits,
  that never moves on its own.
- The light rig, including the gate hover light built at rest and left dark.
- One place where the view and the game's services can be wired together, chosen
  now so Changes 2–4 do not have to re-decide it.
- Limit arithmetic proven in tests, in the failing direction, without a browser.

**Non-Goals:**

- The grid, the gate, the portal, the robots, the service window, any panel, the
  roadmap bar, textures, models, or any glowing part. Each waits for its brief.
- Any game state on the page. Nothing in this change reads a round, an agent or
  an order; no service is called.
- Shadows, fog, sky, environment maps, post-processing, bloom.
- Touching the harness, `web/index.html` or `web/src/main.ts`'s behaviour.
- Changing the installed `three` version.

## Decisions

### The composition root is one file beside `main.ts`, not a directory

`eslint.config.mjs:92` makes **any** top-level `web/src/*.ts` file an `entry`,
and `eslint.config.mjs:37-41` lets an entry import all seven layers — the only
category that may see both `scene` and `services`. A new *directory* would fail
`boundaries/no-unknown-files` (`eslint.config.mjs:114`) until it is declared as
an element, and declaring one would mean inventing an eighth layer and its
policy.

So the real page's root is **`web/src/game-page.ts`**, a file beside `main.ts`.
It is the only module in this change that may later import `services`, and it
is where every subsequent game-page change wires the runtime in. This mirrors
what the harness already does: `web/src/dev/round-session.ts` is the single file
that touches `services`, and the page talks to it through a seam
(`web/src/dev/round-page.ts` is forbidden `services` outright by
`eslint.config.mjs:127-143`).

### The entry category is split, so the game page cannot reach the harness

`eslint.config.mjs:92` classifies every `web/src/*.ts` file as an `entry`, and
`entryPolicy` (`eslint.config.mjs:38-41`) grants an entry **all seven layers,
`dev` included**. That is right for `main.ts`, which is the only module allowed
to import the harness and only under `import.meta.env.DEV`
(`web/src/main.ts:10-14`). It would be wrong for `web/src/game-page.ts`:
`openspec/specs/dev-round-page/spec.md:25-27` requires that the game, the
services, the scene or the real interface cannot use the harness, and a second
entry would quietly be permitted to.

So the classification is split in two: `web/src/main.ts` keeps the policy that
includes `dev`, and every other top-level `web/src/*.ts` file gets the same
policy **without** `dev`. Ordering does the work — the `main.ts` pattern is
matched first. This is the behaviour `openspec/specs/shared-types/spec.md:82-86`
already asks for in the other direction: a new part of the browser is refused
until it is named, so nothing is permitted by being forgotten. Layering is not
spec'd in this repo on purpose (`openspec/config.yaml` points at
`eslint.config.mjs` as authoritative), so this is a lint change, and the spec
scenario it protects is already written.

### The scene's API carries no three types, because an entry may not import three

The three denial at `eslint.config.mjs:54-57` has **no `from` clause**; the
carve-out at `:58-61` names only `scene` and `assets`. An entry file is not
exempt — `web/src/game-page.ts` may not import `three` at all.

That is a useful constraint, not an obstacle: the scene must expose a handle
built from plain values. `createGameScene(container)` returns
`{ resize(), setHoverLight(on), cameraPose(), dispose() }`, where `cameraPose()`
yields plain `{ x, y, z }` numbers. No `Vector3`, no `Camera`, no `Object3D`
crosses the boundary. A later change can hand the scene a round's step as a
plain value and read a pose back without the root ever meeting three.

### Services are wired at the root, one way, and the scene never reaches for one

`scene` may import `game`, `assets` and `shared`, and **not** `services`
(`eslint.config.mjs:28`). So the direction is fixed by lint: the root reads a
service or a runtime and pushes plain values into the scene handle; the scene
never pulls. This change wires **no** service at all — there is nothing for the
scene to know yet — but the seam is built and the spec forbids the scene
reaching across it, so Change 2 has a place to connect rather than a decision to
make.

### A second HTML page, not another query marker on the first

`openspec/specs/dev-round-page/spec.md` requires the harness to stay plain
controls and plain text and never to imply a player-facing screen. The brief, by
contrast, requires `html`, `body` and the root element to carry margin 0,
height 100% and background #14171f, with a canvas fixed at inset 0. Applying
that to the shared document would redress the harness page, which is exactly
what `docs/handoff/game-page-plan.md` says must not happen.

So the game page is **`web/game.html`**, a sibling of `web/index.html`, loading
`/src/game-page.ts`, and reached at `/game.html` — a bare `/game` would need a
rewrite and does not get one. Vite's root is `web/`, so the dev server serves a
sibling HTML file with no configuration and on the same pinned origin, which
keeps `openspec/specs/server-runtime/spec.md:166` satisfied. The production
build does need `build.rollupOptions.input` in `web/vite.config.ts` naming
**both** pages: setting that key replaces Vite's single-entry default, so
omitting `index.html` would silently drop it and the harness's host page from
`dist`. That key is the only change to that file; `web/index.html`,
`web/src/main.ts` and the harness are untouched, and the two pages cannot
redress each other.

The four lines of page chrome live in a `<style>` block inside `web/game.html`
rather than in a stylesheet or in JavaScript: the background must be right
before the first paint, which a JS-applied background cannot promise, and
`web` still has no stylesheet. They are held honest by a source-text test, the
pattern `web/src/services/wallet.source.test.ts:1-16` already uses.

### three is 0.187.0, not the brief's 0.169, and nothing about the light rig changes

`web/package.json:17` pins `three@0.187.0` exactly (`@types/three` likewise) and
that is what is installed. The brief invites either version provided the
difference is reported, so the pin stays — downgrading a pinned dependency is
not this change's business.

Checked against the installed package, every value in the brief is implementable
verbatim and **no lighting difference exists**: `PointLight`'s `decay` still
defaults to 2 and its intensity is still candela
(`node_modules/three/src/lights/PointLight.js:29,80-85`), and
`useLegacyLights`/`physicallyCorrectLights` appear nowhere in the package — they
were removed in r165, before 0.169, so neither version rescales intensities.
`ColorManagement.enabled` is still `true`, `toneMappingExposure` still defaults
to 1.0, `shadowMap.enabled` still defaults to `false`, and
`ACESFilmicToneMapping` is unchanged. Two API notes, both about controls rather
than appearance:

- `OrbitControls`' `connect()` now requires an element argument, and passing
  `domElement` to the constructor auto-connects and calls `update()`
  (`node_modules/three/examples/jsm/controls/OrbitControls.js:96,457-463,495`).
  So the controls are constructed with the canvas and `connect()` is never
  called bare.
- `enableKeys` does not exist. "Keys off" is satisfied by not calling
  `listenToKeyEvents()`, which is the default (`OrbitControls.js:583`).

### The limits are plain arithmetic in their own module, so they can be tested

Nothing in this repo has ever tested a canvas; there is no WebGL under Vitest,
and `happy-dom` is opted into in exactly one file
(`web/src/dev/round-page.test.ts:5`). A renderer cannot be constructed in a
test, so anything only reachable through one is unprovable except by hand.

The brief's limits are arithmetic, so they move into
`web/src/scene/camera-limits.ts`, which imports **no three** and is pure:
the allowed polar angle for a target height and distance, the pan clamp, the
target-height clamp, the far plane, the pixel-ratio clamp, and the hover-light
ease step. Each is probed in the failing direction. What is left for the browser
is only what a browser can judge: that the view fills the window, that the
colours are right, and that pushing a control actually stops where the
arithmetic says.

### The height floor is recomputed every frame, not set once

The brief is explicit that a plain min/max polar angle is not enough, because
the floor depends on target height and distance. The camera's height is
`targetY + distance × cos(polar)`, so the greatest allowed polar angle is
`acos((floorY − targetY) / distance)`, capped at the brief's 115° and never
below 0°. `OrbitControls` reads `maxPolarAngle` fresh inside every `update()`
(`OrbitControls.js:751`), so assigning it each frame before `update()` is
enough; no patching of the control is needed.

### The hover light is built here and left dark

The brief puts the gate hover light in this change's rig at intensity 0, to be
switched on by the gate change. Building it now and leaving it at rest means
the gate change adds no light, only a caller — and the ease is testable today
even though nothing calls it. The spec says plainly that nothing in this change
turns it on by itself.

## Risks / Trade-offs

- **The renderer and the controls are only truly proven by hand.** No test can
  construct a WebGL context here. Mitigation: the arithmetic is pure and tested;
  the by-hand section is explicit about what each screenshot proves.
- **The framing cannot be fully checked yet.** The brief's own check says the
  pillar bases and the top-edge cut can only be compared once the gate exists.
  Until then the pose and target are checked numerically against
  `(34, 22, 86)` / `(0, 13, 14)`, distance ≈ 80.1 and polar ≈ 83.6°.
- **The reference screenshots were rendered through React Three Fiber and drei
  with software rendering**, so edges will differ slightly from a real GPU. They
  are compared for framing and colour, not pixel equality.
- **A second build input is a build-shape change.** `dev-round-page/spec.md:14`
  and `fake-services/spec.md:121` require the harness and the stand-ins to be
  absent from a production build, and that is checked by hand by searching
  `dist` — there is no script for it. With two pages there are now two bundles
  to search, so the by-hand section searches both for all three sentinels.
- **A full-window fixed canvas on the game page only.** Because the chrome lives
  in `web/game.html`, nothing can leak onto the harness page — at the cost of
  the two pages not sharing their chrome, which is the point.
- **Damping is frame-rate dependent** in `OrbitControls` by design
  (`OrbitControls.js:713-716`); `update()`'s `deltaTime` argument affects only
  auto-rotation, which is off. The brief asks for factor 0.05 and that is what
  is set, so the glide is three's, not ours.

## Open Questions

- None blocking. The grid, the gate, the portal, the robots, the service window
  and every panel each await their own brief; the roadmap bar's `E1`, its 24 px
  and its locked state are still undefined and stay unbuilt.
- The agents' starting look remains open in `openspec/config.yaml`, delegated to
  `docs/visual-spec/`, and is not touched here.
