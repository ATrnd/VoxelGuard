# round-runtime Specification

## Purpose

Describes how a round is actually driven: the actions the player can take, how
each becomes game events, how the verify, pay and deliver services are called
and their answers fed back, which decisions each event is put to, and what
anyone watching is told.

## Requirements

### Requirement: The player's actions are the only way in

The runtime SHALL offer the player exactly these actions: request a round,
choose a service, pick an agent, verify an agent, pay an agent, send an agent
away, end the round, collect a delivery, and try a failed delivery again. Agents
arriving SHALL be supplied from outside; the runtime SHALL NOT decide who
arrives or how many.

#### Scenario: Playing a round

- **GIVEN** a runtime with a fresh round
- **WHEN** the player requests a round, chooses a service, and an agent arrives
- **THEN** each is accepted and the round moves on accordingly

#### Scenario: Nobody arrives on their own

- **GIVEN** a runtime that has been left alone
- **WHEN** the round is examined
- **THEN** no agent has arrived, because arrivals come from outside

### Requirement: The runtime decides no rule of its own

Every change to the round or to the orders SHALL be made by putting an event to
the rules. When the rules refuse an event, the runtime SHALL report the refusal
and change nothing.

#### Scenario: An action the rules refuse

- **GIVEN** a round in which an action is not allowed
- **WHEN** the player takes it anyway
- **THEN** the refusal is reported with the rules' own reason
- **AND** the round and the orders read exactly as they did

#### Scenario: The core rule still holds through the runtime

- **GIVEN** an agent whose verification has not passed
- **WHEN** the player tries to pay that agent
- **THEN** it is refused, and no payment is attempted

### Requirement: Verifying, paying and delivering are asked for and answered later

The runtime SHALL ask the verify, pay and deliver services for an answer and
feed each answer back as an event once it arrives. A service reporting failure
SHALL be treated as an answer, never as a breakage.

#### Scenario: A verification that passes

- **GIVEN** an agent that has been picked
- **WHEN** the player verifies that agent
- **THEN** the round first records that the verification started
- **AND** when the answer comes back it records that it passed

#### Scenario: A service that reports a failure

- **GIVEN** a payment that the service reports as failed
- **WHEN** the answer comes back
- **THEN** it is recorded as a failed payment and nothing is thrown

#### Scenario: A service that could not be reached

- **GIVEN** a verification the service could not run
- **WHEN** the answer comes back
- **THEN** it is recorded as unavailable, and the agent is left unverified

### Requirement: Each event is put to every decision that claims it, independently

A payment event SHALL be put to both the round and the orders. A delivery event
SHALL be put only to the orders. Each SHALL decide independently, and one
refusing SHALL NOT prevent the other from accepting.

#### Scenario: A payment reaches both

- **GIVEN** a round at the paying step with a verified agent
- **WHEN** the payment succeeds
- **THEN** the round records its order, and the orders hold a new order

#### Scenario: A payment landing after the round ended

- **GIVEN** a round that has finished while a payment was still running
- **WHEN** the payment succeeds afterwards
- **THEN** the round refuses it because it has finished
- **AND** the orders still create the order, because an order does not depend on
  its round

#### Scenario: A delivery never troubles the round

- **GIVEN** an order whose delivery arrives
- **WHEN** the event is put to the decisions
- **THEN** only the orders are asked, and the round is untouched

### Requirement: A successful payment starts its delivery by itself

As soon as a payment succeeds, the runtime SHALL ask for its delivery without
the player doing anything, and SHALL do so without making the player wait.

#### Scenario: The delivery starts itself

- **GIVEN** a payment that has just succeeded
- **WHEN** nothing further is done
- **THEN** the delivery has already been asked for

#### Scenario: Nothing waits for a delivery

- **GIVEN** a delivery that has been asked for and has not yet answered
- **WHEN** the player ends the round and starts a new one
- **THEN** both succeed, and the delivery is still on its way

### Requirement: A service is never asked twice for the same thing at once

Before asking any service, the runtime SHALL refuse a request that duplicates
one already running: a second verification of the same agent, a second payment
in the same round, or a second delivery for the same order. The refusal SHALL
happen before the service is asked.

#### Scenario: Double-clicking Pay

- **GIVEN** a payment already running
- **WHEN** the player presses Pay again
- **THEN** the second press is refused, and the payment service is asked only
  once

#### Scenario: Paying someone else mid-payment

