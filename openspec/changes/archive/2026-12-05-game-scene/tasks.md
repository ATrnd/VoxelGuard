# Tasks

**Every value below comes from `docs/visual-spec/01-scene-camera-lighting.md`.
Nothing visual is invented, and where the brief is silent the work stops rather
than guesses. The change spends nothing: no chain call, no payment, no API key.
Sections 1–4 end with `npm run check`; section 5 is by hand in a browser,
because a scene is a thing only a browser can judge.**

## 1. A page of its own, and where it is composed

- [x] 1.1 Split the entry category in `eslint.config.mjs` so `web/src/main.ts`
      keeps the policy that includes `dev` and every other top-level
      `web/src/*.ts` file gets the same policy without it, matching `main.ts`
      first. Verify in the failing direction: a temporary `import './dev/index'`
      in the new root fails lint with the boundaries error, and `main.ts`'s own
      dev import still passes.
- [x] 1.2 Add `web/game.html` beside `web/index.html`, loading
      `/src/game-page.ts`, with a `<style>` block carrying only the brief's page
      chrome — `html`, `body` and the root element at margin 0, height 100%,
      background #14171f — and a root element for the canvas. Verify
      `web/index.html` is byte-identical to before.
- [x] 1.3 Add the composition root `web/src/game-page.ts`: it finds the root
      element, calls the scene's entry point, subscribes the resize handler and
      nothing else. It imports no `three` (an entry may not) and no service
      (there is no game state to show yet). Verify lint passes and the file's
      imports are only `./scene/index`.
- [x] 1.4 Name both pages in `build.rollupOptions.input` in
      `web/vite.config.ts`. Verify in the failing direction that naming only
      `game.html` drops `index.html` from `dist`, then verify the two-entry
      build produces both `dist/index.html` and `dist/game.html`.
- [x] 1.5 Guard the page chrome with a source-text test over `web/game.html`,
      the pattern `web/src/services/wallet.source.test.ts:1-16` already uses:
      the four chrome values are present, there is no stylesheet link, and the
      script is `/src/game-page.ts`. Verify by removing one value and seeing the
      test fail.

## 2. The limits, as plain arithmetic that needs no browser

- [x] 2.1 Add `web/src/scene/camera-limits.ts`, importing no `three` so it runs
      under the plain node test environment. Give it the allowed maximum polar
      angle for a target height, a distance and the height floor —
      `acos((floorY − targetY) / distance)`, clamped into 0°…115°. Verify with
      the start pose (target y 13, distance ≈ 80.1) and in the failing
      direction: a case where 115° would put the camera under the floor returns
      the smaller angle, and a case where the floor cannot be reached returns
      115° and never more.
- [x] 2.2 Add the pan clamp — the focus point's x and z held within 60 units of
      the origin — and the target-height clamp, 0 to 67.2. Verify both at the
      limit, past it on each side, and that a clamped focus point keeps its
      direction rather than snapping to an axis.
- [x] 2.3 Add the far-plane rule, `max(1000, distance × 1.5)`, and the
      pixel-ratio clamp, 1 to 1.5. Verify the far plane at distances 20, 400 and
      1000, and the pixel ratio at 0.5, 1, 1.5 and 3.
- [x] 2.4 Add the hover-light ease step,
      `intensity += (target − intensity) × min(1, dt × 8)`. Verify it covers
      about half the gap in ≈ 90 ms of steps and about two thirds in the brief's
      ≈ 125 ms — an eighth of a second is the ease's time constant, not the
      moment it arrives — that a single frame of exactly 125 ms lands on the
      target and never past it however long the frame was, and that it eases
      back down to 0 the same way.
- [x] 2.5 Write the delta's `Camera limits` and `Window resize` requirements
      into `openspec/changes/game-scene/specs/game-scene/spec.md` as the tests'
      given/when/then, and confirm `openspec validate game-scene --strict`
      reports no warning on them.

## 3. The renderer, the stage and the camera

- [x] 3.1 Add `web/src/scene/game-scene.ts` with the renderer: antialias on,
      alpha on, power preference high-performance, output colour space sRGB with
      colour management on, ACES Filmic tone mapping, exposure 1.0, shadows off,
      pixel ratio from 2.3, continuous frame loop, canvas fixed at inset 0.
      Verify with a source-text test that each setting is set explicitly, since
      no test here can construct a WebGL context — and verify in the failing
      direction by deleting one line.
