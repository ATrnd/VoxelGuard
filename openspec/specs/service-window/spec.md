# service-window Specification

## Purpose

The modal the torii gate opens: the list of services a player may ask for, what each one costs and
how it is delivered, and the two answers a player can give it — a service chosen, or a service that
is not available yet. Its look and every number come from
`docs/visual-spec/03b-service-window.md`, which is its authority.

## Requirements

### Requirement: Opening from the gate

A "gate clicked" while the gate is free SHALL open the service window centred over a dimmed,
slightly blurred scene, fading and scaling in over 220 ms, with focus on the window itself.

#### Scenario: Gate free

- **WHEN** the player clicks the free gate
- **THEN** the scene dims and blurs, the window grows in from just below its final place to full
  size within about a fifth of a second, as in `03b-window-open.png`, and no card shows a focus ring

#### Scenario: Gate busy

- **WHEN** the gate is not free
- **THEN** no click opens the window

### Requirement: Backdrop

While the window is open, the rest of the screen SHALL be covered by a dark translucent, slightly
blurred layer that takes the pointer, and the bottom 140 pixels SHALL stay free of the window.

#### Scenario: The scene is blocked

- **WHEN** the player drags or scrolls over the dimmed scene
- **THEN** the camera does not orbit or zoom, the gate hover light stays off, and the portal stays
  green

#### Scenario: Space kept at the bottom

- **WHEN** the window is open at any window size
- **THEN** the window never covers the bottom 140 pixels of the screen

### Requirement: Closing

The player SHALL be able to close the window without choosing by the close button, by a full click
outside the window or by Esc, each returning the gate to free, with the window and dim disappearing
at once.

#### Scenario: Close button

- **WHEN** the player activates the × button
- **THEN** the window and dim disappear at once and the gate is free and hoverable again

#### Scenario: Click outside

- **WHEN** the player presses and releases on the dimmed area outside the window
- **THEN** the window closes in the same way

#### Scenario: Drag that starts outside

- **WHEN** the player presses outside the window and releases inside it, or the reverse
- **THEN** the window stays open

#### Scenario: Esc

- **WHEN** the player presses Esc while the window is open
- **THEN** the window closes in the same way

### Requirement: Service cards

The window SHALL show the title, subline and four cards in a two-by-two grid with the content,
order, sizes and colours in `docs/visual-spec/03b-service-window.md`, the Market data report
available, the Age-restricted shop carrying the 18+ lock `age-lock` describes, and the other two
coming soon.

#### Scenario: Card content

- **WHEN** the window is open
- **THEN** the Market data report card shows its green icon tile, upper-case name, two-line
  description, "from" price and delivery note, and green agent count, all taken from the game's
  service data, and the cards' bottom rows line up

#### Scenario: Hovered card

- **WHEN** the pointer is over the available card
- **THEN** its border turns full green and a soft green glow appears around and inside it within
  140 ms, as in `03b-tile-hover.png`, and it moves down by one pixel while pressed

#### Scenario: Keyboard-focused card

- **WHEN** a card receives focus from the keyboard
- **THEN** a 3 px green ring appears 3 px outside its border, as in `03b-tile-focus.png`

#### Scenario: Narrow window

- **WHEN** the browser window is about 900 pixels wide
- **THEN** the window shrinks to fit, the grid stays two by two, and a long last item in a facts row
  is cut with an ellipsis, as in `03b-window-narrow.png`
- **AND** at 760 pixels wide or less the cards stack in one column
- **AND** the age-check area, when it is open, stacks with the card it belongs to

#### Scenario: Taller than the space

- **WHEN** the window's content is taller than the screen minus the kept-free bottom area
- **THEN** the window scrolls inside itself
- **AND** this still holds with the age-check area open, which is what makes it taller

### Requirement: Figures from the service data

The window SHALL take each service's price and available-agent count from the game's own service
data and format them, never stating a figure of its own: a price from atomic units at 6 decimals
with trailing zeros trimmed to no fewer than two decimal places, and a count whose label agrees in
number with it.

#### Scenario: Price formatted from atomic units

- **WHEN** the service data gives the Market data report's price as 250000 atomic units of EUDemo
- **THEN** the card's facts row reads "from 0.25 EUDemo"

#### Scenario: A price with trailing zeros

- **WHEN** a price in atomic units has fewer than two significant decimal places
- **THEN** it is shown with exactly two decimal places rather than none

#### Scenario: One agent

- **WHEN** the service data gives a count of one available agent
- **THEN** the card reads "1 agent available" and not "1 agents available"

#### Scenario: Several agents

- **WHEN** the service data gives a count other than one
- **THEN** the card reads "{count} agents available"

### Requirement: Choosing a service

Activating the available card SHALL close the window at once and report "service chosen" with that
service's id. This SHALL hold in every state of the age check, which SHALL never block, disable or
delay the available card.

#### Scenario: Pick the available service

- **WHEN** the player clicks the Market data report card, or presses Enter or Space on it
- **THEN** the window and dim disappear and "service chosen" is reported once with its id

#### Scenario: Pick it while an age check is running

- **WHEN** the age-check area is open in any state, including while the flow is waiting on the chain
  or the wallet
- **THEN** the Market data report can still be chosen, and choosing it closes the window and reports
  its id exactly as before

### Requirement: Coming-soon cards

Services that aren't available SHALL look muted with an amber border and an amber "Coming soon"
pill, stay focusable, be marked as disabled for assistive technology, and on activation keep the
window open and report that the service is not available yet. The Age-restricted shop SHALL NOT be
drawn this way: it carries the 18+ lock instead, and everything about it belongs to `age-lock`.

#### Scenario: Muted look

- **WHEN** the window is open
- **THEN** the two coming-soon cards show grey icon tiles, faded name and description, an amber
  outline and an amber "COMING SOON" pill at the bottom left, with their note at the bottom right

#### Scenario: Hover on a coming-soon card

- **WHEN** the pointer is over a coming-soon card
- **THEN** its border stays amber and no green glow appears

#### Scenario: Activating a coming-soon card

- **WHEN** the player clicks or presses Enter on a coming-soon card
- **THEN** the window stays open and "not available" is reported with the card's name

#### Scenario: Age-restricted shop

- **WHEN** the window is open
- **THEN** the age-restricted shop card shows an ID card with a small padlock as its icon and says
  it unlocks with the gatekeeper
- **AND** it is not muted and is not reported as not available, because it is locked rather than
  coming soon, and activating it opens the age check

### Requirement: Keyboard use

The window SHALL be fully usable from the keyboard: Tab and Shift+Tab cycle through the close button,
the four cards and whatever controls the age-check area is showing, without leaving the window, Enter
or Space activates, and Esc closes.

#### Scenario: Tab cycling

- **WHEN** the player presses Tab repeatedly after opening
- **THEN** focus goes to the first card, then through the cards in reading order, then the close
  button, then back to the first card, never reaching anything behind the dim

#### Scenario: Shift+Tab cycling

- **WHEN** the player presses Shift+Tab repeatedly after opening
- **THEN** focus walks that same ring backwards — from the first card to the close button, then the
  last card, and so on — never reaching anything behind the dim

#### Scenario: Focus after closing

- **WHEN** the window closes
- **THEN** focus returns to where it was before the window opened

#### Scenario: The age-check area joins the ring

- **WHEN** the age-check area is open and showing controls
- **THEN** those controls are in the ring, in document order after the card they belong to, and a
  state showing no controls adds nothing to it
