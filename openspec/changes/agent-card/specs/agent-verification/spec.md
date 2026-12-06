# Spec Delta

## ADDED Requirements

### Requirement: A verdict names the agent it is about

A passed or failed verification result SHALL carry the agent's registry token
id when the registry named one, and nothing where it did not, so that whoever
shows a verdict names the agent from the answer rather than from its own
records. The id SHALL be the registry's, never the asker's claim echoed back.

#### Scenario: An agent the registry named

- **GIVEN** an agent whose claimed token the registry has a record of
- **WHEN** its verification answers
- **THEN** the answer carries that agent's registry token id

#### Scenario: An agent that claimed nothing

- **GIVEN** an agent that claims no on-chain token
- **WHEN** its verification answers
- **THEN** the answer carries no token id, because no registry was asked

#### Scenario: A claim the registry has no record of

- **GIVEN** a claimed token the registry has no record of
- **WHEN** its verification answers
- **THEN** the answer carries no token id, so a claim nobody confirmed is never
  reported as an identity

#### Scenario: Still plain, recordable data

- **GIVEN** a verification result carrying a token id
- **WHEN** it is written down as text and read back
- **THEN** it is identical to the original

### Requirement: An answer that reached no verdict names no agent

An unavailable result SHALL carry no token id, for the same reason it carries no
checks and no role: there is to be nothing in it to work an identity out of.

#### Scenario: An outage names nobody

- **GIVEN** a verification that came back unavailable
- **WHEN** the result is examined
- **THEN** it carries no token id

#### Scenario: An outage that tries to carry one

- **GIVEN** a reply that says the check could not be run but names a token id
  anyway
- **WHEN** it comes back
- **THEN** no token id is taken from it
