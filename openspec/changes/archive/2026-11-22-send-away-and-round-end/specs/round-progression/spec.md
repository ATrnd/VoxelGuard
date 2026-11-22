# Spec Delta

## MODIFIED Requirements

### Requirement: A round starts in a known, identical state

The game core SHALL be able to produce the starting state for a round from its
round number alone, so that the real game and every test begin a round the same
way.

#### Scenario: Starting a round

- **WHEN** the starting state for a round is produced
- **THEN** it is on the first step, no service has been chosen, no agents are
  present, and no delivery has been collected

## ADDED Requirements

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

### Requirement: A round can finish with or without a delivery, and records which

A round SHALL be able to finish whether or not a delivery was collected, and the
round SHALL record whether one was. The record SHALL survive the agent that
collected it being sent away.

#### Scenario: Finishing after catching every impostor

- **GIVEN** a round, past picking, in which every agent failed verification or
  was sent away and nothing was paid
- **WHEN** the round finishes
- **THEN** it is accepted, and the round records that no delivery was collected

#### Scenario: Finishing after a successful order

- **GIVEN** a round in which a delivery was collected and that agent was then
  sent away
- **WHEN** the round finishes
- **THEN** it is accepted, and the round still records that a delivery was
  collected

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

## REMOVED Requirements

### Requirement: An event whose rules are not yet defined is refused

**Reason**: It was a placeholder with a deliberate expiry, refusing the two
events whose rules this change now defines. Sending an agent away and finishing
a round are both governed by real requirements above, so no event kind is left
without a rule and the placeholder reason code has nothing left to report.

**Migration**: None needed for callers — both events move from always refused to
governed by the rules above. The reason code is removed from the fixed set, and
the two tests that asserted the placeholder refusal are replaced by tests of the
real rules rather than deleted.
