# Spec Delta

## ADDED Requirements

### Requirement: What a verification found is kept and can be read

The runtime SHALL keep, for each agent, the result of that agent's most recent
verification — including the individual checks behind a verdict, or the reason
when the check could not be run — and SHALL make it readable.

#### Scenario: Reading why an agent failed

- **GIVEN** an agent whose verification failed because one check did not hold
- **WHEN** what the verification found is read
- **THEN** it names that agent's result, and the check that did not hold is
  marked as failed

#### Scenario: Reading why a check could not be run

- **GIVEN** an agent whose verification came back unavailable
- **WHEN** what the verification found is read
- **THEN** it gives the reason, and carries no checks

#### Scenario: An agent nobody has verified

- **GIVEN** an agent that has arrived but not been verified
- **WHEN** what the verification found is read
- **THEN** there is nothing recorded for that agent

#### Scenario: Verifying the same agent again

- **GIVEN** an agent verified once, and then verified again
- **WHEN** what the verification found is read
- **THEN** it is the later result, because only the most recent is kept

#### Scenario: Two agents, two findings

- **GIVEN** two agents verified with different outcomes
- **WHEN** what the verification found is read
- **THEN** each agent's own result is there, and neither has the other's

### Requirement: Nothing is kept from a result the rules refused

A finding SHALL be kept only when the verification it came from was accepted by
the rules. When the rules refuse the result, nothing SHALL be kept, so what was
found can never describe something the round does not agree happened.

#### Scenario: A result arriving for an agent already sent away

- **GIVEN** an agent whose verification is running
- **WHEN** the player sends that agent away, and the result arrives afterwards
- **THEN** the rules refuse the result, and nothing is kept about that agent

#### Scenario: A result for a round that has moved on

- **GIVEN** a verification whose result arrives after its round has finished
- **WHEN** the result comes back
- **THEN** the rules refuse it, and nothing is kept

#### Scenario: Findings never contradict the round

- **GIVEN** any sequence of actions, including results the rules refused
- **WHEN** what was found is compared with the round
- **THEN** every finding belongs to a verification the round accepted

### Requirement: What a verification found is not part of the game's state

What a verification found SHALL NOT be part of the round or the orders, SHALL
NOT be recorded as an event, and SHALL NOT be read by any rule. Keeping it SHALL
change no decision.

#### Scenario: Looking for it in the game

- **GIVEN** an agent whose verification failed with a named check
- **WHEN** the round, the orders and the accepted events are examined
- **THEN** none of them carries the checks, because they are not something that
  happened in the game

#### Scenario: It decides nothing

- **GIVEN** a round in which findings have been kept
- **WHEN** the same actions are taken against a runtime that kept none
- **THEN** the round and the orders read identically, because no rule consults
  them

#### Scenario: An outage still establishes no role

- **GIVEN** an agent whose finding is that the check could not be run
- **WHEN** the agent is examined
- **THEN** its role is still unestablished, exactly as before

### Requirement: A new round starts with nothing found

Starting a round SHALL clear what was found about the previous round's agents,
as it clears the agents themselves.

#### Scenario: The next round

- **GIVEN** a finished round in which an agent was verified
- **WHEN** the next round is requested
- **THEN** nothing is recorded about any agent

### Requirement: Watchers are told when a finding changes

When what a verification found changes, watchers SHALL be told the state
changed, so a screen showing it stays in step without asking repeatedly.

#### Scenario: A verdict arriving

- **GIVEN** a watcher following the runtime
- **WHEN** a verification answers
- **THEN** the watcher is told the state changed, and reading what was found at
  that moment gives the new result
