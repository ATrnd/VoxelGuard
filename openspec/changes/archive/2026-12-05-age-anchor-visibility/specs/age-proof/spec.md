# Spec Delta

## ADDED Requirements

### Requirement: An audit anchor is reported in a line that says what it is

When the server submits an audit anchor it SHALL report a line that names
itself as an age audit anchor and carries both the transaction and the
audit-record hash that anchor covers. The line SHALL be distinguishable from
the server's reports of a failure to anchor, so an operator who sees it does
not read it as an error. It SHALL carry nothing about the holder and no
setting's value.

#### Scenario: An anchor is submitted

- **GIVEN** a proof that passed
- **WHEN** the audit anchor is accepted by the chain for submission
- **THEN** the reported line names the anchor as an age audit anchor and
  carries the transaction and the audit-record hash

#### Scenario: Told apart from a failure

- **WHEN** the reports of a submitted anchor and of a failure to anchor are
  compared
- **THEN** they do not read alike, and neither can be mistaken for the other

#### Scenario: Nothing personal is reported

- **GIVEN** a proof that passed
- **WHEN** the audit anchor is reported
- **THEN** the line carries no date of birth, no account address and no other
  attribute of the holder

### Requirement: Each audit anchor the server submits is recorded so it can be found again

The server SHALL keep its own record of the audit anchors it submits, separate
from the record's anchor index, each entry holding the transaction, the
audit-record hash that anchor carries and when it was submitted. An entry
SHALL mean the anchor was accepted for submission and SHALL NOT claim the chain
has confirmed it, because the audit anchor waits for no finalisation.

#### Scenario: An anchor is submitted

- **GIVEN** a proof that passed
- **WHEN** the audit anchor is accepted for submission
- **THEN** an entry holding its transaction, its audit-record hash and when it
  was submitted is added

#### Scenario: No anchor was written

- **GIVEN** a proof that failed, so no audit anchor is written
- **WHEN** the check completes
- **THEN** nothing is added

#### Scenario: The anchor could not be submitted

- **GIVEN** a proof that passed and a chain that refuses the audit anchor
- **WHEN** the check completes
- **THEN** nothing is added, because there is no transaction to record

#### Scenario: It is not the record's index

- **GIVEN** a record with one confirmed anchor of its head
- **WHEN** an age check's audit anchor is recorded
- **THEN** the record's anchor index still holds one anchor and the record's
  standing is unchanged

### Requirement: The hash an audit anchor is recorded under is the one its bytes carry

The hash kept against an audit anchor SHALL be read back out of the bytes that
were registered rather than taken from whatever asked for the anchor. Bytes
that do not read as a version 1 audit anchor SHALL NOT be recorded under a
hash, and the disagreement SHALL be reported.

#### Scenario: The bytes are an audit anchor

- **WHEN** an audit anchor's bytes are recorded
- **THEN** the hash kept against it is the hash those bytes carry

#### Scenario: The bytes are not an audit anchor

- **GIVEN** bytes that do not read as a version 1 audit anchor
- **WHEN** they are to be recorded
- **THEN** no entry is written and the disagreement is reported

### Requirement: Failing to record an audit anchor never changes an outcome

A record of an audit anchor that cannot be written SHALL be reported and SHALL
NOT change the outcome of the check, SHALL NOT stop the anchor being submitted,
and SHALL NOT be reported as the anchor itself having failed.

#### Scenario: The record cannot be written

- **GIVEN** a proof that passed and a place to record anchors that cannot be
  written to
- **WHEN** the check completes
- **THEN** the outcome is still passed, the anchor is still submitted, and the
  failure to record is reported separately

#### Scenario: The answer comes first

- **GIVEN** a proof that passed
- **WHEN** the outcome is answered
- **THEN** it does not wait for the anchor to be recorded
