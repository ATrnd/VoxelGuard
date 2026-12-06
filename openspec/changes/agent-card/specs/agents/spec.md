# Spec Delta

## ADDED Requirements

### Requirement: A verdict reaches the robot and its card together

An agent's verdict SHALL reach its robot and its card from one answer on the
same frame, so neither can show a verdict the other does not. A robot SHALL NOT
be told a verdict by the card, nor the card by the robot.

#### Scenario: Both change on the same frame

- **WHEN** an agent's verification finishes
- **THEN** its robot's look and marker and its card's pill, title and rows all
  change on the next frame, from the same answer

#### Scenario: The player's press is what starts it

- **WHEN** the player presses Verify on an agent's card
- **THEN** that agent's verification is started through the game's own actions,
  and no other agent changes

#### Scenario: An unfinished check changes neither

- **WHEN** an agent's check cannot be completed
- **THEN** its robot and its silver marker stay exactly as they were, and its
  card reveals nothing about it

### Requirement: An agent leaves when it is sent away from its card

An agent SHALL leave the floor when the player sends it away from its card, and
at no other time: not when its card is hidden, not when another agent is
selected, and not when a verdict lands.

#### Scenario: Sent away

- **WHEN** the player sends an agent away
- **THEN** that robot glides back into the portal and the others stay

#### Scenario: Hiding the card leaves the robot standing

- **WHEN** the player hides an agent's card
- **THEN** that robot stays exactly where it is

#### Scenario: A verdict never sends an agent away

- **WHEN** an agent passes, fails or is refused
- **THEN** it stays on the floor until the player sends it away