- [x] 3.2 Build the scene with background #14171f and no fog, and the
      perspective camera with field of view 40°, near 0.1, far from 2.3, and its
      final position `(34, 22, 86)` and target `(0, 13, 14)` set before the
      first frame. Verify the camera's own numbers in a test — a
      `PerspectiveCamera` needs no renderer — including that distance is ≈ 80.1
      and polar ≈ 83.6°.
- [x] 3.3 Add the orbit controls with every setting from the brief: damping on
      at 0.05, rotate, zoom and pan speeds 1, all three enabled, screen-space
      panning on, left rotate, middle zoom, right pan, one finger rotate and two
      fingers zoom and pan, no auto-rotate, no zoom-to-cursor, no azimuth limit,
      distance 20 to 400, polar 0° to 115°. Keys stay off by never calling
      `listenToKeyEvents`, and the controls are constructed with the canvas so
      `connect()` is never called bare. Verify by source-text test plus a
      failing-direction check that the three-free handle exposes no control
      object.
- [x] 3.4 Apply the per-frame limits before each `update()`: the recomputed
      maximum polar angle from 2.1, the pan clamp and target-height clamp from
      2.2 snapping back with the camera sliding along with the target, and the
      far plane from 2.3. Verify the frame step is a named, exported function
      taking plain numbers so it is tested without a renderer.
- [x] 3.5 Give the scene its handle — resize, hover light, camera pose as plain
      `{ x, y, z }` numbers, and dispose — and replace the stub
      `describeScene()` in `web/src/scene/index.ts`, updating `web/src/main.ts`
      if it still refers to it. Verify no `three` type appears in the handle's
      published shape, that resize updates size and aspect while leaving the
      pose untouched, and that dispose drops the controls and the renderer.

## 4. The light rig

- [x] 4.1 Add `web/src/scene/light-rig.ts`: hemisphere fill, sky #ffffff, ground
      #20222a, intensity 0.7, up +y; key directional #ffffff at 1.0 from
      `(8, 16, 10)` aimed at the origin; rim directional #ffffff at 0.35 from
      `(-10, 6, -6)` aimed at the origin. Verify in a test — lights need no
      renderer — that exactly these three exist with these colours, intensities
      and positions, and that none is attached to the camera.
- [x] 4.2 Add the gate hover light: point light #c8ffe0, intensity 0, distance
      140, decay 2, at `(0, 30.2, 10)`, with the ease from 2.4 driving it
      between 0 and 2500. Verify it is built at 0, that nothing in this change
      calls the switch, and that asking for on and then off returns it to 0.
- [x] 4.3 Verify no shadows anywhere, in the failing direction: every light's
      shadow flag is off, the renderer's shadow map is off, and a test fails if
      any light in the rig is given `castShadow`.

## 5. By hand in a browser — spends nothing

- [x] 5.1 At a 1440 × 900 window, open `/game.html` and compare with
      `docs/visual-spec/img/01-first-load.png`: #14171f in every corner, no
      scroll bars, no stretching. Read the camera's pose and target off the page
      and confirm `(34, 22, 86)` and `(0, 13, 14)` numerically, since the gate
      the framing is judged against does not exist yet.
- [x] 5.2 Push the camera to each limit it can reach before the gate exists and
      confirm each is a hard stop with no bounce: closest 20 and farthest 400,
      the height floor holding at camera y 1.0 whatever the target height and
      distance, straight down at polar 0°, and the focus point stopping at the
      pan circle. The views themselves cannot be compared against
      `02-limit-closest.png` to `07-limit-pan-edge.png` with nothing in frame,
      and the look-up limit at 115° needs a focus point high relative to the
      distance; both are owed with the gate's change and recorded in
      `docs/handoff/obligations.md`.
- [x] 5.3 **The resize check was not made, and is written down as owed rather
      than claimed.** Confirming that the view keeps its vertical field of view
      — the sides showing more or less while the proportions never change —
      needs something in frame with proportions, and the scene is empty until
      the gate exists. The same goes for holding a high-density screen at a
      pixel ratio of 1.5. So the work done here is the recording: both are
      entered in `docs/handoff/obligations.md` under the scene's deferred
      by-hand checks, and named in `docs/handoff/status.md` as not settled.
      **Nobody has resized this page and watched what happened.**
