# 01 · Scene, camera and lighting — build brief

Status: approved 2026-12-05. This brief is the source for the `game-scene` change.
Values measured from three 0.169.0, rendered through React Three Fiber and drei.
This codebase is vanilla TypeScript with three, so every value the prototype got from a library default is written
out below and must be set explicitly. Reference screenshots are in `docs/visual-spec/img/` (1440 × 900).

Units: one scene unit = 6.25 voxels (voxel size 0.16). The gate is 67.2 units tall (420 voxels).

## Scope of this change

In: the renderer, the scene background, the camera, the orbit controls with their limits, and the light rig.
Not in this change (each comes with its own spec later): the grid floor, the torii gate, the portal wall, the robots,
the service window, and all interface panels. Until the gate exists, the scene is the background colour and the
lights; the camera, its limits and the framing are still built and tested now.

## Decisions (final)

1. Start pose: camera (0, 17.5, 123) looking at (0, 32, 8.5), vertical field of view 40°. **Changed 2026-12-05**,
   once the gate was standing and could be seen at the original three-quarter pose of (34, 22, 86) → (0, 13, 14):
   front-on, the gate reads as a gate and the opening reads as a way through, which is what a player has to
   understand before anything else on the page means anything. Reasoning in `docs/handoff/decisions.md`. **Every
   screenshot this brief ships was captured at the original pose** — see the note under "How to check the rebuild".
