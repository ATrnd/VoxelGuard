# game-scene Specification

## Purpose

The player-facing 3D view: one full-window renderer on a flat background, a
perspective camera the player orbits freely within hard limits, and a fixed
light rig. It carries no game state, no services and no interface panels — the
stage every later game-page change builds on.

## Requirements

### Requirement: Renderer and stage

The game page SHALL render one full-window 3D view on a solid #14171f
background, with the renderer settings in
`docs/visual-spec/01-scene-camera-lighting.md` set explicitly, and no fog, sky,
horizon, environment map, shadows or post-processing.

#### Scenario: First load

- **WHEN** the player opens the game page
- **THEN** the 3D view fills the window on a flat #14171f background with no
  scroll bars
- **AND** the camera is at the start pose, field of view 40°

#### Scenario: Unlit colours stay exact

- **WHEN** an unlit, non-tone-mapped colour is drawn
- **THEN** it reaches the screen unchanged, whatever the lights do

#### Scenario: Nothing is left to a library default

- **WHEN** the renderer is created
- **THEN** antialiasing, alpha, power preference, output colour space, tone
  mapping, exposure, shadow state and pixel ratio are each set from the brief
  rather than inherited

### Requirement: Lighting

The scene SHALL be lit by one white hemisphere light with a dark ground tone,
one white key light from the front-right and above, and one weak white rim light
from the back-left, with no shadows anywhere.

#### Scenario: Light rig present

- **WHEN** the scene is built
- **THEN** exactly these lights exist with the colours, intensities and
  positions in the brief, and none casts shadows

#### Scenario: Hover light eases

- **WHEN** the hover light is asked to turn on or off
- **THEN** its intensity eases between 0 and 2500 in about an eighth of a second

#### Scenario: Hover light starts dark

- **GIVEN** nothing in this change switches the hover light on
- **WHEN** the scene is built
- **THEN** the hover light exists at intensity 0 and nothing in the scene turns
  it on by itself

### Requirement: Free orbit camera

The player SHALL control the camera by orbiting, zooming and panning with mouse
or touch, with gentle damping, and the camera SHALL NOT move on its own at any
time.

#### Scenario: Orbit with the mouse

- **WHEN** the player drags with the left button, scrolls, or drags with the
  right button
- **THEN** the camera orbits around its focus point, zooms, or pans, and glides
  briefly to a stop after the input ends

#### Scenario: Nothing moves the camera but the player

- **WHEN** a round starts, agents arrive, an agent is selected or the round
  resets
- **THEN** the camera stays exactly where the player left it

#### Scenario: No pose in the address bar

- **WHEN** the game page is opened with any query string
- **THEN** the camera starts at the brief's pose, and no query parameter can
  place it anywhere else

### Requirement: Camera limits

The camera SHALL stay within the distance, angle, height-floor, pan and
target-height limits in the brief, stopping firmly at each limit without
bouncing.

#### Scenario: Zoom limits

- **WHEN** the player zooms past the closest or farthest distance
- **THEN** the camera stops at distance 20 or 400, easing into the stop

#### Scenario: Never below the floor

- **WHEN** the player orbits down toward the floor
- **THEN** the camera stops at height 1.0 and never goes below it, whatever the
  target height and distance

#### Scenario: The floor outranks the angle limit

- **GIVEN** a target height and distance for which 115° would put the camera
  under the floor
- **WHEN** the allowed polar angle is computed for that frame
- **THEN** it is the angle that lands the camera exactly on the floor, not 115°

#### Scenario: Pan limit

- **WHEN** the player pans far from the gate centre
- **THEN** the focus point stops 60 units from the centre, and the target height
  stays between 0 and 67.2

#### Scenario: Free spin

- **WHEN** the player orbits sideways
- **THEN** the camera can go all the way around with no sideways limit

### Requirement: Window resize

The 3D view SHALL always fill the window and keep its vertical field of view, so
resizing changes how much is visible on the sides, never the proportions of the
scene.

#### Scenario: Window resized

- **WHEN** the window is resized
- **THEN** the view fills the new size on the next frame, with no stretching,
  letterbox or scroll bars, and the camera pose does not change

#### Scenario: High-density screens

- **WHEN** the device pixel ratio is above 1.5
- **THEN** the scene renders at a pixel ratio of at most 1.5, and at least 1

#### Scenario: Low-density screens

- **WHEN** the device pixel ratio is below 1
- **THEN** the scene renders at a pixel ratio of 1

### Requirement: A page of its own

The game page SHALL be a separate page from the development harness, composed in
one place that may see both the view and the game's services, and the view SHALL
NOT be able to reach a service itself.

#### Scenario: The harness is not redressed

- **WHEN** the game page is opened
- **THEN** no harness control, log or plain-text panel is on it, and opening the
  harness page is unaffected

#### Scenario: The view cannot reach a service

- **WHEN** the scene layer is linted
- **THEN** it imports no service and no interface module, and nothing outside
  the scene and asset layers imports three

#### Scenario: The game page cannot reach the harness

- **GIVEN** the game page's composition root
- **WHEN** it tries to import the development harness
- **THEN** it is refused, and only the page that already mounts the harness may
  import it
