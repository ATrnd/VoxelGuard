# Spec Delta

## ADDED Requirements

### Requirement: Grid floor

The stage floor SHALL be a flat square grid of thin, softly glowing #3ee07a
lines on the dark background, centred on the gate, with lines through both
pillar centres and the cell size, line width, halo and brightness in
`docs/visual-spec/02-grid.md`.

#### Scenario: Start pose

- **WHEN** the game page opens at the start pose
- **THEN** the floor shows evenly spaced green lines in two directions, dim
  enough that objects on it stand out, as in `02-grid-start.png`
- **AND** lines near the centre are brighter than those further out, because of
  the glow pool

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
