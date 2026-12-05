# Spec Delta

## ADDED Requirements

### Requirement: Torii gate

The stage SHALL show one voxel torii gate centred on the floor, built from the
233 boxes, sizes and colours in `docs/visual-spec/data/03-torii-boxes.json`,
flat shaded with no shadows.

#### Scenario: Start pose

- **WHEN** the game page opens at the start pose
- **THEN** both pillars fill most of the window height, the top beam is cut by
  the top edge, the feet stand on the grid with a grid line through each
  pillar's centre, and the green portal fills the opening, as in
  `03-gate-start.png`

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

The portal wall SHALL glow #3ee07a while the gate is free and #f5b041 while a
round is running, switching instantly.

#### Scenario: Round starts and ends

- **WHEN** the gate's state changes from free to round running, or back
- **THEN** the portal colour changes on the next frame, with no fade

#### Scenario: The state arrives as a plain value

- **WHEN** the page tells the scene which state the gate is in
- **THEN** it passes a plain value through the scene's handle, and no type from
  the rendering library crosses that boundary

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

While the gate is free, pointing at any part of it SHALL show a pointer cursor
and fade in the hover light; leaving it, or the gate becoming busy, SHALL fade
the light out and restore the default cursor.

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

#### Scenario: The whole gate is the target

- **WHEN** the pointer is over any part of the gate, not only the opening
- **THEN** it counts as hovering, tested against a box that is never drawn
  rather than against an invisible mesh

### Requirement: Gate click

A click on the free gate SHALL be reported as "gate clicked"; a drag SHALL
orbit the camera instead.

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

## MODIFIED Requirements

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
