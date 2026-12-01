# Spec Delta

## ADDED Requirements

### Requirement: A refusal means nothing was signed

A payment SHALL be refused only on an answer received before anything was
signed. Once the payment signature has been sent, every outcome other than a
receipt SHALL be pending, carrying the transaction when one can be recovered,
and SHALL NOT be refused — because the value may have moved and a refusal is
the one outcome from which an order may be attempted again.

#### Scenario: Nothing was ever signed

- **GIVEN** a merchant that is not reachable, demands no payment, or demands
  one the payer's limits do not allow
- **WHEN** the purchase ends
- **THEN** it is refused, and the order may be attempted again

#### Scenario: Paid, and not handed what was paid for

- **GIVEN** a merchant that settles the payment and then declines to hand over
  what was bought
- **WHEN** the purchase ends
- **THEN** it is pending rather than refused, carrying the transaction the
  merchant reported, and the order is not attempted again

#### Scenario: The answer never arrives

- **WHEN** the signature has been sent and no answer comes back at all
- **THEN** the purchase is pending rather than refused, and whether the value
  moved is left to the chain to decide

#### Scenario: Answered with no transaction to confirm

- **WHEN** the signature has been sent and the answer reports no transaction
- **THEN** the purchase is pending rather than refused, and the order is left
  stuck rather than attempted again

#### Scenario: Resolving what was left pending

- **GIVEN** a purchase left pending after its signature was sent, with the
  transaction it reported
- **WHEN** the payment is asked about again
- **THEN** it is resolved from what the chain says, without anything further
  being signed or submitted
