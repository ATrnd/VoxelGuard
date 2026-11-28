# Spec Delta

## ADDED Requirements

### Requirement: The server reports an order's payment without paying for it

The server SHALL offer a request that takes the reference of an order and
answers with that order's payment outcome. It SHALL establish the answer from
what it recorded and, where that is not yet settled, from the chain. It SHALL
NOT submit anything, sign anything, or make a payment.

#### Scenario: Asking about a settled payment

- **GIVEN** an order whose payment the chain records as successful
- **WHEN** the server is asked about it
- **THEN** the answer says it was paid, carrying the transaction's identifier

#### Scenario: Asking about a payment the chain has since settled

- **GIVEN** an order whose payment was recorded as submitted and unconfirmed
- **WHEN** the server is asked about it and the chain now records it as
  successful
- **THEN** the answer says it was paid
- **AND** what the server recorded is brought up to date, so the next answer
  needs no second look at the chain

#### Scenario: Asking about a payment the chain rejected

- **GIVEN** an order whose transaction the chain records as rejected
- **WHEN** the server is asked about it
- **THEN** the answer says the payment failed

#### Scenario: Asking about one still not confirmed

- **WHEN** the server is asked about an order whose payment is still
  unconfirmed
- **THEN** the answer says it is pending, carrying the transaction's identifier

#### Scenario: Asking never pays

- **WHEN** the server is asked about any order, whatever the answer
- **THEN** nothing is submitted and nothing is signed

#### Scenario: Asking about an order nobody paid for

- **WHEN** the server is asked about an order it has no payment recorded for
- **THEN** the answer says so, and is distinguishable from a payment that failed

#### Scenario: Asking when the record cannot be read

- **WHEN** what the server recorded cannot be read
- **THEN** the answer says the payment could not be established, and does not
  claim the order was never paid for

### Requirement: A request to report a payment carries only the order

The request SHALL accept the order's reference and nothing else. A request
carrying any other field — an outcome, a transaction, an amount, an account, a
key, a verdict — SHALL be rejected rather than ignored.

#### Scenario: A request carrying its own answer

- **WHEN** the request carries an outcome or a transaction
- **THEN** it is rejected rather than ignored, so nothing can be submitted that
  looks like a receipt

#### Scenario: A request carrying a key or an account

- **WHEN** the request carries a key or an account address
- **THEN** it is rejected, and nothing it named is used

#### Scenario: A request that makes no sense

- **WHEN** the request is malformed or names no order
- **THEN** it is rejected before anything is read, and the rejection says what
  was wrong with the request rather than reporting a payment