2. The camera never moves on its own: not at round start, not when agents arrive, not on selection or reset.
3. No fog, sky, horizon line, environment map, textures, models, shadows, bloom or other post-processing.
4. Glowing parts (added in later changes) use flat unlit colours that skip tone mapping; the renderer must allow this.
5. Gate hover light: strength 2500 (candela). Built here as part of the rig, switched on by the gate change.
6. No resize-adaptive framing: the view fills the window and keeps its vertical field of view, nothing else.
7. No camera pose in the address bar (the prototype's `&cam=` was a dev tool).
8. Portal colour per verdict and a scanline draw-in are not part of this work.

## Values

### Renderer (set every one explicitly)

| Setting             | Value                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| three               | 0.169 (use this version, or report the installed one and any lighting difference)                                  |
| Antialias           | on                                                                                                                 |
| Alpha               | on; page and canvas background #14171f                                                                             |
| Power preference    | high-performance                                                                                                   |
| Output colour space | sRGB, colour management on                                                                                         |
| Tone mapping        | ACES Filmic                                                                                                        |
| Exposure            | 1.0                                                                                                                |
| Shadows             | off; nothing casts or receives shadows                                                                             |
| Pixel ratio         | device pixel ratio clamped to 1–1.5                                                                                |
| Frame loop          | continuous                                                                                                         |
| Canvas              | fills the window (fixed, inset 0, no overflow); html, body and root have margin 0, height 100%, background #14171f |
| Resize              | on window resize, update renderer size and camera aspect on the next frame; keep the vertical fov; no letterbox    |

### Scene

| Setting    | Value         |
| ---------- | ------------- |
| Background | solid #14171f |
| Fog        | none          |

### Camera

| Setting                      | Value                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------- |
| Type                         | perspective                                                                  |
| Vertical field of view       | 40°                                                                          |
| Near / far                   | 0.1 / 1000 (far grows to max(1000, distance × 1.5) if the camera is far out) |
| Position                     | (0, 17.5, 123)                                                               |
| Target                       | (0, 32, 8.5)                                                                 |
| Start distance / polar angle | ≈ 115.4 / ≈ 97.2° (square on, azimuth 0, looking slightly up)                |
| Up / zoom                    | (0, 1, 0) / 1                                                                |

Create the camera and the controls with the final pose and target from the first frame, so no frame looks at the
wrong point.

### Orbit controls and limits

Use three's OrbitControls (examples/jsm), set explicitly:

| Setting                     | Value                                                                                                                                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Damping                     | on, factor 0.05                                                                                                                                                                                 |
| Rotate / zoom / pan speed   | 1 / 1 / 1                                                                                                                                                                                       |
| Rotate, zoom, pan           | all on; screen-space panning on                                                                                                                                                                 |
| Mouse                       | left rotate, middle zoom, right pan                                                                                                                                                             |
| Touch                       | one finger rotate, two fingers zoom and pan                                                                                                                                                     |
| Keys                        | off                                                                                                                                                                                             |
| Auto-rotate, zoom to cursor | off                                                                                                                                                                                             |
| Azimuth                     | unlimited (full 360°)                                                                                                                                                                           |
| Distance                    | 20 to 400                                                                                                                                                                                       |
| Polar angle                 | 0° (straight down) to 115° (looking up), further limited by the height floor                                                                                                                    |
| Height floor                | camera y ≥ 1.0; recompute the allowed polar angle every frame from target height and distance                                                                                                   |
| Pan                         | target x, z kept within 60 units of the gate centre (origin)                                                                                                                                    |
| Target height               | 0 to 67.2                                                                                                                                                                                       |
| At a limit                  | hard stop, no bounce; distance and polar limits ease in through damping; pan and target-height limits snap back every frame, with the camera sliding along with the target rather than rotating |

A plain min/max polar angle is not enough: the height floor depends on target height and distance.

### Lights (none casts shadows; none is attached to the camera)

| Light      | Type        | Colour                      | Intensity                                                                                                   | Position → target                    |
| ---------- | ----------- | --------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Fill       | hemisphere  | sky #ffffff, ground #20222a | 0.7                                                                                                         | up = +y                              |
| Key        | directional | #ffffff                     | 1.0                                                                                                         | (8, 16, 10) → origin                 |
| Rim        | directional | #ffffff                     | 0.35                                                                                                        | (-10, 6, -6) → origin                |
| Gate hover | point       | #c8ffe0                     | 0 at rest, eases to 2500 and back (≈ 125 ms each way: `intensity += (target − intensity) × min(1, dt × 8)`) | (0, 30.2, 10); distance 140, decay 2 |

Lighting is physically based (three 0.169): the point light is in candela with decay 2.
Lit surfaces added later use standard material, roughness 0.75, metalness 0, flat shading.

## Requirements (capability: game-scene)

### Requirement: Renderer and stage

The game page SHALL render one full-window 3D view on a solid #14171f background, with the renderer settings above and
no fog, sky, horizon, environment map, shadows or post-processing.

#### Scenario: First load

- WHEN the player opens the game page
- THEN the 3D view fills the window on a flat #14171f background with no scroll bars
- AND the camera is at the start pose, field of view 40°
- AND that pose is square on to the gate, looking slightly up at it, so the gate is seen from the front and not at
  an angle

#### Scenario: Unlit colours stay exact

- WHEN an unlit, non-tone-mapped colour is drawn
- THEN it reaches the screen unchanged, whatever the lights do

### Requirement: Lighting

The scene SHALL be lit by one white hemisphere light with a dark ground tone, one white key light from the front-right
and above, and one weak white rim light from the back-left, with no shadows anywhere.

#### Scenario: Light rig present

- WHEN the scene is built
- THEN exactly these lights exist with the colours, intensities and positions above, and none casts shadows

#### Scenario: Hover light eases

- WHEN the hover light is asked to turn on or off
- THEN its intensity eases between 0 and 2500 in about an eighth of a second

### Requirement: Free orbit camera

The player SHALL control the camera by orbiting, zooming and panning with mouse or touch, with gentle damping, and the
camera SHALL NOT move on its own at any time.

#### Scenario: Orbit with the mouse

- WHEN the player drags with the left button, scrolls, or drags with the right button
- THEN the camera orbits around its focus point, zooms, or pans, and glides briefly to a stop after the input ends

#### Scenario: Nothing moves the camera but the player

- WHEN a round starts, agents arrive, an agent is selected or the round resets
- THEN the camera stays exactly where the player left it

### Requirement: Camera limits

The camera SHALL stay within the distance, angle, height-floor, pan and target-height limits above, stopping firmly at
each limit without bouncing.

#### Scenario: Zoom limits

- WHEN the player zooms past the closest or farthest distance
- THEN the camera stops at distance 20 or 400, easing into the stop

#### Scenario: Never below the floor

- WHEN the player orbits down toward the floor
- THEN the camera stops at height 1.0 and never goes below it, whatever the target height and distance

#### Scenario: Pan limit

- WHEN the player pans far from the gate centre
- THEN the focus point stops 60 units from the centre, and the target height stays between 0 and 67.2

#### Scenario: Free spin

- WHEN the player orbits sideways
- THEN the camera can go all the way around with no sideways limit

### Requirement: Window resize

The 3D view SHALL always fill the window and keep its vertical field of view, so resizing changes how much is visible
on the sides, never the proportions of the scene.

#### Scenario: Window resized

- WHEN the window is resized
- THEN the view fills the new size on the next frame, with no stretching, letterbox or scroll bars, and the camera pose
  does not change

#### Scenario: High-density screens

- WHEN the device pixel ratio is above 1.5
- THEN the scene renders at a pixel ratio of at most 1.5, and at least 1

## How to check the rebuild

At a 1440 × 900 window, start pose, compare with the screenshots in `docs/visual-spec/img/`:

**Every screenshot here was captured at the original start pose, (34, 22, 86) → (0, 13, 14), which decision 1
replaced on 2026-12-05.** They remain the evidence for everything that does not depend on where the camera is —
the background, the limits, the light direction, the glow colours — and they are **not** a picture of the opening
frame any more. Nobody can re-capture them from this repo, so they are labelled rather than replaced.

1. Background: #14171f in every corner, no scroll bars.
2. Framing: the gate is seen square on, both pillars standing on the grid with a line through each pillar's centre,
   the whole beam in frame above them, and the portal filling the opening. `01-first-load.png` shows the original
   pose, where the beam was cut by the top edge.
3. Limits: pushed to each limit, the camera stops at the same views as `02-limit-closest.png` to
   `07-limit-pan-edge.png`; it can never go below the floor or past the pan circle.
4. Light direction (once the gate exists): front and right faces brightest, left faces darker, undersides darkest,
   no shadows.
5. Glow colours (once glowing parts exist): same green, no bloom halo.

Screenshots: `01-first-load`, `02-limit-closest`, `03-limit-farthest`, `04-limit-lowest`, `05-limit-top-down`,
`06-limit-look-up`, `07-limit-pan-edge` (all .png, 1440 × 900, software rendering, so edges and the portal's moving
pattern may differ slightly).