- [x] 5.4 Confirm the harness is untouched: `/?dev-round` still mounts it, the
      ordinary page still looks as it did, and the game page carries no harness
      control, log or plain-text panel. Then build and search **both** bundles
      for `VG_DEV_ONLY_SENTINEL_4f1c9a`, `VG_DEV_ROUND_PAGE_ONLY_3c7d04` and
      `VG_FAKE_SERVICES_ONLY_7b2e51`, which `dev-round-page` and
      `fake-services` require to be absent and which no script checks.
- [x] 5.5 Record the by-hand result in `docs/handoff/status.md` and note in
      `docs/handoff/game-page-plan.md` that Change 1's scene half is done and
      its roadmap half still waits for a brief.

## Verification evidence

**Task 1.1 — the entry split, probed both ways.** With a temporary
`import './dev/index'` at the top of `web/src/game-page.ts`, eslint refused it:
`1:8 error There is no policy allowing dependencies from file of category
"entry" to elements of type "dev"  boundaries/dependencies`. In the same run
`web/src/main.ts`, which imports `dev` for real, passed with exit 0 — so the
ordered patterns do pick `main.ts` out, and the harness is now unreachable from
any entry but the one that hosts it.

**Task 1.4 — the two-entry build, probed both ways.** Naming both pages built
`dist/index.html` and `dist/game.html`. With `main` removed from
`build.rollupOptions.input`, the same build produced `dist/game.html` alone:
`index.html` and with it the harness's host page vanished without a word, which
is the silence the two-entry config exists to prevent. The game page's chunk is
556 kB before gzip (138 kB after) — that is three, and the first time anything
in `web` has shipped it.

**Task 5.4's searchable half — the dev sentinels are absent from both
bundles.** Over all five files of a production build:
`VG_DEV_ONLY_SENTINEL_4f1c9a` 0, `VG_DEV_ROUND_PAGE_ONLY_3c7d04` 0,
`VG_FAKE_SERVICES_ONLY_7b2e51` 0 — which `openspec/specs/dev-round-page/spec.md:14`
and `openspec/specs/fake-services/spec.md:121` require and no script checks.
`WebGLRenderer` is present in the game chunk, so the search was looking at a
bundle that really has the scene in it. The rest of 5.4 is by hand.

**Task 2.4 — one claim in this plan was wrong and the test says so.** The ease
does not land within a sliver of 2500 after 125 ms; an eighth of a second is
its time constant, so 125 ms covers about two thirds of the gap, 375 ms gets
within a few percent, and a single frame of exactly 125 ms lands on the target
because `min(1, dt × 8)` reaches 1 there. The task above now says that.

**Section 5 — by hand, 2026-12-05, on `/game.html` at the start pose. Passed,
and it found one thing.** Flat #14171f with no scroll bars and no error from
our own code — the yellow warnings are the wallet extension. The start pose
read `camera (34.0, 22.0, 86.0) target (0.0, 13.0, 14.0) distance 80.1 polar
83.6°`, exactly the brief's numbers. Zoom stopped at 400.0 and at 20.0 with no
bounce. The height floor held at camera y 1.0 — polar 89.9° with the focus
point on the floor at distance 400, which is the floor binding rather than the
115° cap. Straight down reached polar 0.0°. Panning stopped about 60 units
from the centre. `?dev-round` still mounted the harness and `/` was unchanged.
Five checks could not be made with nothing in frame and are owed with the
gate's change: framing against `01-first-load.png`, light direction, glow
colours, the look-up limit at 115°, and resize. The brief defers the first
three itself.

**The finding, and what it turned out to be.** During right-drag pans the
logged focus point reached y 67.5 and 67.3 against a limit of 67.2, y −0.1
against 0, and a pan radius of about 60.1 against 60. It was not the log
printing early: `controls.update()` is what applies the player's pan, and the
clamp ran *before* it, so every frame ended — and rendered, and reported —
from outside the limit and was pulled back one frame later. The frame is now
`runCameraFrame`, a named function over a small port: the angle limit is set
before the controls' step, because they clamp the polar angle inside it and
read the limit fresh each time, and the focus point is pulled back after it,
because that is when the pan has landed. Seven tests cover it, including the
call order itself and all three observed overshoots as cases. **The corrected
numbers have not been watched in a browser**; that is a glance during the next
by-hand round and is recorded in `docs/handoff/obligations.md`.

## Workflow follow-up

- Stop after each section: report, `npm run check`, commit, push, and wait for
  the go-ahead before the next one.
- Archive the change once `npm run check` passes and section 5 is recorded.
- Verify the archived result and that `openspec/specs/game-scene/spec.md`
  carries the delta.
