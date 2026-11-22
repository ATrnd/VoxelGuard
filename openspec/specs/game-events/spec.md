# game-events Specification

## Purpose

Describes the vocabulary of things that happen during a round — what each event
says and which agent it concerns — together with the guarantee that every event
is plain, recordable data fit to be written to the hash-chained log.

## Requirements

### Requirement: The game records a known set of round events

The game core SHALL define events for at least: round requested, service
chosen, agent arrived, agent picked, verification started, verification
finished, verification unavailable, payment made, delivery received, delivery
collected, agent sent away, and round finished. Each event SHALL say which kind
it is.

#### Scenario: Telling one kind of event from another

- **GIVEN** any two events of different kinds
- **WHEN** each is examined
- **THEN** each says which kind it is, and the two cannot be confused

#### Scenario: An unknown kind of event

- **WHEN** anything presents an event of a kind outside the known set
- **THEN** the game core does not accept it

### Requirement: Every event says which round it belongs to

Every event SHALL carry the number of the round it belongs to, so a recorded
history can be read back round by round.

#### Scenario: Reading an event's round

- **GIVEN** any event
- **WHEN** it is examined
- **THEN** it carries the round number it belongs to

### Requirement: Events about a particular agent name that agent

An event that concerns a specific agent SHALL carry that agent's game-side
identity. Events that concern only the round SHALL NOT carry an agent.

#### Scenario: An event about an agent

- **GIVEN** an agent-picked event
- **WHEN** it is examined
- **THEN** it names the agent it is about

#### Scenario: An event about the round only

- **GIVEN** a round-requested event
- **WHEN** it is examined
- **THEN** it names no agent, because none is involved

### Requirement: Every event is plain, recordable data

Every event value SHALL be read-only and consist only of text, numbers, true
or false, nothing, lists and plain groupings of those. No event SHALL carry a
date object, a function, or anything whose behavior would be lost when written
down. Any time an event does state SHALL be written as an ISO date-and-time
string.

#### Scenario: Writing an event down and reading it back

- **GIVEN** any event
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original event

#### Scenario: An event that could not be written down

- **WHEN** an event is given a value that would lose meaning in writing, such
  as a date object or a function
- **THEN** the game core does not accept it

### Requirement: Verification finished reports only pass or fail

The verification-finished event SHALL state only whether verification passed or
failed. It SHALL NOT state the agent's role.

#### Scenario: A verification that passed

- **GIVEN** a verification that passed for an agent
- **WHEN** the resulting event is examined
- **THEN** it says the verification passed, and says nothing about whether that
  agent is legit, a villain or a stranger

#### Scenario: A verification that failed

- **GIVEN** a verification that failed for an agent
- **WHEN** the resulting event is examined
- **THEN** it says the verification failed, and still says nothing about the
  agent's role

### Requirement: Payment and delivery events carry plain details only

The payment event SHALL carry an order reference and an amount, both as text.
The delivery events SHALL refer to the delivery by an opaque reference rather
than describing its contents or format.

#### Scenario: Recording a payment

- **GIVEN** a payment made for a round
- **WHEN** the resulting event is examined
- **THEN** it carries an order reference and an amount as plain text, in no
  blockchain-specific format

#### Scenario: Recording a delivery

- **GIVEN** a delivery received for a round
- **WHEN** the resulting event is examined
- **THEN** it refers to the delivery by a reference, and says nothing about what
  the delivery contains

### Requirement: Sending an agent away is always the player's action

Sending an agent away SHALL be recorded as a player action, available for any
agent at any point in a round. There SHALL be no event representing an agent
leaving of its own accord.

#### Scenario: The player dismisses an agent

- **GIVEN** any agent present in a round
- **WHEN** the player sends that agent away
- **THEN** an agent-sent-away event names that agent

#### Scenario: Looking for an agent leaving by itself

- **WHEN** the set of known events is searched for one meaning an agent left on
  its own
- **THEN** no such event exists

### Requirement: A verification that could not be run is recorded as its own event

A verification that could not be run SHALL be recorded as an event of its own
kind, separate from a verification finishing. It SHALL name the agent and say
why the check could not run, and SHALL NOT state any role or verdict.

#### Scenario: Recording a check that could not run

- **GIVEN** a verification for an agent that could not be run, because the
  network or the server was down
- **WHEN** the resulting event is examined
- **THEN** it is a verification-unavailable event naming that agent, saying why
  the check could not run

#### Scenario: An outage is not a finish

- **GIVEN** a verification-unavailable event
- **WHEN** it is compared with a verification-finished event
- **THEN** the two are different kinds of event, so a check that never ran is
  never read as a verdict

#### Scenario: Looking for a verdict in an outage

- **WHEN** a verification-unavailable event is examined for a role or for
  whether verification passed
- **THEN** it says neither, because no check was completed
