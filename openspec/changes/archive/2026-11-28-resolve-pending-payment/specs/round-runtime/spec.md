# Spec Delta

## ADDED Requirements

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
