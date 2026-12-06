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

A payment SHALL report one of four outcomes: success, carrying a reference
identifying it; **pending**, meaning submitted and not confirmed, carrying the
same kind of reference; **unsure**, meaning the answer cannot say whether value
moved, carrying no such reference; or a failure describing what went wrong. A
failure SHALL mean no value moved, so neither an unconfirmed payment nor an
answer that cannot tell SHALL be reported as one. An expected failure SHALL be a
value, never a raised error.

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
- **AND** it asserts that no value moved

#### Scenario: A payment that was submitted and not confirmed

- **GIVEN** a payment that was submitted, whose result is not yet known
- **WHEN** the outcome is examined
- **THEN** it says the payment is pending, and carries the reference by which it
  can be asked about again
- **AND** it does not say the payment failed

#### Scenario: An answer that cannot say whether value moved

- **GIVEN** an answer that can neither confirm the payment nor rule out that it
  moved value
- **WHEN** the outcome is examined
- **THEN** it says so in its own right, carries the reason, and does not say the
  payment failed
- **AND** it is distinguishable from a failure without reading the reason's
  wording

#### Scenario: Telling the three apart

- **WHEN** the outcomes are compared
- **THEN** none can be mistaken for another, and only the failure asserts that
  value did not move
- **AND** that holds for the unsure outcome too, which is why it is its own
  outcome rather than a failure carrying a particular reason

### Requirement: Payment outcomes are plain, recordable data

Every payment outcome SHALL be read-only and consist only of text, numbers,
true or false, nothing, lists and plain groupings of those, so it can be written
to the log.

#### Scenario: Writing an outcome down and reading it back

- **GIVEN** any payment outcome
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original

### Requirement: A payment already made can be asked about again

The payment port SHALL offer an operation that asks about a payment already made
for an order, and answers with the same three outcomes. It SHALL take the order
and nothing else. Asking SHALL NOT make a payment.

#### Scenario: Asking about a pending payment that settled

- **GIVEN** a payment reported as pending
- **WHEN** it is asked about again and has since settled
- **THEN** the answer is success, carrying its reference

#### Scenario: Asking about a pending payment that was rejected

- **GIVEN** a payment reported as pending
- **WHEN** it is asked about again and was rejected where value moves
- **THEN** the answer is a failure, and says so

#### Scenario: Asking about a payment still not confirmed

- **GIVEN** a payment reported as pending
- **WHEN** it is asked about again and is still not confirmed
- **THEN** the answer is pending again, and it may be asked about once more

#### Scenario: Asking never pays

- **WHEN** a payment is asked about, whatever the answer
- **THEN** no payment is made, and the amount that moved is unchanged

#### Scenario: Asking about an order nobody paid for

- **WHEN** a payment is asked about for an order no payment was made for
- **THEN** the answer says so, and is distinguishable from a payment that failed
