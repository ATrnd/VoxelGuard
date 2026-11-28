# Spec Delta

## Purpose

Paying for an order with real EUDemo over the x402 protocol on Concordium: how a
price is stated, which assets a payer accepts, the payment round trip and its
headers, who pays the chain fee, and how settlement is established as fact
rather than taken on the facilitator's word.

## ADDED Requirements

### Requirement: A price is stated as an explicit amount and asset

A price SHALL be stated as an explicit amount together with the asset it is
denominated in, with the amount in the asset's smallest unit. A price SHALL NOT
be stated as a money string, and no path SHALL exist by which a money string
reaches the payment library.

#### Scenario: Pricing an order in EUDemo

- **GIVEN** an order to be paid in EUDemo, which has six decimals
- **WHEN** the price is stated
- **THEN** it carries the amount in the asset's smallest unit and names EUDemo
  as the asset

#### Scenario: A money string is not expressible

- **WHEN** a price is stated as a money string, such as a currency-prefixed
  decimal
- **THEN** it is refused before any payment is attempted, rather than resolving
  to whichever asset the library treats as its default

### Requirement: EUDemo needs no custom asset registration

Paying in EUDemo SHALL require no registration of EUDemo as a custom asset, and
SHALL NOT depend on EUDemo appearing in the payment library's table of default
assets. The explicit amount-and-asset form SHALL be what makes this so.

#### Scenario: Paying an asset the library does not know

- **GIVEN** an asset absent from the payment library's default asset table
- **WHEN** a price names that asset explicitly, with the amount in its smallest
  unit
- **THEN** the payment proceeds without the asset having been registered
  anywhere

### Requirement: The payer accepts only named assets, under a cap

The paying side SHALL accept a payment demand only when the demanded asset is
one it names explicitly and the amount is within a stated cap. Asset and cap
checking SHALL NOT be disabled wholesale.

#### Scenario: A demand for the expected asset within the cap

- **GIVEN** EUDemo named as an accepted asset with a cap
- **WHEN** a payment demand for EUDemo arrives within that cap
- **THEN** the demand is accepted

#### Scenario: A demand for an asset nobody named

- **WHEN** a payment demand names an asset that was not explicitly accepted
- **THEN** the demand is refused, and no payment is signed

#### Scenario: A demand above the cap

- **WHEN** a payment demand names an accepted asset but exceeds the stated cap
- **THEN** the demand is refused, and no payment is signed

### Requirement: Paying is a real HTTP round trip

A payment SHALL be carried out over HTTP: a request for the paid thing SHALL be
answered with a payment-required response carrying the payment requirements, and
the request SHALL then be repeated carrying the payment signature. The round
trip SHALL be exercised by an automated check that makes real HTTP requests
rather than calling the handler directly.

#### Scenario: The unpaid request

- **WHEN** the paid thing is requested without a payment signature
- **THEN** the answer is a payment-required response stating what must be paid,
  in which asset, and to whom

#### Scenario: The paid request

- **GIVEN** a payment-required response
- **WHEN** the request is repeated carrying a payment signature for those
  requirements
- **THEN** the payment is settled and the request is answered

#### Scenario: A header that never arrives

- **GIVEN** the automated check for the round trip
- **WHEN** a payment header is not sent, or is dropped in transit
- **THEN** the check fails, because it exercises the transport rather than
  standing in for it

### Requirement: The fee payer holds none of the paid asset

The account that signs and pays the chain fee SHALL be distinct from the
accounts the paid asset moves between, and SHALL NOT be required to hold or
receive the paid asset. Where the asset restricts who may hold it, the fee payer
SHALL NOT be required to appear on that list.

#### Scenario: Sponsoring the fee for an EUDemo payment

- **GIVEN** a fee payer holding the chain's native currency and no EUDemo
- **WHEN** an EUDemo payment is settled
- **THEN** the fee payer pays the chain fee, the EUDemo moves between the payer
  and the recipient only, and the fee payer's EUDemo holding is unchanged

#### Scenario: The fee payer is absent from the asset's holder list

- **GIVEN** an asset that restricts who may hold it, and a fee payer not on that
  list
- **WHEN** a payment in that asset is settled
- **THEN** the settlement succeeds, because the fee payer never holds the asset

### Requirement: Settlement is established by reading the chain

A payment SHALL be reported as successful only after the chain has been read and
found to record the settling transaction. The report of the party that submitted
the transaction SHALL NOT by itself be sufficient, however it is phrased.

#### Scenario: The submitter reports success and the chain agrees

- **GIVEN** a submitted payment whose transaction the chain records as
  successful
- **WHEN** the chain is read
- **THEN** the payment is reported successful, carrying the transaction's
  identifier

#### Scenario: The submitter reports success and the chain does not agree

- **GIVEN** a submitted payment reported as successful by its submitter
- **WHEN** the chain does not record that transaction as successful
- **THEN** the payment is not reported successful, and the disagreement is the
  stated reason

#### Scenario: The chain cannot be read

- **WHEN** the chain cannot be reached to confirm a settlement
- **THEN** the payment is not reported successful, and the answer distinguishes
  "could not confirm" from "did not happen"

### Requirement: Every wait ends

Every wait during a payment SHALL be bounded by an overall deadline owned by
this project, whether or not the library performing the wait has a limit of its
own. No wait SHALL be expressed as a loop that can repeat without a bound.

#### Scenario: A settlement that never finalises

- **GIVEN** a payment whose settlement does not finalise
- **WHEN** the project's deadline passes
- **THEN** waiting stops and the payment is reported as unconfirmed with a
  reason, rather than waiting on the library's own limit

#### Scenario: Confirmation is checked repeatedly

- **WHEN** confirmation requires asking the chain more than once
- **THEN** the asking is bounded, and the bound is reached in finite time even
  if every answer is inconclusive

### Requirement: A payment failure is a value, not an interruption

Every way a payment can fail — a refused demand, a rejected transaction, an
unreachable chain, an expired deadline — SHALL be reported as a value
describing what happened. A failure SHALL NOT be raised as an error that
interrupts the caller, and SHALL NOT be reported as a successful payment.

#### Scenario: Each failure answered as a value

- **WHEN** a payment fails in any of these ways
- **THEN** the answer says the payment failed and why, and nothing was raised
  as an error

#### Scenario: An outage is not a verdict

- **GIVEN** a payment that could not be attempted because a service was
  unreachable
- **WHEN** the outcome is examined
- **THEN** it is distinguishable from a payment that was attempted and refused
