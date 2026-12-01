# x402-payment Specification

## Purpose

Paying for an order with real EUDemo over the x402 protocol on Concordium: how a
price is stated, which assets a payer accepts, the payment round trip and its
headers, who pays the chain fee, and how settlement is established as fact
rather than taken on the facilitator's word.

## Requirements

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

### Requirement: The payer, the merchant and the facilitator are separate parties

The party that pays, the party that demands payment for a resource, and the
party that submits the transaction to the chain SHALL be separate, and SHALL
communicate with one another over HTTP using the payment protocol. They SHALL
NOT be collapsed into one another or reach each other by internal call.

#### Scenario: Each party reached over the protocol

- **WHEN** a payment is made
- **THEN** the payer reaches the merchant over HTTP, and the transaction is
  submitted by the facilitator, each addressable independently of the others

#### Scenario: One party replaced

- **GIVEN** any one of the three parties
- **WHEN** it is replaced by another implementation answering the same protocol
- **THEN** the others are unchanged, because nothing bypassed the protocol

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

### Requirement: An unconfirmed settlement is pending, never failed

A settlement that was submitted but not confirmed within the deadline SHALL be
reported as pending with an unknown result, carrying the transaction's
identifier. It SHALL NOT be reported as a failure, and SHALL NOT be reported as
a success. A payment that did go through SHALL never be reported as failed.

#### Scenario: The deadline passes with no answer

- **GIVEN** a submitted payment whose transaction the chain has not yet recorded
- **WHEN** the confirmation deadline passes
- **THEN** the payment is reported pending and unknown, carrying the
  transaction's identifier, and is not reported as failed

#### Scenario: Resolving a pending payment later

- **GIVEN** a payment recorded as pending and unknown, with its transaction's
  identifier
- **WHEN** the chain is read again
- **THEN** the payment is resolved to settled or not settled from what the chain
  says, without submitting anything further

#### Scenario: A failure is only ever a payment that did not move value

- **WHEN** a payment is reported as failed
- **THEN** no transaction of that payment was submitted, or the chain records
  that transaction as rejected — a failure is never merely the absence of an
  answer

### Requirement: A payment is recorded before it is submitted

A record of a payment SHALL be written to durable storage before the
transaction is submitted, and SHALL survive the process stopping. An order
SHALL NOT be paid a second time, whether the second attempt arrives while the
first is in flight, after it settled, or after a restart.

#### Scenario: Recorded before anything is submitted

- **WHEN** a payment is about to be submitted
- **THEN** a record of it exists in durable storage first, carrying the order it
  pays

#### Scenario: A second attempt on a settled order

- **GIVEN** an order whose payment settled
- **WHEN** a payment is attempted for that order again
- **THEN** it is refused, and nothing is submitted

#### Scenario: A second attempt while the first is in flight

- **GIVEN** an order whose payment has been submitted and not yet confirmed
- **WHEN** a payment is attempted for that order again
- **THEN** it is refused, and nothing is submitted

#### Scenario: A restart between recording and settling

- **GIVEN** a payment recorded as submitted, and a process that stopped before
  confirming it
- **WHEN** the process starts again and a payment is attempted for that order
- **THEN** it is refused as already attempted, and the recorded payment is
  resolved by reading the chain rather than by submitting again

### Requirement: A payment is capped and checked against the balance before signing

Before anything is signed, a payment SHALL be refused if its amount exceeds a
configured cap for a single payment, or if the paying account's balance of the
asset does not cover it. Both SHALL be established before signing, not inferred
from a failure afterwards.

#### Scenario: Above the per-payment cap

- **WHEN** a payment's amount exceeds the configured cap for one payment
- **THEN** it is refused before signing, and the reason names the cap without
  reporting the configured value

#### Scenario: More than the balance

- **GIVEN** a paying account whose balance of the asset is below the amount
- **WHEN** the payment is attempted
- **THEN** it is refused before signing, and the reason says the balance does
  not cover it

#### Scenario: The balance cannot be read

- **WHEN** the paying account's balance cannot be read
- **THEN** the payment is refused before signing, and the outcome is
  distinguishable from a balance that was read and found insufficient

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
