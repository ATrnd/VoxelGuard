# Spec Delta

## ADDED Requirements

### Requirement: The server keeps the hash-chained log

The server SHALL hold the log, in a file whose location is derived from the
server's own installed location rather than from the directory it was started
in. An unreadable log SHALL be reported as an outage and SHALL NOT be treated
as an empty log, because mistaking a file it cannot read for a record of
nothing is how a chain silently restarts.

#### Scenario: Started from a different directory

- **WHEN** the server is started from any working directory
- **THEN** it reads and appends to the same log file

#### Scenario: No log exists yet

- **GIVEN** the server has never recorded anything
- **WHEN** the log is read
- **THEN** it answers an empty chain rather than an error

#### Scenario: The log cannot be read

- **GIVEN** a log file the server cannot read
- **WHEN** the log is read
- **THEN** it answers an outage, and does not answer an empty chain

### Requirement: The server assigns an entry's place in the chain

A caller offering an entry SHALL supply only its payload. The server SHALL
assign the entry's position, SHALL take its previous hash from the last entry
in the log, and SHALL compute its hash itself. A request that supplies a
position, a previous hash or a hash SHALL be refused rather than having those
values ignored.

#### Scenario: A payload is offered

- **WHEN** a caller offers a payload
- **THEN** the server appends an entry whose position follows the last entry's,
  whose previous hash is that entry's hash, and whose hash it computed

#### Scenario: A caller tries to choose its place

- **WHEN** a caller offers a payload together with a position or a previous
  hash
- **THEN** the request is refused and nothing is appended

#### Scenario: Two payloads in sequence

- **WHEN** two payloads are offered one after the other
- **THEN** the second entry's previous hash is the first entry's hash

### Requirement: A payload the log does not recognise is refused

The server SHALL refuse a payload that does not name a kind it knows, that
lacks the fields that kind requires, that carries fields it does not know, or
that is larger than the log's size bound. A refused payload SHALL NOT be
appended.

#### Scenario: An unknown kind

- **WHEN** a payload naming a kind the log does not know is offered
- **THEN** it is refused and nothing is appended

#### Scenario: Unknown fields

- **WHEN** a payload carrying fields beyond those its kind defines is offered
- **THEN** it is refused rather than having the extra fields dropped

#### Scenario: Larger than the bound

- **WHEN** a payload larger than the log's size bound is offered
- **THEN** it is refused and nothing is appended

### Requirement: The log can be read together with its verdict

The server SHALL answer a request to read the log with its entries and with the
verdict of verifying them, so that a reader is never shown entries without
being told whether they hold together. The verdict SHALL name the first broken
link when the chain is broken.

#### Scenario: Reading an intact log

- **WHEN** the log is read
- **THEN** the answer carries its entries and a verdict of intact

#### Scenario: Reading a tampered log

- **GIVEN** a log one of whose entries has been edited outside the server
- **WHEN** the log is read
- **THEN** the answer carries its entries and a verdict naming that entry as
  the first broken link
