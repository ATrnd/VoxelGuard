# Spec Delta

## MODIFIED Requirements

### Requirement: The log can be read together with its verdict

The server SHALL answer a request to read the log with its entries, with the
verdict of verifying them, and with the standing of its latest anchor, so a
reader is never shown entries without being told whether they hold together,
and never shown a verdict without being told what the chain can say about it.
The verdict SHALL name the first broken link when the chain is broken.

#### Scenario: Reading an intact log

- **WHEN** the log is read
- **THEN** the answer carries its entries, a verdict of intact, and the
  anchor's standing

#### Scenario: Reading a tampered log

- **GIVEN** a log one of whose entries has been edited outside the server
- **WHEN** the log is read
- **THEN** the answer carries its entries and a verdict naming that entry as
  the first broken link

#### Scenario: Asked for with the wrong method

- **WHEN** the log's path is requested with a method it does not answer
- **THEN** the server refuses the method rather than answering the log

#### Scenario: An intact log contradicted by its anchor

- **GIVEN** a log that was edited and rehashed throughout, so verifying it
  reports it intact
- **WHEN** the log is read
- **THEN** the answer carries the verdict of intact together with a standing
  of contradicted

#### Scenario: Read with no anchor written

- **GIVEN** nothing has been anchored
- **WHEN** the log is read
- **THEN** the answer carries its entries, its verdict, and a standing saying
  nothing is anchored

## ADDED Requirements

### Requirement: The server anchors the record after a paid order

When an order is paid for, the server SHALL anchor the record after it has
answered the payment. The payment SHALL NOT wait on the anchor, SHALL NOT fail
because of it, and SHALL NOT be answered differently because of it — anchoring
is work the server does after the answer has gone, exactly as recording is.

#### Scenario: A payment is answered before the anchor

- **WHEN** an order is paid for
- **THEN** the payment is answered, and the anchor is written after that answer

#### Scenario: Anchoring fails

- **GIVEN** a node that will not accept the transaction
- **WHEN** an order is paid for
- **THEN** the payment is answered exactly as it would have been, and the
  failure to anchor is reported in the server's own output

#### Scenario: A payment that did not succeed

- **WHEN** a payment is refused or ends without settling
- **THEN** no anchor is written for it

### Requirement: The server offers a request that anchors on demand

The server SHALL offer a request that anchors the record now and answers what
happened: the anchor that was written, or the reason none was. The request
SHALL carry nothing, because everything anchored comes from the record the
server holds. A request carrying any field SHALL be rejected rather than
having it ignored.

#### Scenario: Anchoring on demand

- **GIVEN** a record holding entries
- **WHEN** the anchor request is made
- **THEN** an anchor is written, and the answer carries its position, hash and
  transaction

#### Scenario: A request carrying a field

- **WHEN** the anchor request carries any field
- **THEN** it is rejected, and nothing is submitted

#### Scenario: Asked for with the wrong method

- **WHEN** the anchor path is requested with a method it does not answer
- **THEN** the server refuses the method rather than anchoring

#### Scenario: Nothing to anchor

- **GIVEN** a record holding no entries
- **WHEN** the anchor request is made
- **THEN** nothing is submitted, and the answer says there was nothing to
  anchor

### Requirement: The server waits no longer than a set time for an anchor

The server SHALL require a setting naming how long it waits for an anchor's
transaction to finalise, and SHALL give up at that deadline rather than wait on
the chain indefinitely. Giving up SHALL leave the anchor unindexed and SHALL
NOT be reported as the record being contradicted.

#### Scenario: The deadline passes

- **GIVEN** a transaction that has not finalised
- **WHEN** the server's deadline passes
- **THEN** it stops waiting, the anchor is not indexed, and the answer says
  the deadline passed

#### Scenario: The setting is missing or wrong

- **WHEN** the server starts with that setting malformed
- **THEN** it refuses to start, naming the setting and never its value

### Requirement: The server holds its anchor index beside the record

The server SHALL hold its index of confirmed anchors in a file whose location
is derived from the server's own installed location rather than from the
directory it was started in. An unreadable index SHALL be reported as an outage
and SHALL NOT be treated as an index holding nothing, because mistaking a file
it cannot read for no anchors would report an anchored record as unanchored.

#### Scenario: Started from a different directory

- **WHEN** the server is started from any working directory
- **THEN** it reads and appends to the same index file

#### Scenario: No index exists yet

- **GIVEN** the server has never anchored
- **WHEN** the standing is read
- **THEN** it says nothing is anchored rather than answering an error

#### Scenario: The index cannot be read

- **GIVEN** an index file the server cannot read
- **WHEN** the standing is read
- **THEN** it answers an outage, and does not say nothing is anchored
