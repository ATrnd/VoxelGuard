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
- **AND** that pose is square on to the gate, looking slightly up at it, so the
  gate is seen from the front and not at an angle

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

- **WHEN** the scene is built
- **THEN** the hover light exists at intensity 0
- **AND** the only thing that ever asks for it is the pointer resting on a free
  gate, so it never comes on by itself, on a timer, or because a round changed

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

The game page SHALL be what the root URL opens, and SHALL be a separate page
from the development harness, composed in one place that may see both the view
and the game's services, and the view SHALL NOT be able to reach a service
itself.

#### Scenario: The root URL

- **WHEN** the web app's root URL is opened, with nothing after it
- **THEN** the game page is what appears, with no filename to type and no
  redirect on the way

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

### Requirement: Grid floor

The stage floor SHALL be a flat square grid of thin, softly glowing #3ee07a
lines on the dark background, centred on the gate, with lines through both
pillar centres and the cell size, line width, halo and brightness in
`docs/visual-spec/02-grid.md`.

#### Scenario: Start pose

- **WHEN** the game page opens at the start pose
- **THEN** the floor shows evenly spaced green lines in two directions, dim
  enough that objects on it stand out
- **AND** lines near the centre are brighter than those further out, because of
  the glow pool
- **AND** `02-grid-start.png` shows this, but at the previous start pose: it is
  evidence of the grid's spacing, brightness and fade, and not of the opening
  frame

#### Scenario: Lines at a distance

- **WHEN** lines are far from the camera or seen at a grazing angle
- **THEN** they stay at least one pixel wide with soft edges, and where cells
  become smaller than a pixel the grid turns into an even faint haze, with no
  flicker or moiré

#### Scenario: Close up

- **WHEN** the camera is close to the floor
- **THEN** each line has a fixed width on the floor, so it grows on screen as
  the camera approaches, with a soft glow on both sides, as in
  `02-grid-closeup.png`

#### Scenario: Lines where the pillars will stand

- **WHEN** the grid is drawn
- **THEN** a line runs through the origin and through x and z of ± 142 voxels,
  the pillar-centre offset, because the cell size is a third of it

### Requirement: Soft wavy fade into the background

The grid SHALL fade out smoothly into the background along a slightly wavy edge
around the centre, with no horizon line, sky or hard border.

#### Scenario: Seen from far away

- **WHEN** the camera is far enough to see the whole floor
- **THEN** the grid is a dim disc with a gently uneven rim fading to nothing, as
  in `02-grid-far.png` and `02-grid-top-down.png`, and the flat background
  continues past it

#### Scenario: Looking toward the distance

- **WHEN** the camera looks across the floor at a low angle
- **THEN** the lines fade out before the floor area ends, and no horizon line or
  band is visible

#### Scenario: Past the edge

- **WHEN** a point on the floor lies beyond the wavy radius
- **THEN** nothing is drawn there at all, rather than something faint

### Requirement: Exact grid colour under any lighting

The grid's colour SHALL be exactly #3ee07a scaled by its intensity, unaffected
by scene lights, the hover light, tone mapping or the portal's colour.

#### Scenario: Hover light

- **WHEN** the hover light fades in
- **THEN** the grid lines do not change

#### Scenario: Round running

- **WHEN** a round starts
- **THEN** the grid stays green everywhere, except where it is seen through the
  portal wall

#### Scenario: Added in screen space

- **GIVEN** the grid is blended additively onto the framebuffer
- **WHEN** its colour is computed
- **THEN** the colour reaches the output colour space before it is scaled by
  intensity, so the screen receives the hex value exactly, scaled — adding in
  linear space would come out brighter and is wrong

### Requirement: Grid is static and stays behind the stage

The grid SHALL NOT animate or react to game events, and SHALL never draw over
objects standing on the floor.

#### Scenario: Nothing moves

- **WHEN** time passes, agents arrive or leave, or an agent is selected
- **THEN** the grid, its glow pool and its wavy edge stay exactly the same

#### Scenario: Objects on the floor

- **WHEN** an object stands on the floor
- **THEN** it hides the grid lines behind it, and the grid never draws over it

### Requirement: The grid's numbers are pinned without a browser