- **GIVEN** a payment already running for one agent
- **WHEN** the player tries to pay a different agent
- **THEN** it is refused, so a round can never end up with two payments

#### Scenario: Double-clicking retry or collect

- **GIVEN** a delivery already running for an order
- **WHEN** the player asks again for that order
- **THEN** it is refused, and the delivery service is asked only once

#### Scenario: Verifying two different agents at once

- **GIVEN** one agent being verified
- **WHEN** the player verifies a different agent
- **THEN** it is allowed, because the limit is one per agent, not one at a time

### Requirement: Ending the round is one action, all of it or none

Ending the round SHALL send every remaining agent away and then finish the
round, as ordinary events. If any of them is refused, nothing SHALL change.

#### Scenario: Ending a round with agents still present

- **GIVEN** a round with two agents still present
- **WHEN** the player ends the round
- **THEN** both are sent away and the round reads as finished

#### Scenario: An ending that cannot complete

- **GIVEN** a round where ending would be refused partway
- **WHEN** the player ends the round
- **THEN** the refusal is reported, and the round is exactly as it was — not
  half-ended

### Requirement: Dismissing an agent never disturbs its order

Sending an agent away SHALL NOT cancel, refuse or delay any order, and an answer
arriving for a dismissed agent's order SHALL still reach the orders.

#### Scenario: A delivery for a dismissed agent's order

- **GIVEN** an order whose agent has been sent away
- **WHEN** its delivery arrives
- **THEN** the orders accept it as normal

#### Scenario: A late verification for a dismissed agent

- **GIVEN** an agent sent away while its verification was running
- **WHEN** the answer comes back
- **THEN** the refusal is reported rather than silently dropped, and nothing
  changes

### Requirement: Anyone can follow along without being able to break anything

The runtime SHALL let others subscribe to accepted events, to refusals, and to
changes of state. One subscriber failing SHALL NOT break the round or the
orders, and SHALL NOT stop the others being told.

#### Scenario: Following a round

- **GIVEN** a subscriber
- **WHEN** the player acts and the rules accept it
- **THEN** the subscriber is told the event and the new state

#### Scenario: Being told about refusals

- **GIVEN** a subscriber
- **WHEN** an action is refused
- **THEN** the subscriber is told, including the reason

#### Scenario: A subscriber that breaks

- **GIVEN** two subscribers, the first of which fails when told
- **WHEN** an event is accepted
- **THEN** the second is still told, the round and the orders are unaffected,
  and nothing is thrown to the player

### Requirement: Everything impure is supplied from outside

The three services and the source of new order references SHALL be supplied to
the runtime rather than created by it. The runtime SHALL read no clock and use
no randomness.

#### Scenario: Running on supplied parts

- **GIVEN** a runtime supplied with stand-in services and a known source of
  order references
- **WHEN** the same actions are taken twice from a fresh runtime
- **THEN** the results are identical both times, because nothing varies on its
  own

### Requirement: What is in flight is visible without being part of the game

The runtime SHALL make it possible to see which agents are being verified,
**which agent is being paid, or that none is**, and which orders are being
delivered. That SHALL NOT be part of the round or the orders, and SHALL NOT be
recorded as an event. Starting and finishing a wait SHALL each be announced to
watchers as a change of state, at a point where what is in flight already reads
as it now is.

#### Scenario: Showing that something is in progress

- **GIVEN** a payment that has been asked for and not yet answered
- **WHEN** the runtime is examined
- **THEN** it names the agent that payment is for

#### Scenario: In-progress is not game history

- **GIVEN** a payment in progress
- **WHEN** the round, the orders and the accepted events are examined
- **THEN** none of them mentions it, because it is not something that happened
  in the game

#### Scenario: A watcher told that a payment has started

- **GIVEN** a watcher following the runtime
- **WHEN** a payment is asked for
- **THEN** the watcher is told the state changed
- **AND** reading what is in flight at that moment names the agent being paid,
  so something showing progress appears when the wait begins rather than when
  it ends

#### Scenario: A watcher told that a delivery has started

- **GIVEN** a watcher following the runtime
- **WHEN** a successful payment starts its delivery by itself
- **THEN** the watcher is told the state changed, and reading what is in flight
  at that moment names the order being delivered

#### Scenario: A watcher told that a wait has finished

- **GIVEN** a verification in progress
- **WHEN** its answer arrives
- **THEN** the watcher is told the state changed, and that agent is no longer
  being verified

