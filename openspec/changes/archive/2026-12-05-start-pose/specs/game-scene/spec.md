# Spec Delta

## MODIFIED Requirements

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
