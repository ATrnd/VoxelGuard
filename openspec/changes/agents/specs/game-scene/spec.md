# Spec Delta

## MODIFIED Requirements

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
