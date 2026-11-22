# round-progression Specification

## Purpose

Describes what may happen when in a round: which event is allowed in which
phase and for which agent, what the round looks like afterwards, and why an
event was refused. This is where the game's core rules are enforced.

## Requirements

### Requirement: A round starts in a known, identical state

The game core SHALL be able to produce the starting state for a round from its
round number alone, so that the real game and every test begin a round the same
way.

#### Scenario: Starting a round

- **WHEN** the starting state for a round is produced
- **THEN** it is on the first step, no service has been chosen, and no agents
  are present

### Requirement: Deciding never changes the round it was given

Deciding whether an event is allowed SHALL leave the state it was given exactly
as it was. An accepted event SHALL produce a new state; a refusal SHALL be an
answer, never an interruption.

#### Scenario: An accepted event

- **GIVEN** a round state and an event that is allowed
- **WHEN** the event is applied
- **THEN** a new state is produced
- **AND** the state that was passed in still reads exactly as it did

#### Scenario: A refused event

- **GIVEN** a round state and an event that is not allowed
- **WHEN** the event is applied
- **THEN** the answer says it was refused and why
- **AND** nothing is raised as an error, and the state passed in is unchanged

### Requirement: Every refusal names a reason from a fixed set

A refusal SHALL carry a reason chosen from a fixed, known set of reasons. A
refusal SHALL NOT carry free-form text in place of a reason.

#### Scenario: Reading why an event was refused

- **GIVEN** any refused event
- **WHEN** the answer is examined
- **THEN** it names one reason from the known set, which can be recorded as it
  stands and later shown to the player in friendlier words

### Requirement: An event for a different round is refused

An event whose round number differs from the state's round SHALL be refused.

#### Scenario: An event from another round

- **GIVEN** a round in progress
- **WHEN** an event belonging to a different round number is applied
- **THEN** it is refused for being the wrong round, whatever else it says

### Requirement: An event belonging to a later step is refused

An event that belongs to a step later than the round's current step SHALL be
refused. An event belonging to the current step or an earlier one SHALL NOT be
refused for that reason.

#### Scenario: Running ahead

- **GIVEN** a round whose player is still choosing a service
- **WHEN** a payment event is applied
- **THEN** it is refused for being out of order

#### Scenario: Something that belongs to an earlier step

- **GIVEN** a round that has moved on to verifying
- **WHEN** another agent arrives, which belongs to the picking step
- **THEN** it is not refused for being out of order, because agents may still
  arrive

### Requirement: Only an agent that has arrived can be picked or verified

An agent SHALL be picked or verified only if that agent is present in the round
and in a state that allows it. An event naming an agent the round has never
seen SHALL be refused.

#### Scenario: Picking an agent nobody has met

- **GIVEN** a round in progress
- **WHEN** an agent not present in the round is picked
- **THEN** it is refused because that agent is not present

#### Scenario: Picking an agent that has arrived

- **GIVEN** an agent that has arrived
- **WHEN** that agent is picked
- **THEN** it is accepted, and the round moves on to verifying

#### Scenario: Picking an agent already judged

- **GIVEN** an agent whose verification already failed
- **WHEN** that agent is picked again
- **THEN** it is refused, because a caught agent is not re-picked

### Requirement: A verification outcome is only accepted after that agent's verification started

An event reporting that a verification finished, or that it could not be run,
SHALL be accepted only if a verification was started for that same agent and
has not yet concluded.

#### Scenario: An outcome out of nowhere

- **GIVEN** an agent whose verification was never started
- **WHEN** an event says that agent's verification finished
- **THEN** it is refused, because no verification was started for that agent

#### Scenario: An outcome for the agent being verified

- **GIVEN** an agent whose verification has started
- **WHEN** an event says that agent's verification passed
- **THEN** it is accepted

### Requirement: Payment is only accepted for the agent whose verification passed this round

A payment SHALL be accepted only for an agent whose verification passed in this
round. A payment naming an agent that is unverified, whose verification failed,
or whose check could not be run SHALL be refused.

