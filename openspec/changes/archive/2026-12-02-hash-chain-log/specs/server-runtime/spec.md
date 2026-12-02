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

#### Scenario: The last line was half written

- **GIVEN** a log whose final line is an incomplete write
- **WHEN** the log is read and verified
- **THEN** it is reported as a break rather than quietly skipped

### Requirement: The server records each verification, payment and delivery

The server SHALL record an entry when it answers a verification, when a payment
reaches an outcome, and when a delivery is kept, served or refused. A
verification's entry SHALL carry the claimed token, because the server does not
know which round or which agent the game has in mind, and a payment's and a
delivery's SHALL carry the order.

#### Scenario: A verification is answered

- **WHEN** the server answers a verification, whatever the outcome
- **THEN** an entry is recorded carrying the claimed token and the outcome

#### Scenario: A payment is refused before anything was signed

- **WHEN** a payment is refused
- **THEN** an entry is recorded saying so, because a refusal is an outcome the
  server witnessed

#### Scenario: A delivery is refused

- **WHEN** a delivery is asked for and the server does not hold it
- **THEN** an entry is recorded carrying the order and the reason

### Requirement: Failing to record never changes the answer

If an entry cannot be recorded, the server SHALL still do and answer the work.
A verification SHALL still be answered, a payment SHALL still settle, and a
delivery SHALL still be served. The failure SHALL be reported in the server's
own output, and SHALL NOT be reported to the caller as a failure of the work.

#### Scenario: The log cannot be written

- **GIVEN** a log file the server cannot write to
- **WHEN** a verification is requested
- **THEN** it is answered exactly as it would have been, and the failure to
  record is reported in the server's output

#### Scenario: A payment is not held up by the record

- **GIVEN** a log file the server cannot write to
- **WHEN** a payment is made
- **THEN** it settles and is answered as it would have been

### Requirement: The log can be read together with its verdict

The server SHALL answer a request to read the log with its entries and with the
verdict of verifying them, so a reader is never shown entries without being
told whether they hold together. The verdict SHALL name the first broken link
when the chain is broken.

#### Scenario: Reading an intact log

- **WHEN** the log is read
- **THEN** the answer carries its entries and a verdict of intact

#### Scenario: Reading a tampered log

- **GIVEN** a log one of whose entries has been edited outside the server
- **WHEN** the log is read
- **THEN** the answer carries its entries and a verdict naming that entry as
  the first broken link

#### Scenario: Asked for with the wrong method

- **WHEN** the log's path is requested with a method it does not answer
- **THEN** the server refuses the method rather than answering the log