The grid's arithmetic SHALL live in a module that imports no three and is read
by both the tests and the shader, so that the numbers proven in a test are the
numbers the screen uses.

#### Scenario: One source for every constant

- **WHEN** the shader is built
- **THEN** every value in it comes from that module, and no number in it is
  written down twice

#### Scenario: The headline intensity

- **GIVEN** a point at the centre of a line at the origin
- **WHEN** its intensity is computed
- **THEN** it is 0.3375 — brightness 0.25 times one plus the halo's 0.35 — and
  the screen colour over #14171f is about #296348

#### Scenario: Proven in the failing direction

- **WHEN** the line, halo, glow-pool and fade arithmetic is tested
- **THEN** each is probed where it should give nothing as well as where it
  should give its peak, with no browser involved

### Requirement: Torii gate

The stage SHALL show one voxel torii gate centred on the floor, built from the
233 boxes, sizes and colours in `docs/visual-spec/data/03-torii-boxes.json`,
flat shaded with no shadows.

#### Scenario: Start pose

- **WHEN** the game page opens at the start pose
- **THEN** the gate is seen square on, both pillars stand on the grid with a
  grid line through each pillar's centre, the whole beam is in frame above
  them, and the green portal fills the opening
- **AND** `03-gate-start.png` and `01-first-load.png` show the previous start
  pose, where the beam was cut by the top edge: they are evidence of the gate's
  parts and colours, and not of the opening frame

#### Scenario: Seen from the front and side

- **WHEN** the camera looks at the gate from the front or the side
- **THEN** the silhouette, parts and colours match `03-gate-front.png` and
  `03-gate-side.png`, including the taller antenna on the +x side and the
  machinery block at the back

#### Scenario: Built from the data, not from a generator

- **GIVEN** the shape's source of truth is the data file in the visual spec
- **WHEN** the gate is built
- **THEN** it is read from a copy of that file held where the game may import
  it, and that copy is byte-for-byte identical to the source

#### Scenario: Two draw calls

- **WHEN** the gate is in the scene
- **THEN** its 225 lit boxes and 8 light boxes are drawn as two instanced
  meshes over one unit cube, with the colour carried per instance

### Requirement: Glowing parts keep their exact colour

The pillar lights and the portal wall SHALL show their specified colours
exactly, unaffected by scene lights, the hover light or tone mapping.

#### Scenario: Pillar lights under any light

- **WHEN** the hover light is on, or the gate is seen from any angle
- **THEN** every pillar light pixel is exactly #3ee07a, while the white pillar
  around it brightens or darkens

#### Scenario: The lit material tints nothing

- **GIVEN** a per-instance colour is multiplied by the material's own colour
- **WHEN** the lit boxes are built
- **THEN** the material's colour is pure white, so each box shows the hex the
  data gives it and not a shade of something else

### Requirement: Portal colour per state

The portal wall SHALL glow #f5b041 while a round is running and #3ee07a whenever one is not,
switching instantly — so a gate that is busy for some other reason, such as the service window
standing open, keeps its green portal.

#### Scenario: Round starts and ends

- **WHEN** the gate's state changes from free to round running, or back
- **THEN** the portal colour changes on the next frame, with no fade

#### Scenario: The state arrives as a plain value

- **WHEN** the page tells the scene which state the gate is in
- **THEN** it passes a plain value through the scene's handle, and no type from
  the rendering library crosses that boundary

#### Scenario: Busy without a round

- **WHEN** the gate is busy because the service window is open, and no round has started
- **THEN** the portal stays #3ee07a, and only a round ever turns it amber

### Requirement: Flowing portal light

The portal SHALL show slow vertical folds of light drifting sideways in two
layers, faint upward streaks and a bright rim along both pillars and the beam,
brighter toward the top, always moving and never pulsing or flashing.

#### Scenario: Watching the portal

- **WHEN** the player watches the free gate for 15 seconds
- **THEN** the folds drift smoothly and continuously, the rim stays steady, and
  the floor and the back of the gate stay visible through the wall

#### Scenario: Running for an hour

- **GIVEN** the portal's time would lose precision if it grew without bound
- **WHEN** the page has been open long enough for it to wrap
- **THEN** the time returns to zero every 3600 seconds, and the only effect is
  one jump an hour

