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
- **THEN** it is on the first step, no service has been chosen, no agents are
  present, and no order has been placed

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

### Requirement: The round state is plain, recordable data

The round state SHALL be read-only and consist only of text, numbers, true or
false, nothing, lists and plain groupings of those, so it can be written to the
log alongside the events that produced it.

#### Scenario: Writing a round down and reading it back

- **GIVEN** any round state
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original

### Requirement: Any agent present can be sent away at any time

An agent that is present SHALL be able to be sent away whatever the round's
current step and whatever that agent's status, including an agent that has been
paid but whose delivery has not been collected. No condition SHALL block
sending an agent away.

#### Scenario: Dismissing an agent that has just arrived

- **GIVEN** an agent that has arrived and nothing more
- **WHEN** the player sends that agent away
- **THEN** it is accepted

#### Scenario: Dismissing an agent mid-verification

- **GIVEN** an agent whose verification has started
- **WHEN** the player sends that agent away
- **THEN** it is accepted, because nothing blocks a dismissal

#### Scenario: Dismissing a paid agent whose delivery has not been collected

- **GIVEN** an agent that has been paid, whose delivery has not been collected
- **WHEN** the player sends that agent away
- **THEN** it is accepted, because the player is in full control of who stays

#### Scenario: Dismissing an agent the round has never seen

- **WHEN** an agent not present in the round is sent away
- **THEN** it is refused because that agent is not present

### Requirement: Sending away is the only way an agent leaves

An agent SHALL leave the round only by being sent away by the player. No event
and no rule SHALL remove an agent from the round on its own, including after a
delivery has been collected.

#### Scenario: A collected delivery does not dismiss the agent

- **GIVEN** an agent whose delivery has been collected
- **WHEN** the round is examined
- **THEN** that agent is still present, waiting for the player to send it away

### Requirement: A sent-away agent is gone for the rest of the round

Once an agent has been sent away, every later event naming that agent SHALL be
refused for the remainder of the round, and the refusal SHALL say that the agent
was sent away rather than that it was never there.

#### Scenario: A verification result arriving after a dismissal

- **GIVEN** an agent that was sent away while its verification was running
- **WHEN** a result for that agent's verification arrives afterwards
- **THEN** it is refused because that agent was sent away

#### Scenario: Dismissing the same agent twice

- **GIVEN** an agent that has already been sent away
- **WHEN** the player sends that agent away again
- **THEN** it is refused because that agent was already sent away

#### Scenario: Telling a dismissal apart from never having met

- **GIVEN** one agent that was sent away and another the round never met
- **WHEN** an event names each of them in turn
- **THEN** the two refusals differ, so the round can say which happened

### Requirement: Dismissing the agent in play returns the round to picking

When the agent that is being picked or verified is sent away and other agents
are still present, the round SHALL return to the picking step so the player can
choose someone else and the round never gets stuck.

#### Scenario: Dismissing the agent being verified, with others waiting

- **GIVEN** an agent being verified and another agent that has arrived
- **WHEN** the player sends the agent being verified away
- **THEN** it is accepted, and the round is back to picking an agent

#### Scenario: Picking someone else afterwards

- **GIVEN** a round returned to picking after the agent in play was dismissed
- **WHEN** another agent that has arrived is picked
- **THEN** it is accepted, so the round continues

#### Scenario: Dismissing the last agent

- **GIVEN** an agent in play and nobody else present
- **WHEN** the player sends that agent away
- **THEN** it is accepted, and the round stays where it is rather than returning
  to picking, because there is nobody to pick

### Requirement: A round can finish only once everyone has been sent away

A round SHALL be able to finish only when no agents remain present. While any
agent is still present the attempt SHALL be refused.

#### Scenario: Finishing with agents still present

- **GIVEN** a round in which at least one agent is still present
- **WHEN** an event says the round finished
- **THEN** it is refused because agents are still present

#### Scenario: Finishing once everyone has gone

- **GIVEN** a round, past picking, in which every agent has been sent away
- **WHEN** an event says the round finished
- **THEN** it is accepted, and the round reads as finished

### Requirement: A round cannot finish before it has reached picking an agent

A round SHALL NOT finish before the picking step has been reached, so a round
that has not yet met anybody cannot be finished straight away.