#### Scenario: Nobody is being paid

- **GIVEN** a round with no payment running
- **WHEN** what is in flight is examined
- **THEN** it names no agent as being paid, which is distinct from naming one

#### Scenario: Only one agent is ever named as being paid

- **GIVEN** a payment running for one agent
- **WHEN** a payment is asked for on another agent
- **THEN** it is refused, and what is in flight still names only the first

### Requirement: What a verification found is kept and can be read

The runtime SHALL keep, for each agent, the result of that agent's most recent
verification — including the individual checks behind a verdict, or the reason
when the check could not be run — and SHALL make it readable.

#### Scenario: Reading why an agent failed

- **GIVEN** an agent whose verification failed because one check did not hold
- **WHEN** what the verification found is read
- **THEN** it names that agent's result, and the check that did not hold is
  marked as failed

#### Scenario: Reading why a check could not be run

- **GIVEN** an agent whose verification came back unavailable
- **WHEN** what the verification found is read
- **THEN** it gives the reason, and carries no checks

#### Scenario: An agent nobody has verified

- **GIVEN** an agent that has arrived but not been verified
- **WHEN** what the verification found is read
- **THEN** there is nothing recorded for that agent

#### Scenario: Verifying the same agent again

- **GIVEN** an agent verified once, and then verified again
- **WHEN** what the verification found is read
- **THEN** it is the later result, because only the most recent is kept

#### Scenario: Two agents, two findings

- **GIVEN** two agents verified with different outcomes
- **WHEN** what the verification found is read
- **THEN** each agent's own result is there, and neither has the other's

### Requirement: Nothing is kept from a result the rules refused

A finding SHALL be kept only when the verification it came from was accepted by
the rules. When the rules refuse the result, nothing SHALL be kept, so what was
found can never describe something the round does not agree happened.

#### Scenario: A result arriving for an agent already sent away

- **GIVEN** an agent whose verification is running
- **WHEN** the player sends that agent away, and the result arrives afterwards
- **THEN** the rules refuse the result, and nothing is kept about that agent

#### Scenario: A result for a round that has moved on

- **GIVEN** a verification whose result arrives after its round has finished
- **WHEN** the result comes back
- **THEN** the rules refuse it, and nothing is kept

#### Scenario: Findings never contradict the round

- **GIVEN** any sequence of actions, including results the rules refused
- **WHEN** what was found is compared with the round
- **THEN** every finding belongs to a verification the round accepted

### Requirement: What a verification found is not part of the game's state

What a verification found SHALL NOT be part of the round or the orders, SHALL
NOT be recorded as an event, and SHALL NOT be read by any rule. Keeping it SHALL
change no decision.

#### Scenario: Looking for it in the game

- **GIVEN** an agent whose verification failed with a named check
- **WHEN** the round, the orders and the accepted events are examined
- **THEN** none of them carries the checks, because they are not something that
  happened in the game

#### Scenario: It decides nothing

- **GIVEN** a round in which findings have been kept
- **WHEN** the same actions are taken against a runtime that kept none
- **THEN** the round and the orders read identically, because no rule consults
  them

#### Scenario: An outage still establishes no role

- **GIVEN** an agent whose finding is that the check could not be run
- **WHEN** the agent is examined
- **THEN** its role is still unestablished, exactly as before

### Requirement: A new round starts with nothing found

Starting a round SHALL clear what was found about the previous round's agents,
as it clears the agents themselves.

#### Scenario: The next round

- **GIVEN** a finished round in which an agent was verified
- **WHEN** the next round is requested
- **THEN** nothing is recorded about any agent

### Requirement: Watchers are told when a finding changes

When what a verification found changes, watchers SHALL be told the state
changed, so a screen showing it stays in step without asking repeatedly.

#### Scenario: A verdict arriving

- **GIVEN** a watcher following the runtime
- **WHEN** a verification answers
- **THEN** the watcher is told the state changed, and reading what was found at
  that moment gives the new result

### Requirement: A pending payment is kept, not reported as a failure

When a payment answers pending, the runtime SHALL keep it against the order it
was made for, together with the reference it carries. It SHALL NOT announce a
failed payment, and SHALL NOT discard the order.

#### Scenario: A payment that comes back pending

- **GIVEN** a payment the player asked for
- **WHEN** it answers pending
- **THEN** no failed payment is announced
- **AND** the order it was made for is kept, with the payment's reference

