# page-chrome Specification

## Purpose

Describes what the browser is told about a page outside its content: the icon it
shows for the tab, where the web build serves it from, and the limits on what
that icon may look like. It is shared by every page the web app serves.

## Requirements

### Requirement: Every page offers an icon

Every page the web app serves SHALL name an icon, and the web build SHALL serve
that icon from one stable address both pages can name. No page SHALL leave the
browser to guess an address, so no request for an icon is answered with a 404.

#### Scenario: Opening the game page

- **GIVEN** the web app running
- **WHEN** the game page is opened
- **THEN** it names the icon, the icon is served, and the browser makes no
  request for an icon that is not there

#### Scenario: Opening the harness page

- **GIVEN** the web app running in development
- **WHEN** the harness page is opened
- **THEN** it names the same icon at the same address, and it is served

#### Scenario: Looking for a guessed address

- **GIVEN** either page open
- **WHEN** the requests it made are listed
- **THEN** none of them is for an icon address the page never named

### Requirement: The icon is the game's own gate

The icon SHALL be a voxel torii gate in the grid green #3ee07a on the scene
background #14171f, and its shape SHALL be derived from the gate the scene
already draws rather than drawn afresh. `docs/visual-spec/03-torii-gate.md` is
the authority for the gate, and no part of the icon SHALL introduce a colour,
shape or proportion that is not already the gate's.

#### Scenario: The shape

- **WHEN** the icon is compared with the gate the scene draws
- **THEN** it is the same gate — two pillars standing on the floor and the top
  beam above them, in the same proportion, with the beam's upturned tips — and
  nothing has been added to it

#### Scenario: What the gate's own detail allows

- **GIVEN** the gate carries a head, a visor and a glyph that a 16 px frame
  cannot resolve
- **WHEN** the icon is derived
- **THEN** only what forms the pillars and the beam is kept, so the opening
  reads as an opening, and nothing kept is altered to make it fit

#### Scenario: The colours

- **WHEN** the icon's colours are read
- **THEN** the gate is #3ee07a and everything behind it is #14171f, and no other
  colour appears

### Requirement: The icon reads at 16 px

The icon SHALL be an SVG that stays legible at 16 px: a square frame, geometry
laid out so that no bar of the gate is thinner than one pixel once drawn at
16 px, and no text, gradient, blur or stroke effect that a 16 px raster would
lose. A raster form SHALL be added only if the build or a browser cannot use the
SVG, and when added it SHALL be the same gate, generated from the SVG rather
than drawn again.

#### Scenario: Drawn small

- **WHEN** the icon is drawn at 16 px
- **THEN** both pillars and the top beam are still separate from one another,
  and the opening between the pillars is still visible

#### Scenario: What the icon is made of

- **WHEN** the icon's source is read
- **THEN** it is an SVG with a square frame, and it holds no text, gradient, blur
  or stroke effect

#### Scenario: A raster form is not added for its own sake

- **GIVEN** a build that accepts the SVG icon
- **WHEN** the icon's served forms are listed
- **THEN** the SVG is the only one
