# Spec Delta

## ADDED Requirements

### Requirement: Asking across a network changes nothing about what an answer means

When the verification is performed elsewhere and the answer has to travel, a
result that cannot be obtained SHALL be unavailable with a reason. Being unable
to ask SHALL NOT produce a verdict of any kind.

#### Scenario: Nothing is listening

- **GIVEN** a verification that must be asked of something that is not running
- **WHEN** it is asked
- **THEN** the result is unavailable with a reason, revealing no role

#### Scenario: The answer never arrives

- **GIVEN** a verification that is asked but never answered
- **WHEN** the time allowed runs out
- **THEN** the result is unavailable, rather than the player waiting forever

#### Scenario: A refusal rather than an answer

- **GIVEN** a verification whose request is refused
- **WHEN** the refusal comes back
- **THEN** the result is unavailable, because a refusal says nothing about the
  agent

#### Scenario: A legit agent while the check is unreachable

- **GIVEN** an agent that really is legit, and a check that cannot be reached
- **WHEN** it is verified
- **THEN** the result is unavailable and the agent is not branded, which is the
  same rule as before and now holds across the network too

### Requirement: An answer is only believed if it is shaped like one

An answer SHALL be checked before it is believed: its outcome must be one the
game knows, a verdict must carry a role that agrees with that outcome, and an
answer that could not be run must carry no role. Anything else SHALL be treated
as not having been answered.

#### Scenario: Something that is not an answer at all

- **GIVEN** a reply that is not shaped like a verification result
- **WHEN** it comes back
- **THEN** it is treated as unavailable, not as a verdict

#### Scenario: An answer claiming an outcome the game does not know

- **GIVEN** a reply whose outcome is not passed, failed or unavailable
- **WHEN** it comes back
- **THEN** it is treated as unavailable

#### Scenario: An answer contradicting itself

- **GIVEN** a reply that says it passed but names a role other than legit, or
  says it failed and names legit
- **WHEN** it comes back
- **THEN** it is treated as unavailable, because a contradictory answer is not
  one the game may act on

#### Scenario: An outage that tries to carry a role

- **GIVEN** a reply that says the check could not be run but names a role anyway
- **WHEN** it comes back
- **THEN** no role is taken from it

### Requirement: Only what the check needs is sent

Asking for a verification SHALL send what the agent claims about itself on chain
and nothing more. Nothing about the agent that the check does not need SHALL
leave the browser.

#### Scenario: Verifying an agent

- **GIVEN** an agent with a name, a claimed service and a claimed on-chain token
- **WHEN** it is verified
- **THEN** only the claimed token is sent

#### Scenario: Nothing that could look like a verdict

- **WHEN** what is sent is examined
- **THEN** it contains no role and no outcome, so nothing could be mistaken for
  the asker supplying the answer

### Requirement: A request the asker got wrong is reported, not hidden

When a verification is refused because the request itself was wrong, the game
SHALL be told the check could not be run — and the mistake SHALL be made
visible to whoever is developing, rather than passing silently as an outage.

#### Scenario: Asking wrongly

- **GIVEN** a verification request that the check refuses as malformed
- **WHEN** the refusal comes back
- **THEN** the game is told the check could not be run
- **AND** the mistake is recorded where a developer will see it

#### Scenario: Telling the two apart while developing

- **GIVEN** a developer looking at why verification keeps failing
- **WHEN** the cause is a request the browser built wrongly
- **THEN** that is apparent, rather than looking like an unreliable service
