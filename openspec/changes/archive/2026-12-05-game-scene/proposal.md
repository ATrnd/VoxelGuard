# Proposal

## Why

There is no player-facing screen. A whole round has been played, paid for and
delivered, but only through a development harness of plain controls and plain
text, which `openspec/specs/dev-round-page/spec.md:266-269` requires to stay
that way and never to imply a player-facing screen. `web/src/scene/` has been a
stub since the repo began, `three` is installed but imported nowhere in
`web/src`, and there is no `<canvas>`.

`openspec/config.yaml` forbids inventing UI layout or visuals, so the scene
could not be built until something specified it. On 2026-12-05
`docs/visual-spec/01-scene-camera-lighting.md` landed and was approved. It gives
the renderer settings, the background, the camera's start pose and field of
view, every orbit limit, the light rig, and seven 1440 × 900 reference
screenshots. Nothing below is guessed: every value comes from that brief, and
the brief's own Requirements section is this change's spec delta.

This is the scene half of Change 1 in `docs/handoff/game-page-plan.md`. The
other half, the roadmap bar, stays unbuilt: its `E1`, its 24 px and its locked
state are carried in that plan as given and no brief defines them yet.

## What Changes

- A player-facing page of its own, `web/game.html` → `web/src/game-page.ts`,
  separate from `web/index.html` and the `?dev-round` harness, which are
  untouched. The production build gains it as a second input.
- `web/src/scene/` stops being a stub: a full-window WebGL renderer on a solid
  #14171f background, with antialiasing, alpha, power preference, output colour
  space, ACES Filmic tone mapping, exposure, shadow state and pixel-ratio clamp
  each set explicitly rather than inherited from a library default.
- A perspective camera at `(34, 22, 86)` looking at `(0, 13, 14)`, vertical
  field of view 40°, built with its final pose on the first frame.
- Orbit controls with every setting from the brief, held inside hard limits:
  distance 20–400, polar 0°–115°, a camera-height floor of 1.0 recomputed every
  frame from target height and distance, the focus point within 60 units of the
  origin, and target height 0–67.2. No azimuth limit.
- The light rig: hemisphere fill, key, rim, and the gate hover light built at
  intensity 0 with its ≈125 ms ease, left for the gate change to switch on.
- Resize that keeps the vertical field of view and never letterboxes.
- The composition root where the view and the game's services will be wired
  together, settled now and left empty of services, because this change has no
  game state to show.
- `eslint.config.mjs`: the entry category splits, so a second top-level entry
  cannot import the development harness.

### Deliberately not done

- The grid floor, the torii gate, the portal wall, the robots and the service
  window. The brief puts each out of scope with its own brief to come. Until the
  gate exists a player sees the background and the lights, which is what the
  brief says to expect.
- Every interface panel, including the roadmap bar — no brief defines them.
- Fog, sky, horizon, environment map, textures, shadows, bloom, post-processing,
  portal colour per verdict, the scanline draw-in.
- A camera pose in the address bar. The prototype's `&cam=` was a dev tool and
  the brief rules it out.
- Any camera movement the player did not ask for, at any point in a round.
- Changing the installed `three` version. It is pinned at 0.187.0
  (`web/package.json:17`), the brief invites either version provided the
  difference is reported, and the difference is reported in `design.md`: there
  is none for the light rig.

### Recorded assumptions

- Values were measured from three 0.169.0 through React Three Fiber and drei.
  Checked against the installed 0.187.0, every one is implementable verbatim and
  no lighting difference exists. Two controls-API notes are in `design.md`.
- The screenshots were rendered with software rendering, so edges and the
  portal's moving pattern may differ slightly. They are compared for framing and
  colour, not pixel equality.
- The framing check against `01-first-load.png` cannot be completed until the
  gate exists; the brief says so itself. Until then the pose and target are
  checked numerically.
- `docs/handoff/game-page-plan.md` says `three@0.187.0` is installed and never
  imported, and that there is no stylesheet in `web` on purpose. Both still
  hold; the brief's page chrome goes in the new page's own `<style>` block, so
  `web` still has no stylesheet and the harness page keeps its own look.

### Open decisions, left open

- The agents' starting look stays open in `openspec/config.yaml`, delegated to
  `docs/visual-spec/`. Nothing here touches it: this change draws no agent.
- How the villain's credentials are broken is untouched.

## Capabilities

### New Capabilities

- `game-scene`: the player-facing 3D view — the renderer and stage, the light
  rig, the free orbit camera, its limits, resize behaviour, and the page's way
  in and composition root.

### Modified Capabilities

- None. Layering is enforced by `eslint.config.mjs` and deliberately not spec'd
  (`openspec/config.yaml`), and the harness's own requirements are satisfied
  rather than changed: the game page is a separate page, the harness is not
  redressed, and tightening the entry category keeps
  `openspec/specs/dev-round-page/spec.md:25-27` true for a second entry.

## Impact

- **New**: `web/game.html`, `web/src/game-page.ts`, `web/src/scene/game-scene.ts`,
  `web/src/scene/camera-limits.ts`, `web/src/scene/light-rig.ts`, and their
  tests.
- **Changed**: `web/src/scene/index.ts` (the stub's `describeScene` gives way to
  the real exports), `web/vite.config.ts` (two build inputs),
  `eslint.config.mjs` (entry category split), `web/src/main.ts` only if the
  stub's export it uses moves.
- **Untouched**: `web/index.html`, the harness, every service, every game
  module, the server, the agent.
- **Spends nothing.** No chain call, no payment, no API key. The by-hand step is
  a browser at 1440 × 900.
- **Two bundles to search by hand** for the dev sentinels now, not one.
