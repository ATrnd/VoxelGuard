# Spec Delta

## ADDED Requirements

### Requirement: The server holds its record of audit anchors beside the record

The server SHALL hold its record of submitted audit anchors in a file of its
own, separate from the record's anchor index, whose location is derived from the
server's own installed location rather than from the directory it was started
in. A file it cannot read SHALL be reported as an outage and SHALL NOT be
treated as a file holding nothing, because mistaking one for the other would
report a written anchor as never written.

#### Scenario: Started from a different directory

- **WHEN** the server is started from any working directory
- **THEN** it appends to the same file

#### Scenario: No audit anchor has been written yet

- **GIVEN** the server has never anchored an age check
- **WHEN** the audit anchors are read
- **THEN** it says there are none rather than answering an error

#### Scenario: The file cannot be read

- **GIVEN** a file the server cannot read
- **WHEN** the audit anchors are read
- **THEN** it answers an outage, and does not say there are none

#### Scenario: Kept apart from the record's index

- **WHEN** the two files are compared
- **THEN** they are different files, and an audit anchor never appears in the
  record's anchor index

### Requirement: The anchor pre-flight submits nothing

The anchor pre-flight SHALL only read. It SHALL NOT submit a transaction, sign
anything or spend anything, in any section and under any argument it is given.

#### Scenario: A whole pre-flight run

- **WHEN** the pre-flight is run
- **THEN** nothing is signed and nothing is submitted, and the fee account's
  balance is unchanged

#### Scenario: Run with an anchor named by hand

- **WHEN** the pre-flight is run with a transaction given to it
- **THEN** it reads that transaction and still submits nothing

### Requirement: The anchor pre-flight lists the audit anchors recently submitted

The pre-flight SHALL report the most recently submitted audit anchors, newest
first and bounded in number, each with its transaction and the audit-record
hash it was recorded under. A file it cannot read SHALL be reported as
unreadable rather than as holding none, and SHALL be named as something needing
attention.

#### Scenario: Some have been submitted

- **GIVEN** a record of audit anchors holding several entries
- **WHEN** the pre-flight is run
- **THEN** it lists the most recent of them, newest first, each with its
  transaction and the hash it was recorded under

#### Scenario: None have been submitted

- **GIVEN** a record of audit anchors holding none
- **WHEN** the pre-flight is run
- **THEN** it says none have been written rather than reporting a problem

#### Scenario: The record of them cannot be read

- **GIVEN** a record of audit anchors that cannot be read
- **WHEN** the pre-flight is run
- **THEN** it reports it as unreadable, does not say there are none, and names
  it as needing attention

#### Scenario: No setting's value is printed

- **WHEN** the pre-flight reports the audit anchors
- **THEN** no setting's value appears, in this section as in every other

### Requirement: The pre-flight confirms each audit anchor it lists against the chain

For each audit anchor it lists, the pre-flight SHALL read that transaction back
off the chain and report whether its registered bytes are a version 1 audit
anchor carrying the hash it was recorded under. Bytes carrying a different hash
SHALL be named as something needing attention. An anchor the chain does not yet
know, or a read that fails, SHALL be reported as unconfirmed and SHALL NOT be
named as needing attention, because an audit anchor waits for no finalisation.

#### Scenario: The chain agrees

- **GIVEN** a listed anchor whose registered bytes carry the hash it was
  recorded under
- **WHEN** the pre-flight is run
- **THEN** it reports that anchor as confirmed

#### Scenario: The chain carries a different hash

- **GIVEN** a listed anchor whose registered bytes carry another hash
- **WHEN** the pre-flight is run
- **THEN** it reports the disagreement and names it as needing attention

#### Scenario: The chain does not know it yet

- **GIVEN** a listed anchor the chain has no record of
- **WHEN** the pre-flight is run
- **THEN** it reports that anchor as unconfirmed and does not name it as
  needing attention

#### Scenario: The bytes are of the other kind

- **GIVEN** a listed anchor whose registered bytes are a request anchor rather
  than an audit anchor
- **WHEN** the pre-flight is run
- **THEN** it says which kind the bytes are and names the disagreement as
  needing attention

### Requirement: The pre-flight resolves an audit anchor named by hand

The pre-flight SHALL accept a transaction given to it and report what that
transaction's registered bytes are and the hash they carry, whether or not it
has any record of that anchor. This is how an anchor written before any record
of them was kept is matched to the audit record it covers.

#### Scenario: An anchor nothing was recorded about

- **GIVEN** a transaction that registered an audit anchor, and no entry for it
- **WHEN** the pre-flight is run with that transaction
- **THEN** it reports the bytes as a version 1 audit anchor and the hash they
  carry

#### Scenario: A transaction that registered nothing of the kind

- **GIVEN** a transaction that is not a registration of data
- **WHEN** the pre-flight is run with that transaction
- **THEN** it says so rather than reporting a hash

#### Scenario: A transaction the chain does not know

- **GIVEN** a transaction the chain has no record of
- **WHEN** the pre-flight is run with that transaction
- **THEN** it says the chain does not know it, and the run does not fail with
  an error
