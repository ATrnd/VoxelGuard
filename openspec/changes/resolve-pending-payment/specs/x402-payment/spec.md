# Spec Delta

## ADDED Requirements

### Requirement: A submitted payment can be asked about again, and asking never submits

A payment that was submitted SHALL be answerable again from its transaction's
identifier, by reading the chain. Asking SHALL NOT submit a transaction, sign
anything, or make a second payment, whatever the answer and however many times
it is asked.

#### Scenario: Asking repeatedly about one payment

- **GIVEN** a submitted payment that is not yet confirmed
- **WHEN** it is asked about several times over
- **THEN** each answer comes from reading the chain
- **AND** exactly one transaction exists for that order throughout

#### Scenario: Asking about a payment that has since settled

- **GIVEN** a submitted payment the chain now records as successful
- **WHEN** it is asked about
- **THEN** it is reported settled, and nothing further is submitted

#### Scenario: Asking about a payment the chain will not confirm

- **GIVEN** a submitted payment the chain does not record either way
- **WHEN** it is asked about
- **THEN** it is reported pending, and asking again remains the only way
  forward — the payment is never submitted a second time to find out

#### Scenario: The chain cannot be reached while asking

- **WHEN** the chain cannot be reached to answer
- **THEN** the answer is pending with a reason, and is distinguishable from a
  payment the chain recorded as rejected

### Requirement: Resolving a payment updates what was recorded

When asking about a submitted payment establishes that the chain settled or
rejected it, that SHALL be recorded, so the order's recorded state follows what
the chain says. A payment recorded as settled or rejected SHALL NOT be asked
about again, and SHALL be answered from the record.

#### Scenario: A pending record that settles

- **GIVEN** an order recorded as submitted and unconfirmed
- **WHEN** asking establishes that the chain settled it
- **THEN** the order is recorded as settled, carrying the same transaction

#### Scenario: A settled record is answered without the chain

- **GIVEN** an order recorded as settled
- **WHEN** it is asked about
- **THEN** the answer comes from the record, and the chain is not asked again

#### Scenario: A resolved order still cannot be paid twice

- **GIVEN** an order resolved to settled by asking
- **WHEN** a payment is attempted for that order again
- **THEN** it is refused, exactly as it would have been before