#### Scenario: What the round says afterwards

- **GIVEN** a payment kept as pending
- **WHEN** the round is examined
- **THEN** it does not claim the agent was paid, because nothing confirmed it
- **AND** it does not claim the payment failed either

#### Scenario: A pending payment does not block the round

- **GIVEN** a payment kept as pending
- **WHEN** the player takes another action the rules allow
- **THEN** it is accepted; a payment awaiting an answer is not a payment in
  flight

### Requirement: What is unresolved is readable, and read by no decider

The runtime SHALL make every unresolved payment readable, each with its order
and its reference. This SHALL be runtime state: it SHALL NOT be recorded as an
event, and no decision about the round or the orders SHALL read it.

#### Scenario: Showing what is unresolved

- **GIVEN** a payment kept as pending
- **WHEN** what is unresolved is read
- **THEN** it lists that order and the payment's reference

#### Scenario: Nothing decides anything by it

- **WHEN** the events the runtime announced are examined
- **THEN** none of them records a payment as unresolved

#### Scenario: Resolving removes it

- **GIVEN** a payment kept as pending
- **WHEN** it resolves, either way
- **THEN** it is no longer listed as unresolved

### Requirement: A pending payment can be resolved, and a settled one becomes a payment

The runtime SHALL offer an action that resolves one unresolved payment, named by
its order. A payment found to have settled SHALL announce a payment made,
carrying the order it was always made for. One found to have been rejected where
value moves SHALL announce a payment failed. One still unconfirmed SHALL remain
unresolved.

#### Scenario: Resolving a payment that settled

- **GIVEN** a payment kept as pending whose payment has since settled
- **WHEN** it is resolved
- **THEN** a payment made is announced for that order, with the amount and
  service it was asked for
- **AND** the delivery that follows a payment begins, as it would have

#### Scenario: Resolving a payment that was rejected

- **GIVEN** a payment kept as pending that was rejected where value moves
- **WHEN** it is resolved
- **THEN** a payment failed is announced, and no order is created

#### Scenario: Resolving one that is still unknown

- **GIVEN** a payment kept as pending that is still not confirmed
- **WHEN** it is resolved
- **THEN** nothing is announced about the payment having succeeded or failed
- **AND** it is still listed as unresolved, and may be resolved again

#### Scenario: Resolving after the round ended

- **GIVEN** a payment kept as pending whose round has since ended
- **WHEN** it resolves as settled
- **THEN** the order is still created, because an order outlives its round
- **AND** the round itself does not accept a payment it is no longer in a state
  for, which does not prevent the order

### Requirement: Resolving refuses what it cannot do

The runtime SHALL refuse to resolve an order it has no unresolved payment for,
and SHALL refuse a second resolution of one already being resolved. Each refusal
SHALL say which it was.

#### Scenario: An order nobody is waiting on

- **WHEN** resolving is asked for an order with no unresolved payment
- **THEN** it is refused, and the refusal says so

#### Scenario: An order that does not exist

- **WHEN** resolving is asked for an order that was never created
- **THEN** it is refused rather than accepted and silently doing nothing

#### Scenario: Asking twice at once

- **GIVEN** a resolution already under way for an order
- **WHEN** resolving is asked for that same order again
- **THEN** the second is refused, so one order is never asked about twice at
  once

#### Scenario: Resolving one order while another is pending

- **GIVEN** two orders with unresolved payments
- **WHEN** one is resolved
- **THEN** it is accepted, and the other is untouched

### Requirement: The runtime offers the delivery each delivered order arrived with

The runtime SHALL make available, per order, the delivery that order arrived
with, so a screen can offer viewing and downloading it. This SHALL be runtime
state only: no rule SHALL read it, nothing SHALL be recorded from it, and the
order book SHALL remain the only word on whether an order was delivered. A
delivery SHALL be kept only when the rules accepted its arrival, and SHALL NOT
be discarded when the round that bought it ends.

#### Scenario: A delivered order

- **GIVEN** an order the rules agree was delivered
- **WHEN** what the runtime offers for that order is examined
- **THEN** it carries the delivery's reference and what the player needs in
  order to view it and to download it

#### Scenario: An order that has not been delivered

- **WHEN** an order that is unpaid, awaiting delivery, or whose delivery failed
  is examined
- **THEN** the runtime offers no delivery for it, so there is nothing a screen
  could offer

#### Scenario: An arrival the rules refused

