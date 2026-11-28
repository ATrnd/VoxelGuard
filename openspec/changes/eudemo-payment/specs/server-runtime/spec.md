# Spec Delta

## ADDED Requirements

### Requirement: The server pays for an order when asked

The server SHALL offer a request that takes the reference of an order and the
agent to be paid, and answers with a payment outcome. Whether the payment
happened SHALL be the server's own finding, established from the chain.

#### Scenario: Asking for an order to be paid

- **GIVEN** an order and an agent already established as legit
- **WHEN** the server is asked to pay for that order
- **THEN** it answers with the outcome of the payment, carrying the
  transaction's identifier when it succeeded and a reason when it did not

#### Scenario: A request carrying its own answer

- **WHEN** a paying request carries any field that would assert the outcome —
  a success, a transaction identifier, a settled flag
- **THEN** the request is rejected rather than ignored, so nothing can be
  submitted that looks like a receipt

#### Scenario: A request the server cannot make sense of

- **WHEN** a paying request is malformed or names no order
- **THEN** it is rejected before anything is signed or submitted, and the
  rejection says what was wrong with the request rather than reporting a
  failed payment

### Requirement: A paying request carries no key and no account

The keys and accounts a payment is made with SHALL be the server's settings
alone. A paying request SHALL NOT carry a key, an account address, or a choice
of who pays, and a request carrying one SHALL be rejected rather than ignored.
The browser SHALL hold no key at any point.

#### Scenario: A request naming its own payer

- **WHEN** a paying request carries an account address or a key
- **THEN** it is rejected, and nothing it named is used

#### Scenario: Where the payer comes from

- **WHEN** the server pays for an order
- **THEN** the paying account and the fee-paying account are taken from its
  settings, so the browser cannot influence either

### Requirement: Paying requires its accounts and keys to be configured

The server SHALL require settings naming the account that pays, the account that
pays the chain fee, and a signing key for each. Any of them absent or malformed
SHALL stop the server from starting, and the refusal SHALL name the settings
without reporting what any of them contained.

#### Scenario: Starting without a key

- **GIVEN** a server whose paying or fee-paying key is absent or malformed
- **WHEN** it starts
- **THEN** it refuses to listen and names the settings that are wrong

#### Scenario: Refusing without leaking

- **WHEN** the server refuses to start because a key is malformed
- **THEN** the refusal names the setting only, and no part of the key's content
  appears in the output
