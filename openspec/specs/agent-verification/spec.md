# agent-verification Specification

## Purpose

Describes how an agent's true role becomes known: the request to verify an
agent, what a verification result may and may not say, and the rule that a
failure to run the check is never a verdict about the agent.

## Requirements

### Requirement: Verifying an agent is a request that may take time

The game core SHALL be able to ask for an agent to be verified and receive the
result later, without knowing where or how the check happens.

#### Scenario: Asking for a verification

- **GIVEN** an agent the player wants verified
- **WHEN** the game core asks for that agent to be verified
- **THEN** it receives a verification result in due course, having said nothing
  about where the check ran or what it examined

### Requirement: A verification result says passed, failed, or could not be run

Every verification result SHALL report exactly one of three outcomes: passed,
failed, or unavailable — the last meaning the check could not be run at all.

#### Scenario: Reading an outcome

- **GIVEN** any verification result
- **WHEN** it is examined
- **THEN** it reports exactly one of: passed, failed, or unavailable

### Requirement: Passing means legit and failing never does

A passed result SHALL reveal the role legit and no other. A failed result SHALL
reveal either villain or stranger, and never legit. A result pairing an outcome
with a role that contradicts it SHALL NOT be expressible.

#### Scenario: A verification that passed

- **GIVEN** a verification that passed
- **WHEN** the result is examined
- **THEN** the revealed role is legit

#### Scenario: A verification that failed

- **GIVEN** a verification that failed
- **WHEN** the result is examined
- **THEN** the revealed role is villain or stranger, never legit

#### Scenario: A contradictory result

- **WHEN** anything tries to describe a result as passed with the role villain
  or stranger, or as failed with the role legit
- **THEN** the game core does not accept it

### Requirement: An agent with no on-chain record is a stranger

When the agent being verified claims no on-chain record, the verification SHALL
fail and reveal the role stranger.

#### Scenario: Verifying an agent that claims nothing on-chain

- **GIVEN** an agent whose claimed on-chain token is absent
- **WHEN** that agent is verified
- **THEN** the result is failed, revealing the role stranger

### Requirement: A check that could not run is never a verdict about the agent

An unavailable result SHALL reveal no role at all, and SHALL NOT be usable to
establish an agent's role. A legit agent SHALL never be reported as failed
because the check could not be run.

#### Scenario: The check cannot reach the server

- **GIVEN** a legit agent and a verification that cannot run, because the
  network or the server is down
- **WHEN** the result comes back
- **THEN** it says the check was unavailable
- **AND** it reveals no role, so the agent is not branded a villain or a
  stranger by the outage

#### Scenario: The player tries again

- **GIVEN** a verification that came back unavailable
- **WHEN** the player asks to verify the same agent again
- **THEN** nothing prevents the request, because no role was established

#### Scenario: Trying to establish a role from an outage

- **WHEN** an unavailable result is used to establish an agent's role
- **THEN** the game core does not accept it

### Requirement: Verification results are plain, recordable data

Every verification result SHALL be read-only and consist only of text, numbers,
true or false, nothing, lists and plain groupings of those, so it can be written
to the log. This SHALL include the individual checks a result carries.

#### Scenario: Writing a result down and reading it back

- **GIVEN** any verification result
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original

#### Scenario: Writing down a result that carries checks

- **GIVEN** a verification result carrying the individual checks it was based on
- **WHEN** it is written down as text and read back
- **THEN** the checks are identical to the originals, in the same order

### Requirement: A result that reached a verdict says which checks it was based on

A passed or failed verification result SHALL carry the individual checks behind
it — each check's name and whether it passed — so that what was examined, and
which part of it failed, can be shown rather than guessed.

#### Scenario: An agent that failed

- **GIVEN** an agent whose verification failed because one specific check did
  not hold
- **WHEN** the result is examined
- **THEN** it lists the checks, and the one that did not hold is marked as
  failed

#### Scenario: An agent that passed

- **GIVEN** an agent whose verification passed
- **WHEN** the result is examined
- **THEN** it lists the checks that were made, all marked as passed

#### Scenario: Showing somebody why

- **GIVEN** a failed result
- **WHEN** somebody asks why that agent failed
- **THEN** the answer is in the result itself, rather than needing the check to
  be run again

### Requirement: A result that reached no verdict carries no checks implying one

An unavailable result SHALL NOT carry checks that suggest a verdict. Where the
check could not be completed, the result SHALL say only that it could not be
run, and why.

#### Scenario: An outage

- **GIVEN** a verification that came back unavailable
- **WHEN** the result is examined
- **THEN** it carries no checks that imply the agent passed or failed

#### Scenario: Nothing to read into

- **GIVEN** an unavailable result
- **WHEN** somebody tries to work out the agent's role from what it carries
- **THEN** there is nothing there to support one, because no verdict was reached
