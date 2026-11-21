# payment Specification

## Purpose

Describes paying for an ordered service: who is allowed to be paid, what a
payment reports back, and how a payment that does not succeed is surfaced
without interrupting the round.

## Requirements

### Requirement: Only an agent already known to be legit can be paid

A payment SHALL be possible only for an agent whose role is already established
as legit. An agent whose role is unestablished, or established as villain or
stranger, SHALL NOT be payable, and the attempt SHALL NOT be expressible.

#### Scenario: Paying a verified legit agent

- **GIVEN** an agent whose role was established as legit
- **WHEN** a payment is made to that agent
- **THEN** the payment is attempted

#### Scenario: Paying an agent nobody has verified

- **WHEN** a payment is attempted for an agent whose role is not yet
  established
- **THEN** the game core does not accept it

#### Scenario: Paying a villain or a stranger

- **WHEN** a payment is attempted for an agent established as villain or as
  stranger
- **THEN** the game core does not accept it

### Requirement: A payment is asked for by order reference and amount

A payment SHALL be asked for with the reference of the order being paid and an
amount written as text. The order reference and the amount SHALL NOT be
interchangeable, even though both are text.

#### Scenario: Asking for a payment

- **GIVEN** an order and an amount
- **WHEN** a payment is asked for
- **THEN** it carries the order's reference and the amount as text, in no
  blockchain-specific format

#### Scenario: Supplying them the wrong way round

- **WHEN** an amount is supplied where an order reference belongs, or the
  reverse
- **THEN** the game core does not accept it

### Requirement: A payment reports either a receipt or a failure

A payment SHALL report either success, carrying a reference by which the
payment can later be identified, or a failure describing what went wrong. A
failure that can be expected SHALL be reported as a value and SHALL NOT be
raised as an error that interrupts the caller.

#### Scenario: A payment that went through

- **GIVEN** a payment that succeeded
- **WHEN** the outcome is examined
- **THEN** it carries a reference identifying the payment, which the game core
  treats as opaque text

#### Scenario: A payment that did not go through

- **GIVEN** a payment that failed
- **WHEN** the outcome is examined
- **THEN** it says the payment failed and why, and nothing was raised as an
  error

### Requirement: Payment outcomes are plain, recordable data

Every payment outcome SHALL be read-only and consist only of text, numbers,
true or false, nothing, lists and plain groupings of those, so it can be written
to the log.

#### Scenario: Writing an outcome down and reading it back

- **GIVEN** any payment outcome
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original