#### Scenario: Paying the agent that passed

- **GIVEN** an agent whose verification passed in this round
- **WHEN** a payment for that agent is applied
- **THEN** it is accepted

#### Scenario: Paying someone else

- **GIVEN** a round where one agent passed verification and another did not
- **WHEN** a payment for the other agent is applied
- **THEN** it is refused because that agent is not verified

#### Scenario: Paying an agent whose check could not be run

- **GIVEN** an agent whose verification came back unavailable
- **WHEN** a payment for that agent is applied
- **THEN** it is refused because that agent is not verified

### Requirement: Only one payment per round

A second payment in the same round SHALL be refused, whichever agent it names.

#### Scenario: Paying twice

- **GIVEN** a round in which a payment has already been made
- **WHEN** another payment is applied
- **THEN** it is refused because the round is already paid

### Requirement: A check that could not be run leaves the agent unverified

An event saying a verification could not be run SHALL leave that agent
unverified, SHALL NOT record any verdict about it, and SHALL allow verification
to be started for that agent again.

#### Scenario: The check could not run

- **GIVEN** an agent whose verification has started
- **WHEN** an event says the check could not be run
- **THEN** it is accepted, and that agent is recorded as neither passed nor
  failed

#### Scenario: Trying again after an outage

- **GIVEN** an agent whose check could not be run
- **WHEN** a verification is started for that agent again
- **THEN** it is accepted, because the outage was not a verdict

#### Scenario: An outage still does not permit payment

- **GIVEN** an agent whose check could not be run
- **WHEN** a payment for that agent is applied
- **THEN** it is refused, exactly as for any unverified agent

### Requirement: A failed verification returns the round to picking an agent

When a verification fails, the round SHALL return to the picking step, so the
player can pick another agent that has arrived and the round never gets stuck.

#### Scenario: Catching a villain

- **GIVEN** an agent being verified
- **WHEN** that agent's verification fails
- **THEN** it is accepted, and the round is back to picking an agent

#### Scenario: Picking someone else afterwards

- **GIVEN** a round returned to picking after a failed verification, with
  another agent that has arrived
- **WHEN** that other agent is picked
- **THEN** it is accepted, so the round continues rather than dead-ending

### Requirement: A delivery only follows a payment, and collecting only follows a delivery

A delivery SHALL be accepted only after a payment in this round, and a
collection SHALL be accepted only after a delivery in this round.

#### Scenario: A delivery before any payment

- **GIVEN** a round in which nothing has been paid
- **WHEN** a delivery is applied
- **THEN** it is refused because nothing has been paid

#### Scenario: A delivery after payment

- **GIVEN** a round in which a payment has been made
- **WHEN** the delivery is applied
- **THEN** it is accepted

#### Scenario: Collecting before anything arrived

- **GIVEN** a round in which no delivery has arrived
- **WHEN** a collection is applied
- **THEN** it is refused because nothing has been delivered

#### Scenario: Collecting after the delivery arrived

- **GIVEN** a round in which the delivery has arrived
- **WHEN** the collection is applied
- **THEN** it is accepted

### Requirement: An event whose rules are not yet defined is refused

For an event kind whose rules this capability does not yet define, the answer
SHALL be a refusal naming that no rule is defined for it. Such an event SHALL
NOT be accepted with the round left unchanged.

#### Scenario: Sending an agent away

- **GIVEN** a round in progress
- **WHEN** an agent is sent away
- **THEN** it is refused on the grounds that no rule is defined for it yet,
  rather than quietly doing nothing

#### Scenario: Finishing a round

- **GIVEN** a round in progress
- **WHEN** an event says the round finished
- **THEN** it is refused on the grounds that no rule is defined for it yet, so
  a round can never be recorded as finished without one

### Requirement: The round state is plain, recordable data

The round state SHALL be read-only and consist only of text, numbers, true or
false, nothing, lists and plain groupings of those, so it can be written to the
log alongside the events that produced it.

#### Scenario: Writing a round down and reading it back

- **GIVEN** any round state
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original
