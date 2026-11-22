# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
