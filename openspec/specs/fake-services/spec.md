# fake-services Specification

## Purpose

Describes the stand-in verify, pay and deliver services used for tests and
development: what each configured agent does, how waiting is simulated without
real waiting, and the guarantee that none of this ever reaches players.

## Requirements

### Requirement: Each agent is configured to behave one way, every time

The stand-in services SHALL be configurable per agent as one of: legit, villain,
stranger, or unreachable. The same configuration SHALL always produce the same
answers, so a test never depends on timing or chance.

#### Scenario: A legit agent

- **GIVEN** an agent configured as legit
- **WHEN** it is verified
- **THEN** the verification passes, revealing legit

#### Scenario: A villain

- **GIVEN** an agent configured as a villain
- **WHEN** it is verified
- **THEN** the verification fails, revealing villain

#### Scenario: An unreachable service

- **GIVEN** an agent configured as unreachable
- **WHEN** it is verified
- **THEN** the answer says the check could not be run, revealing no role

#### Scenario: The same setup twice

- **GIVEN** two identically configured stand-ins
- **WHEN** the same agents are verified on each
- **THEN** the answers are identical

### Requirement: An agent with no on-chain record is a stranger

An agent whose claimed on-chain token is absent SHALL be verified as failed,
revealing stranger — never passed, and never unreachable. This SHALL hold
however the agent was otherwise configured.

#### Scenario: Verifying an agent that claims nothing on-chain

- **GIVEN** an agent whose claimed on-chain token is absent
- **WHEN** it is verified
- **THEN** the answer is failed, revealing stranger

#### Scenario: A missing token outranks the configuration

- **GIVEN** an agent configured as legit but claiming no on-chain token
- **WHEN** it is verified
- **THEN** the answer is still failed revealing stranger, because the absence of
  a record decides it

### Requirement: Payments and deliveries can be made to fail on purpose

The stand-ins SHALL be configurable to report a payment failure and to report a
delivery failure, each with a reason, so those paths can be exercised.

#### Scenario: A payment set to fail

- **GIVEN** a stand-in configured to fail payments
- **WHEN** a payment is attempted
- **THEN** it reports a failure with a reason, and no receipt

#### Scenario: A delivery set to fail

- **GIVEN** a stand-in configured to fail deliveries
- **WHEN** a delivery is attempted
- **THEN** it reports a failure with a reason, and no delivery

#### Scenario: A delivery that succeeds after being retried

- **GIVEN** a stand-in configured to fail a delivery once and then succeed
- **WHEN** the delivery is attempted a second time
- **THEN** it succeeds, so a retry can be exercised end to end

### Requirement: Waiting can be simulated without really waiting

The stand-ins SHALL accept an optional way to delay their answers, so that
behaviour depending on an answer not having arrived yet can be tested without a
test taking real time. Two ways of holding answers SHALL be available: one that
lets everything through from the moment it is released, and one that lets
through only what is waiting at that moment and then holds again, so a sequence
of answers can be watched one at a time.

#### Scenario: An answer that has not arrived yet

- **GIVEN** a stand-in whose answers are held back
- **WHEN** a verification is asked for
- **THEN** it is in progress and has not answered
- **AND** releasing it produces the answer immediately, with no real waiting

#### Scenario: Released once, open from then on

- **GIVEN** a stand-in holding its answers in the way that opens for good
- **WHEN** it is released and a further answer is then asked for
- **THEN** that answer arrives immediately, without being released again

#### Scenario: One answer at a time

- **GIVEN** a stand-in holding its answers in the way that holds again
- **WHEN** it is released, and a further answer is then asked for
- **THEN** the answer waiting at the time of the release arrived
- **AND** the further one is held back until it is released in its turn

#### Scenario: Releasing with nothing waiting

- **GIVEN** a stand-in holding its answers in the way that holds again, with
  nothing waiting
- **WHEN** it is released
- **THEN** nothing happens, and the next answer asked for is still held back

### Requirement: The stand-ins never reach players

The stand-in services SHALL live where the production build cannot include them,
and nothing outside development and tests SHALL be able to use them.

#### Scenario: Looking for them in what players receive

- **WHEN** the production build is searched for the stand-ins
- **THEN** none of them appears

#### Scenario: Trying to use one from the game

- **WHEN** any part of the game or the services tries to use a stand-in
- **THEN** it is not permitted, so a stand-in cannot be wired in by accident

### Requirement: The stand-ins mint no order references

The stand-in services SHALL NOT mint order references. Minting a reference
unique across sessions requires a clock or a source of randomness, and a
stand-in that behaved differently each time it ran would contradict the one
thing the stand-ins exist to guarantee.

#### Scenario: What the stand-ins supply

- **WHEN** the stand-in services are built
- **THEN** they supply no means of minting an order reference

#### Scenario: The stand-ins stay repeatable

- **GIVEN** the stand-ins configured the same way twice
- **WHEN** the same actions are taken against each
- **THEN** every answer they give is the same, and nothing in them varies with
  the time or with chance
