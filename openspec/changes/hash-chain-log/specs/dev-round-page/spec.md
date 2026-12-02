# Spec Delta

## ADDED Requirements

### Requirement: The harness shows what has been recorded

The harness SHALL show the entries the log holds, each with its position, the
kind of payload it carries and what that payload says, so that the record can
be read beside the round that produced it. It SHALL show the log as the server
holds it rather than a copy the page kept, because a page showing its own
recollection of the log could not show the log being tampered with.

#### Scenario: A round is played

- **GIVEN** a round played in the harness
- **WHEN** the log readout is read
- **THEN** it lists an entry per accepted event, in order, with its position

#### Scenario: A verification's checks

- **GIVEN** an agent whose verification finished
- **WHEN** the log readout is read
- **THEN** the entry for the verification event is followed by an entry showing
  that agent's checks

#### Scenario: Nothing recorded yet

- **GIVEN** an empty log
- **WHEN** the log readout is read
- **THEN** it says that nothing has been recorded, rather than showing nothing

### Requirement: The harness shows whether the chain is intact

The harness SHALL show the verdict of verifying the log beside the entries.
When the chain is broken it SHALL name the first broken entry and what is wrong
with it. The readout SHALL make clear that an intact verdict means the record is
consistent with itself and not that it is the record that was written.

#### Scenario: An intact chain

- **GIVEN** a log that has not been edited
- **WHEN** the log readout is read
- **THEN** it reports the chain intact and how many entries it holds

#### Scenario: A tampered chain

- **GIVEN** a log one of whose entries was edited by hand
- **WHEN** the readout is refreshed
- **THEN** it reports the chain broken, names that entry as the first broken
  link, and says what is wrong with it

#### Scenario: The log cannot be reached

- **GIVEN** a server that is not running
- **WHEN** the log readout is refreshed
- **THEN** it says the log could not be read, and does not report a verdict
