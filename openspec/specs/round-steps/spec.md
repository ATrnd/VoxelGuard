# round-steps Specification

## Purpose

Describes the player's journey through a round as an ordered sequence: which
steps exist, the order they come in, where a step sits in that order so the
roadmap can number it, and what follows a given step.

## Requirements

### Requirement: A round has exactly six steps in a fixed order

A round SHALL consist of exactly these six steps, in this order: request,
choose a service, pick an agent, verify, pay, receive. The order SHALL be fixed.

#### Scenario: Reading the steps in order

- **WHEN** the six steps of a round are listed in order
- **THEN** they read: request, choose a service, pick an agent, verify, pay,
  receive

#### Scenario: Something that is not one of the six

- **WHEN** anything names a round step outside those six
- **THEN** the game core does not accept it

### Requirement: A round reaches a finished state after the last step

After the receive step there SHALL be a distinct finished state, so that "the
round is over" is never confused with "the player is on the last step".

#### Scenario: Telling the last step apart from being finished

- **GIVEN** a round whose player has reached the receive step
- **WHEN** the round is compared with one that has finished
- **THEN** the two read as different states, not the same one

### Requirement: Every step has a position from one to six

Each of the six steps SHALL have a position, counting from one for request
through six for receive, so the roadmap can label each step with its number.

#### Scenario: Numbering a step for the roadmap

- **GIVEN** the pick-an-agent step
- **WHEN** its position is asked for
- **THEN** the answer is three

#### Scenario: The first and last steps

- **WHEN** the positions of the request step and the receive step are asked for
- **THEN** they are one and six

#### Scenario: The finished state is not a numbered step

- **WHEN** a position is asked for the finished state
- **THEN** it is not treated as one of the six numbered steps

### Requirement: Every step knows what follows it

For any of the six steps the game core SHALL be able to say what comes next,
so progress can advance without each caller hard-coding the order.

#### Scenario: Moving on from a middle step

- **GIVEN** the verify step
- **WHEN** what follows it is asked for
- **THEN** the answer is the pay step

#### Scenario: Moving on from the last step

- **GIVEN** the receive step
- **WHEN** what follows it is asked for
- **THEN** the answer is the finished state, not a seventh step and not an error
