# Spec Delta

## ADDED Requirements

### Requirement: The server keeps the report it paid for

When a purchase from the agent succeeds, the server SHALL keep what it received
alongside the transaction, and SHALL keep it where a restart does not lose it.
A report SHALL NOT be discarded on the strength of the payment having been
recorded, because obtaining it again costs money.

#### Scenario: A report arrives with the payment

- **GIVEN** a purchase the agent answers with a report
- **WHEN** the purchase succeeds
- **THEN** the report is kept against that order, and the payment is reported as
  it would have been anyway

#### Scenario: The report is still there after a restart

- **GIVEN** an order whose report was kept
- **WHEN** the server is started again
- **THEN** the same report is still held for that order, byte for byte

#### Scenario: An answer that cannot be used

- **WHEN** the agent's answer is not readable as a report, or names a different
  order
- **THEN** nothing is kept for that order, and the answer is rejected as a value
  rather than raised as an error

#### Scenario: The report cannot be kept

- **GIVEN** a purchase that succeeded and a store that cannot be written
- **WHEN** the payment is reported
- **THEN** it still says the money moved, because it did
- **AND** the delivery for that order later fails with a reason distinguishing
  "the report was not kept" from "nothing was ever bought"

### Requirement: The server answers a delivery for an order

The server SHALL answer a request for an order's delivery with either the
delivery — a reference identifying it, plus what is needed to view it and to
download it — or a failure carrying a reason. It SHALL NOT buy anything in the
course of answering, and SHALL NOT report a failure as an error.

#### Scenario: An order that was bought

- **GIVEN** an order whose report the server holds
- **WHEN** its delivery is asked for
- **THEN** the answer carries a reference, a way to view the report and a way to
  download it

#### Scenario: An order nothing was bought for

- **WHEN** a delivery is asked for an order no report is held for
- **THEN** the answer is a failure saying so, and nothing is bought

#### Scenario: Asked twice

- **GIVEN** an order whose delivery has already been answered
- **WHEN** its delivery is asked for again
- **THEN** the same delivery is answered, and no second purchase is made

#### Scenario: The store cannot be read

- **WHEN** what the server holds cannot be read
- **THEN** the answer distinguishes "could not look" from "nothing was bought"

### Requirement: A delivery request carries only the order

A request for a delivery SHALL carry the order and nothing else. A request
carrying anything that would decide the answer — an outcome, a reference, a
report, a price or an account — SHALL be rejected rather than ignored.

#### Scenario: Naming only the order

- **WHEN** a delivery request carries just the order
- **THEN** it is accepted

#### Scenario: Naming no order

- **WHEN** a delivery request names no order
- **THEN** it is rejected, and nothing is looked up

#### Scenario: Carrying an answer with it

- **WHEN** a delivery request carries an outcome, a delivery reference, a report
  or an account
- **THEN** it is rejected, rather than the extra being ignored

#### Scenario: A request too large to be an order reference

- **WHEN** a delivery request is larger than a request naming one order could be
- **THEN** it is rejected without being read to the end

### Requirement: The server serves the report in both of its forms

The server SHALL serve the readable form of a held report for viewing and the
keepable form for downloading, each addressed by the delivery's own reference.
The keepable form SHALL be offered as a file to save, named after the order it
belongs to. Neither SHALL be served for a reference nothing is held for.

#### Scenario: Viewing a report

- **WHEN** the readable form is asked for by a delivery's reference
- **THEN** the report's readable text is served, as the text it is

#### Scenario: Downloading a report

- **WHEN** the keepable form is asked for by a delivery's reference
- **THEN** the report's keepable data is served as a file to save, named after
  its order

#### Scenario: A reference nothing is held for

- **WHEN** either form is asked for by a reference the server holds nothing for
- **THEN** nothing is served, and the answer says so without naming anything
  else the server holds

#### Scenario: Reaching the two forms from the browser

- **GIVEN** the one origin the server answers
- **WHEN** either form is asked for from it
- **THEN** it is served, and neither is required to be asked for in the way the
  deciding requests are

### Requirement: The handles the server answers with carry no address

What the server returns for viewing and for downloading SHALL NOT state where
the server is. The caller SHALL resolve them against the address it already
reaches the server at, so the server never has to be told its own public
address.

#### Scenario: Looking at a handle

- **WHEN** a delivery's handles are examined
- **THEN** neither names a host, a port or a scheme

#### Scenario: Looking for a setting

- **WHEN** the server's settings are examined for its own public address
- **THEN** there is none, because nothing it answers needs one
