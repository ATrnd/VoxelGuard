# Spec Delta

## ADDED Requirements

### Requirement: The harness can verify against the stand-in or the real thing

The harness SHALL let whoever is running it choose whether verification is
answered by the stand-in or by the real service, with payment and delivery still
answered by stand-ins either way.

#### Scenario: Choosing the stand-in

- **GIVEN** the harness set to verify against the stand-in
- **WHEN** an agent is verified
- **THEN** the answer is the configured one, with nothing leaving the machine

#### Scenario: Choosing the real service

- **GIVEN** the harness set to verify against the real service, and that service
  running
- **WHEN** an agent whose badge is valid is verified
- **THEN** the answer says it passed, revealing legit

#### Scenario: A whole round against the real check

- **GIVEN** the harness set to verify against the real service
- **WHEN** a round is played from request to a collected delivery
- **THEN** the verification was real and the payment and delivery were stood in,
  so a whole round can be watched before a payment service exists

#### Scenario: The real service is not running

- **GIVEN** the harness set to verify against the real service, which is not
  running
- **WHEN** an agent is verified
- **THEN** the round shows the check as unavailable and the agent is not branded
- **AND** the harness keeps working, so the stand-in can be chosen instead

### Requirement: A request the harness got wrong is in the activity list

When verification fails because the request itself was wrong, the harness SHALL
show that in its activity list, distinctly from the service being unavailable.

#### Scenario: Reading the log after a bad request

- **GIVEN** a verification refused because the request was malformed
- **WHEN** the activity list is read
- **THEN** it says the request was wrong, not merely that the check could not be
  run
