# Spec Delta

## MODIFIED Requirements

### Requirement: A round starts in a known, identical state

The game core SHALL be able to produce the starting state for a round from its
round number alone, so that the real game and every test begin a round the same
way.

#### Scenario: Starting a round

- **WHEN** the starting state for a round is produced
- **THEN** it is on the first step, no service has been chosen, no agents are
  present, and no order has been placed

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: A delivery only follows a payment, and collecting only follows a delivery

**Reason**: Delivery no longer belongs to the round. Keeping these rules here is
what froze the game while a delivery was outstanding, stranded a delivery when
its agent was dismissed, and allowed only one delivery at a time. The equivalent
rules now live in the `orders` capability, keyed by the order rather than by the
round and the agent's status.

**Migration**: The rules are not lost — "an order progresses from paid to
delivered to collected" in `orders` carries the same ordering guarantees, and
adds the failure and retry cases the round could not express. Delivery events now
name an order reference instead of relying on the round, so a caller moves from
applying them to the round's decision to applying them to the order book.

### Requirement: A round can finish with or without a delivery, and records which

**Reason**: A round can no longer observe whether a delivery was collected — by
the time it is, the round may be long finished. The rule is replaced rather than
reworded, because its subject changes from the delivery to the payment: the
round now records the order its payment created, which is the part a round can
actually know.

**Migration**: Replaced by "A round records the order its payment created, if
any" above, which keeps the same two cases — a round that bought nothing and a
round that bought something — and keeps the guarantee that dismissing the agent
does not erase the record.
