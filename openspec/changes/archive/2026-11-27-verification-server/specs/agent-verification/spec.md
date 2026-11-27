# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
