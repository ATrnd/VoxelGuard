# Spec Delta

## ADDED Requirements

### Requirement: The token id the registry named is carried into the answer

When the registry names the agent's token id, the badge check SHALL carry that
id into the verification result it answers with, rather than establishing it and
dropping it. The id SHALL remain the registry's answer to a question about a
claim, and SHALL NOT become a second way of choosing where a payment goes.

#### Scenario: A registered agent

- **WHEN** the registry is asked about a claimed token it has a record of
- **THEN** the token id it names is carried into the result

#### Scenario: Nothing claimed, nothing named

- **WHEN** nothing is claimed, so the registry is never asked
- **THEN** the result carries no token id

#### Scenario: The payee is still not taken from it

- **WHEN** an agent is paid
- **THEN** the account paid is still the wallet the registry answers with for
  that agent, and never the token id a verdict reported
