# Spec Delta

## ADDED Requirements

### Requirement: The server verifies an agent when asked, and decides it itself

The server SHALL offer a request that takes an agent's claimed on-chain token,
or the absence of one, and answers with a verification result. The verdict SHALL
be the server's own, established from the registry.

#### Scenario: Asking for an agent to be verified

- **GIVEN** the server running and an agent's claimed token
- **WHEN** verification is requested for it
- **THEN** the answer is a verification result

#### Scenario: Asking about an agent that claims nothing

- **GIVEN** a request that says the agent claims no token
- **WHEN** verification is requested
- **THEN** the answer is a verification result, reached without the registry
  being asked

### Requirement: A verification request may say nothing but what the agent claims

The request SHALL accept the claimed token and nothing else. A request carrying
any other field — a role, an outcome, a set of checks — SHALL be rejected rather
than ignored, so that nothing can be submitted that looks like a verdict.

#### Scenario: Somebody sending in a verdict

- **GIVEN** a request that includes a role or an outcome alongside the claimed
  token
- **WHEN** the server receives it
- **THEN** it is rejected, and no verification is performed

#### Scenario: Somebody sending extra fields

- **GIVEN** a request carrying a field the server does not expect
- **WHEN** the server receives it
- **THEN** it is rejected rather than ignored, because quietly dropping it would
  hide a misunderstanding

#### Scenario: A request with nothing in it

- **GIVEN** a request that does not say what the agent claims, one way or the
  other
- **WHEN** the server receives it
- **THEN** it is rejected as malformed

### Requirement: A malformed verification request is answered without any outside call

A request the server cannot make sense of SHALL be rejected before the registry
is asked. The rejection SHALL say what was wrong with the request and SHALL NOT
be phrased as a verdict about an agent.

#### Scenario: A claim of the wrong shape

- **GIVEN** a request whose claimed token is not of the expected form
- **WHEN** the server receives it
- **THEN** it is rejected, nothing outside is called, and the answer is not a
  verification result

#### Scenario: Telling the two apart

- **GIVEN** a rejected request and a verification that came back unavailable
- **WHEN** the two answers are compared
- **THEN** they are plainly different: one says the request was wrong, the other
  says the check could not be run
