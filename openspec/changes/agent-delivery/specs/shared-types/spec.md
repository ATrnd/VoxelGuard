# Spec Delta

## ADDED Requirements

### Requirement: A delivery's answer is shared, so both sides agree in the compiler

The shape of a delivery's answer SHALL be one of the shapes the browser and the
server share, so that a disagreement about it is a build failure rather than
something found by reading both halves. The shared shape SHALL carry no code,
only the shape itself.

#### Scenario: Both sides reading the same answer

- **GIVEN** the server answering a delivery and the browser reading one
- **WHEN** the two are built
- **THEN** they are held to the same shape for that answer

#### Scenario: One side drifting

- **WHEN** either side changes what it expects a delivery's answer to carry
- **THEN** the build fails, rather than the mismatch surviving to a round

#### Scenario: Looking for behaviour in the shared shape

- **WHEN** what is shared is examined
- **THEN** it describes the answer and decides nothing about it
