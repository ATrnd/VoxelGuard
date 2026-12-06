# Spec Delta

## MODIFIED Requirements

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