- **GIVEN** a delivery answered for an order the rules will not accept an
  arrival for
- **WHEN** what the runtime offers is examined
- **THEN** it offers no delivery for that order, so nothing can offer a report
  the order book disagrees was delivered

#### Scenario: After the round ends

- **GIVEN** a delivered order whose round has since finished
- **WHEN** what the runtime offers for it is examined
- **THEN** the delivery is still there, because an order outlives its round and
  can still be read afterwards

#### Scenario: Looking for it in what was recorded

- **WHEN** everything the runtime recorded about the round is examined
- **THEN** none of it states what the player needs in order to reach the
  report, because those are addresses on this machine rather than part of what
  happened

### Requirement: An order's reference is unique across sessions

A reference identifying an order SHALL be unique across sessions, not only
within one. Two references SHALL NOT collide whether they were minted by the
same generator, by two generators built at different moments, or by the same
code after a restart — because a ledger that already holds a reference refuses
it, and a player cannot act on a collision with an order they never made.

#### Scenario: Two orders in one session

- **WHEN** two references are minted by the same generator
- **THEN** they differ

#### Scenario: Two sessions

- **GIVEN** a generator built, used, and thrown away
- **WHEN** another is built and used
- **THEN** the reference it mints differs from the first's

#### Scenario: Two in the same second

- **WHEN** two references are minted within the same second
- **THEN** they still differ, because time alone does not distinguish them

#### Scenario: A reference the ledger has never seen

- **GIVEN** a ledger holding every reference every earlier session minted
- **WHEN** a new session mints its first reference
- **THEN** the ledger does not already hold it, and the first paid attempt is
  not refused as already attempted

### Requirement: A reference is minted for each attempt

A reference SHALL be minted each time a payment is attempted, before anything
is submitted. An attempt that is refused SHALL NOT have its reference reused by
the next attempt, so that a refusal costs nothing but the attempt itself.

#### Scenario: An attempt that was refused

- **GIVEN** a payment attempt that was refused
- **WHEN** another is made
- **THEN** it carries a different reference

### Requirement: The runtime is given its reference generator

The runtime SHALL be given the means of minting a reference rather than
choosing it. It SHALL NOT read a clock or a source of randomness itself, so
that what it does with a reference can be exercised without either.

#### Scenario: What production is given

- **WHEN** the runtime is built for a player
- **THEN** it is given the generator that mints references unique across
  sessions

#### Scenario: What a test may be given

- **WHEN** the runtime is built by a test
- **THEN** it may be given a generator that counts, and the references are then
  predictable

#### Scenario: The runtime does not choose

- **WHEN** the runtime mints a reference
- **THEN** it mints it through whatever it was given, and nothing in it reaches
  for a clock or for randomness

### Requirement: A reference is fit to be stored and served

A minted reference SHALL be made only of letters, digits, underscores and
hyphens, and SHALL be no longer than sixty-four characters — the shape the
server already requires before a reference may reach a file name or a header.
A reference SHALL NOT be minted that the server would refuse.

#### Scenario: Every reference the generator mints

- **WHEN** a reference is minted
- **THEN** it matches the shape the server requires of anything it stores
- **AND** it is short enough to store

#### Scenario: Nothing reads its parts

- **WHEN** a reference is used by the game, the harness or the server
- **THEN** it is treated as opaque, and nothing infers anything from its shape

### Requirement: An answer that cannot say whether value moved is kept, not failed

An outcome that can neither confirm a payment nor rule out that it moved value
SHALL be kept as unresolved rather than reported as a failure, SHALL be
distinguishable from a submitted-and-unconfirmed payment, and SHALL leave the
round unpaid.

#### Scenario: An answer that cannot tell

- **GIVEN** a payment whose answer can neither confirm it nor say the money
  stayed where it was
- **WHEN** the round, the orders and the accepted events are examined
- **THEN** no payment failure was announced, no order was created, and the round
  is unpaid
- **AND** it is kept as unresolved, so asking again is still possible

#### Scenario: Told apart from a pending payment

- **WHEN** an unsure and a pending payment are both unresolved
- **THEN** each says which kind it is, rather than being told apart by whether a
  transaction happens to be present

#### Scenario: A pending payment that turns unsure

- **GIVEN** an unresolved payment carrying a transaction
- **WHEN** asking about it answers that nothing can be told
- **THEN** it becomes the unsure kind and keeps the transaction already known,
  because a reference held is still the way back to that payment
