# Spec Delta

## ADDED Requirements

### Requirement: The harness shows what has been recorded

The harness SHALL show the entries the log holds, each with its position, its
source, and what its payload says, so the record can be read beside the work
that produced it. It SHALL show the log as the server holds it rather than a
copy the page kept, because a page showing its own recollection of the log
could not show the log being tampered with.

#### Scenario: A round is played

- **GIVEN** a round played in the harness against the real server
- **WHEN** the log readout is read
- **THEN** it lists the verification, payment and delivery entries the server
  recorded, in order, each with its position

#### Scenario: A verification's checks

- **GIVEN** a verification the server answered
- **WHEN** the log readout is read
- **THEN** its entry shows the checks behind the outcome, or the reason when
  there was no verdict

#### Scenario: Each entry says where it came from

- **WHEN** the log readout is read
- **THEN** each entry shows its source

#### Scenario: Nothing recorded yet

- **GIVEN** an empty log
- **WHEN** the log readout is read
- **THEN** it says that nothing has been recorded, rather than showing nothing

### Requirement: The harness shows whether the chain is intact

The harness SHALL show the verdict of verifying the log beside the entries.
When the chain is broken it SHALL name the first broken entry and what is wrong
with it. The readout SHALL make clear that an intact verdict means the record
is consistent with itself and not that it is the record that was written.

#### Scenario: An intact chain

- **GIVEN** a log that has not been edited
- **WHEN** the log readout is read
- **THEN** it reports the chain intact, how many entries it holds, and that
  intact means consistent with itself

#### Scenario: A tampered chain

- **GIVEN** a log one of whose entries was edited by hand
- **WHEN** the readout is refreshed
- **THEN** it reports the chain broken, names that entry as the first broken
  link, and says what is wrong with it

#### Scenario: The log cannot be reached

- **GIVEN** a server that is not running
- **WHEN** the log readout is refreshed
- **THEN** it says the log could not be read, and does not report a verdict
