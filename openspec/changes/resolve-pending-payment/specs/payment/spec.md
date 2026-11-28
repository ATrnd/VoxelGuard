# Spec Delta

## MODIFIED Requirements

### Requirement: A payment reports either a receipt or a failure

A payment SHALL report one of three outcomes: success, carrying a reference
identifying it; **pending**, meaning submitted and not confirmed, carrying the
same kind of reference; or a failure describing what went wrong. A failure SHALL
mean no value moved, so an unconfirmed payment SHALL NOT be reported as one. An
expected failure SHALL be a value, never a raised error.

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

#### Scenario: A payment that was submitted and not confirmed

- **GIVEN** a payment that was submitted, whose result is not yet known
- **WHEN** the outcome is examined
- **THEN** it says the payment is pending, and carries the reference by which it
  can be asked about again
- **AND** it does not say the payment failed

#### Scenario: Telling the three apart

- **WHEN** the three outcomes are compared
- **THEN** none can be mistaken for another, and only the failure asserts that
  value did not move

## ADDED Requirements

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
