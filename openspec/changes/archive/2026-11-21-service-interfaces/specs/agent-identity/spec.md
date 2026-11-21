# Spec Delta

## ADDED Requirements

### Requirement: Exactly one operation establishes an agent's role

The game core SHALL provide exactly one operation that establishes an agent's
role, and it SHALL require a verification result that revealed one. The
operation SHALL produce a new agent and SHALL leave the original agent
unchanged.

#### Scenario: Establishing a role from a passed verification

- **GIVEN** an agent whose role is not yet established, and a verification
  result that passed
- **WHEN** the role is established from that result
- **THEN** a new agent is produced whose role reads legit

#### Scenario: Establishing a role from a failed verification

- **GIVEN** an agent whose role is not yet established, and a verification
  result that failed revealing villain
- **WHEN** the role is established from that result
- **THEN** a new agent is produced whose role reads villain

#### Scenario: The original agent is untouched

- **GIVEN** an agent whose role is not yet established
- **WHEN** its role is established from a verification result
- **THEN** the agent value held before still reads as not yet established

#### Scenario: Nothing but a revealing result will do

- **WHEN** anything tries to establish a role without a verification result that
  revealed one — including from a result that says the check was unavailable
- **THEN** the game core does not accept it
