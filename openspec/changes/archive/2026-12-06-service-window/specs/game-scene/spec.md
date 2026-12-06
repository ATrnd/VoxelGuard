# Spec Delta

## MODIFIED Requirements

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

### Requirement: Gate hover

While the gate is free, pointing at any part of it SHALL show a pointer cursor
and fade in the hover light; leaving it, or the gate becoming busy for any reason, SHALL fade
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

#### Scenario: The service window opens under the pointer

- **WHEN** the service window opens while the pointer rests on the gate
- **THEN** the hover light fades out and the cursor returns to the default without the pointer
  moving, exactly as it does for a round, and closing the window makes the gate hoverable again

#### Scenario: The whole gate is the target

- **WHEN** the pointer is over any part of the gate, not only the opening
- **THEN** it counts as hovering, tested against a box that is never drawn
  rather than against an invisible mesh
