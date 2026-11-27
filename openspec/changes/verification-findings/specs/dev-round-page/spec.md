# Spec Delta

## ADDED Requirements

### Requirement: The harness shows why a verification turned out as it did

The agents readout SHALL show, beside each agent's status, what that agent's
most recent verification found: which check did not hold when it failed, or the
reason when it could not be run.

#### Scenario: An agent that failed

- **GIVEN** an agent whose verification failed because one check did not hold
- **WHEN** the agents readout is read
- **THEN** it shows that agent as failed and names the check that did not hold

#### Scenario: An agent that could not be checked

- **GIVEN** an agent whose verification came back unavailable
- **WHEN** the agents readout is read
- **THEN** it gives the reason and shows no checks

#### Scenario: An agent that passed

- **GIVEN** an agent whose verification passed
- **WHEN** the agents readout is read
- **THEN** it shows that it passed, with nothing presented as having failed

#### Scenario: An agent nobody has verified yet

- **GIVEN** an agent that has arrived and not been verified
- **WHEN** the agents readout is read
- **THEN** it shows the agent's status with no finding beside it

#### Scenario: Answering the question without the console

- **GIVEN** somebody watching a round who wants to know why an agent failed
- **WHEN** they read the page
- **THEN** the answer is on it, rather than only in the browser's console