### Requirement: Gate hover

While the gate is free, pointing at any part of it that nothing else stands in
front of SHALL show a pointer cursor and fade in the hover light; leaving it, or
the gate becoming busy for any reason, SHALL fade the light out and restore the
default cursor.

#### Scenario: Hover on a free gate

- **WHEN** the pointer moves onto a pillar, beam or the opening while the gate
  is free
- **THEN** the cursor becomes a pointer and the gate's faces brighten within
  about 0.4 seconds, as in `03-gate-hover.png`, while the pillar lights, portal
  and grid keep their colours

#### Scenario: Hover off

- **WHEN** the pointer leaves the gate
- **THEN** the cursor returns to the default and the light fades out within
  about 0.4 seconds

#### Scenario: Gate becomes busy under the pointer

- **WHEN** the gate changes to round running while the pointer rests on it
- **THEN** the hover light fades out and the cursor returns to the default
  without the pointer moving

#### Scenario: The service window opens under the pointer

- **WHEN** the service window opens while the pointer rests on the gate
- **THEN** the hover light fades out and the cursor returns to the default without the pointer
  moving, exactly as it does for a round, and closing the window makes the gate hoverable again

#### Scenario: The whole gate is the target

- **WHEN** the pointer is over any part of the gate, not only the opening
- **THEN** it counts as hovering, tested against a box that is never drawn
  rather than against an invisible mesh

#### Scenario: Something stands in front of the gate

- **WHEN** the pointer is over a part of the gate's box that an agent's robot,
  flame or marker is drawn in front of
- **THEN** the gate does not count as hovered and its hover light stays out,
  while the thing in front takes the pointer

### Requirement: Gate click

A click on the free gate SHALL be reported as "gate clicked", unless something
the player can select is drawn in front of the gate where the click landed, in
which case that thing SHALL be reported instead; a drag SHALL orbit the camera
instead.

#### Scenario: Click on a free gate

- **WHEN** the player presses and releases on the gate moving less than 6 CSS
  pixels while it is free
- **THEN** "gate clicked" is reported once

#### Scenario: Drag across the gate

- **WHEN** the player drags across the gate
- **THEN** the camera orbits and no click is reported

#### Scenario: Click during a round

- **WHEN** the player clicks the gate while a round is running
- **THEN** no "gate clicked" is reported

#### Scenario: The same on a dense screen

- **GIVEN** the threshold is measured in CSS pixels and not device pixels
- **WHEN** the player clicks on a high-density screen
- **THEN** the same hand movement counts as a click as it would on any other
  screen

#### Scenario: Click on something in front of the gate

- **WHEN** the player clicks where a selectable thing, such as an agent's
  robot, is drawn over the gate
- **THEN** that thing is reported and no "gate clicked" is reported, so the
  service window does not open

### Requirement: The gate's numbers are pinned without a browser

The gate's and the portal's arithmetic SHALL live in a module that imports no
three and is read by both the tests and the shader, reusing the grid's cell
size and the scene's voxel size rather than declaring them again.

#### Scenario: The data is what the brief says

- **WHEN** the box data is read
- **THEN** it holds 233 boxes — 225 lit and 8 lights — over 12 materials with
  the brief's count for each, a bounding box of (−252, 0, −94) to
  (252, 552, 48), and every off-centre box has a mirror twin but thirteen

#### Scenario: The pillars stand on the grid's lines

- **WHEN** the pillar centres are computed
- **THEN** they are ± 142 voxels, taken from the same constant the grid's lines
  are drawn from, so the two cannot drift apart

#### Scenario: The plaque tips toward the player

- **WHEN** the 51 tilted boxes are placed and rotated −0.105 radians about the
  pivot
- **THEN** the plaque's lowest box ends further toward +z than it began, so a
  wrong rotation sign is caught without looking at the screen

#### Scenario: Hover and click, proven without a pointer

- **WHEN** the hover target, its easing and the click threshold are tested
- **THEN** the light is asked for 2500 only while hovered and free, the easing
  factor is `min(1, dt × 8)`, a release beyond 6 CSS pixels is not a click, and
  a gate that became busy reports neither hover nor click