#### Scenario: Finishing immediately

- **GIVEN** a round that has only just been requested, with nobody present
- **WHEN** an event says the round finished
- **THEN** it is refused because the round has not reached picking an agent

#### Scenario: Finishing while still choosing a service

- **GIVEN** a round in which a service has not yet been chosen
- **WHEN** an event says the round finished
- **THEN** it is refused for the same reason, not merely because nobody is
  present

### Requirement: A finished round accepts nothing further

Once a round has finished, every later event for that round SHALL be refused,
and the refusal SHALL say the round has already finished.

#### Scenario: Anything at all after the end

- **GIVEN** a round that has finished
- **WHEN** any event for that round is applied, including another saying it
  finished
- **THEN** it is refused because the round has already finished

#### Scenario: The reason is about the round, not the event

- **GIVEN** a round that has finished
- **WHEN** an event that would have been refused for another reason is applied
- **THEN** the refusal still says the round has already finished, because that
  is checked first

### Requirement: The game can say who may be sent away and whether the round can finish

The game core SHALL be able to answer, from the round alone, which agents can be
sent away right now and whether the round can finish right now, so that nothing
outside the game core re-derives either rule.

#### Scenario: Asking who can be sent away

- **GIVEN** a round with some agents present and some already sent away
- **WHEN** the game core is asked which agents can be sent away now
- **THEN** it names exactly the agents still present, whatever their status

#### Scenario: Asking whether the round can finish, while agents remain

- **GIVEN** a round with at least one agent still present
- **WHEN** the game core is asked whether the round can finish now
- **THEN** the answer is no

#### Scenario: Asking whether the round can finish, once everyone has gone

- **GIVEN** a round, past picking, with every agent sent away
- **WHEN** the game core is asked whether the round can finish now
- **THEN** the answer is yes

#### Scenario: The answers agree with what is accepted

- **GIVEN** any round
- **WHEN** the helpers are compared with what applying the matching event
  actually does
- **THEN** they agree, because both read the same rules

### Requirement: A round records the order its payment created, if any

A round SHALL record the reference of the order its payment created, and SHALL
record that no order was placed when no payment went through. The record SHALL
survive the agent that was paid being sent away.

#### Scenario: Finishing after catching every impostor

- **GIVEN** a round, past picking, in which every agent failed verification or
  was sent away and nothing was paid
- **WHEN** the round finishes
- **THEN** it is accepted, and the round records that no order was placed

#### Scenario: Finishing after a successful payment

- **GIVEN** a round in which a payment went through and that agent was then sent
  away
- **WHEN** the round finishes
- **THEN** it is accepted, and the round still records the order that payment
  created

### Requirement: A round never waits for its order

A round SHALL be able to finish while the order it created is still running, and
a new round SHALL be able to begin immediately. Nothing about a round SHALL
depend on a delivery having arrived or been collected.

#### Scenario: Finishing with a delivery still on its way

- **GIVEN** a round whose payment created an order that has not been delivered
- **WHEN** every agent is sent away and the round finishes
- **THEN** it is accepted, and the order is untouched

#### Scenario: Starting the next round straight away

- **GIVEN** a round that has just finished with its order still running
- **WHEN** a new round is started
- **THEN** it begins normally, with its own starting state

#### Scenario: Deliveries are not the round's business

- **WHEN** a delivery or a collection is offered to the round's decision
- **THEN** the game core does not accept it, because those belong to the order

### Requirement: A payment that did not go through is not the round's payment

A payment that failed SHALL NOT count as the round's one payment, SHALL change
nothing about the round, and SHALL leave the player free to pay again.

#### Scenario: A payment that failed

- **GIVEN** a round at the paying step
- **WHEN** a payment for the verified agent fails
- **THEN** it is accepted, and the round records no order and no agent as paid

#### Scenario: Paying again after a failure

- **GIVEN** a round in which a payment failed
- **WHEN** a payment for the verified agent is made again and goes through
- **THEN** it is accepted, because the failure did not use up the round's one
  payment

#### Scenario: Still only one payment that went through

- **GIVEN** a round in which a payment has gone through
- **WHEN** another payment is applied
- **THEN** it is refused because the round is already paid, exactly as before
