# Spec Delta

## ADDED Requirements

### Requirement: The registry is asked where to pay an agent

Establishing where to pay an agent SHALL be a question put to the registry about
that agent's own payment-routing wallet. The answer SHALL be a value, whether a
wallet, no wallet, or an outage, and SHALL NOT be raised as an error.

#### Scenario: An agent with a payment wallet

- **WHEN** the registry is asked where to pay an agent that has a payment wallet
- **THEN** the answer carries that wallet's account address

#### Scenario: An agent with no payment wallet

- **WHEN** the registry is asked about an agent whose payment wallet is unset
- **THEN** the answer says there is no wallet, and this is not expressed as a
  failure of the agent's badge

#### Scenario: The registry cannot be reached

- **WHEN** the registry cannot be reached
- **THEN** the answer says so, and is distinguishable from an agent that was
  asked about and has no wallet

### Requirement: An unset payment wallet is not a verdict about the agent

Whether an agent has a payment wallet SHALL NOT change the verdict on its badge.
An agent with a valid badge and no payment wallet SHALL still be established as
legit, and SHALL merely be unpayable.

#### Scenario: A legit agent with nowhere to pay

- **GIVEN** an agent whose badge is valid and whose payment wallet is unset
- **WHEN** its badge is checked
- **THEN** it is established as legit, and the absence of a wallet is reported
  separately from the verdict

### Requirement: The payment wallet is never inferred from the owner

The payment-routing wallet SHALL be taken only from the registry's answer about
the wallet. It SHALL NOT be substituted with the agent's owner account, or with
any other address that happens to be at hand, even when the two are known to be
equal.

#### Scenario: Owner and wallet differ

- **GIVEN** an agent whose payment wallet differs from its owner account
- **WHEN** where to pay it is established
- **THEN** the payment wallet is used and the owner account is not

#### Scenario: Owner and wallet coincide

- **GIVEN** an agent whose payment wallet and owner account hold the same
  address
- **WHEN** where to pay it is established
- **THEN** the value still comes from the wallet answer, so a test with equal
  values cannot pass an implementation that reads the owner
