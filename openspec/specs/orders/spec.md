# orders Specification

## Purpose

Describes an order as a promise created by a payment: what it remembers about
where it came from, how it progresses from paid to delivered to collected, how a
failed delivery is tried again, and the guarantee that nothing happening in a
round can disturb it.

## Requirements

### Requirement: Only a successful payment creates an order

An order SHALL be created only by a payment that went through, and SHALL be
identified by that payment's order reference. A payment that did not go through
SHALL create no order.

#### Scenario: A payment that went through

- **GIVEN** an order book and a payment that succeeded
- **WHEN** the payment is applied
- **THEN** a new order appears in the book under that payment's order reference

#### Scenario: A payment that did not go through

- **GIVEN** an order book
- **WHEN** a payment that failed is applied
- **THEN** it is accepted, and no order appears in the book

#### Scenario: The same payment twice

- **GIVEN** an order book already holding an order
- **WHEN** a payment carrying that same order reference is applied again
- **THEN** it is refused, because that order already exists

### Requirement: An order remembers where it came from

Each order SHALL record the agent it was paid to, the service it was for, the
round it was paid in, the amount paid, and the payment's receipt reference.

#### Scenario: Reading an order's origin

- **GIVEN** an order created by a payment
- **WHEN** it is examined
- **THEN** it names the agent, the service, the round number, the amount and the
  payment's receipt reference

### Requirement: An order is independent of its round and of its agent

An order SHALL continue to exist and progress regardless of what happens in any
round and regardless of whether the agent it was paid to is still present.
Nothing in a round SHALL cancel, refuse or alter an order.

#### Scenario: The agent is sent away

- **GIVEN** an order whose agent has been sent away
- **WHEN** its delivery arrives
- **THEN** it is accepted, because the order does not depend on its agent being
  present

#### Scenario: The round it came from has finished

- **GIVEN** an order whose round has finished
- **WHEN** its delivery arrives
- **THEN** it is accepted, because the order outlives its round

#### Scenario: A delivery during a later round

- **GIVEN** an order paid for in an earlier round, with a new round now under way
- **WHEN** its delivery arrives
- **THEN** it is accepted, and the order it belongs to is the one that was paid
  for earlier

### Requirement: Many orders can be running at once

The order book SHALL hold any number of orders at the same time, from the same
round or from different rounds, each progressing independently.

#### Scenario: Two orders from different rounds

- **GIVEN** an order book holding one order paid for in an earlier round and
  another paid for in the current round
- **WHEN** a delivery arrives for one of them
- **THEN** only that order changes, and the other reads exactly as it did

### Requirement: An order progresses from paid to delivered to collected

An order SHALL begin as paid, become delivered when its delivery arrives, and
become collected when the player collects it. A delivery SHALL be accepted only
for an order awaiting one, and a collection only for an order that has been
delivered.

#### Scenario: The happy path

- **GIVEN** a newly created order
- **WHEN** its delivery arrives and is then collected
- **THEN** both are accepted, and the order reads as collected

#### Scenario: Collecting before anything arrived

- **GIVEN** an order that is still paid and awaiting its delivery
- **WHEN** a collection for it is applied
- **THEN** it is refused, because nothing has been delivered

#### Scenario: A delivery for an order that already has one

- **GIVEN** an order that has already been delivered
- **WHEN** another delivery for it arrives
- **THEN** it is refused, because that order is not awaiting a delivery

### Requirement: A delivery for an unknown order is refused

Any event naming an order the book does not hold SHALL be refused, and the
refusal SHALL say that the order is unknown.

#### Scenario: A delivery out of nowhere

- **GIVEN** an order book
- **WHEN** a delivery naming an order reference the book does not hold arrives
- **THEN** it is refused because that order is unknown

### Requirement: A delivery that failed leaves the order failed with its reason

When a delivery fails, the order SHALL read as failed and SHALL carry the reason
it failed. The order SHALL NOT be lost, and the payment SHALL NOT be undone.

#### Scenario: A delivery that failed

- **GIVEN** an order awaiting its delivery
- **WHEN** the delivery fails
- **THEN** it is accepted, and the order reads as failed, carrying the reason

#### Scenario: The order survives the failure

- **GIVEN** an order whose delivery failed
- **WHEN** the book is examined
- **THEN** the order is still there, still remembering what was paid and for what

#### Scenario: Collecting a failed order

- **GIVEN** an order whose delivery failed
- **WHEN** a collection for it is applied
- **THEN** it is refused, because nothing has been delivered

### Requirement: A failed delivery can be tried again, and only then

Asking to try a delivery again SHALL be accepted only while the order reads as
failed, and SHALL return it to awaiting a delivery. It SHALL NOT be accepted
while a delivery is already on its way, nor for an order already delivered or
collected. A retry SHALL require no further payment.

#### Scenario: Trying again after a failure

- **GIVEN** an order whose delivery failed
- **WHEN** the player asks to try the delivery again
- **THEN** it is accepted, the order is awaiting a delivery once more, and
  nothing further is paid

#### Scenario: Trying again while one is already on its way

- **GIVEN** an order that is awaiting its delivery
- **WHEN** the player asks to try the delivery again
- **THEN** it is refused, because a delivery is already on its way

#### Scenario: Trying again after it arrived

- **GIVEN** an order that has been delivered
- **WHEN** the player asks to try the delivery again
- **THEN** it is refused, because there is nothing to retry

#### Scenario: A delivery arriving after a retry

- **GIVEN** an order awaiting its delivery after a retry
- **WHEN** the delivery arrives
- **THEN** it is accepted, exactly as the first attempt would have been

### Requirement: Collecting is final

Once an order has been collected it SHALL accept nothing further. Collecting the
same order twice SHALL be refused.

#### Scenario: Collecting twice

- **GIVEN** an order that has been collected
- **WHEN** a collection for it is applied again
- **THEN** it is refused

#### Scenario: Anything else after collection

- **GIVEN** an order that has been collected
- **WHEN** a delivery or a retry for it is applied
- **THEN** it is refused, because a collected order is finished with

### Requirement: Deciding never changes the order book it was given

Deciding whether an order event is allowed SHALL leave the book it was given
exactly as it was. An accepted event SHALL produce a new book; a refusal SHALL
be an answer carrying a reason from a fixed, known set, never an interruption.

#### Scenario: An accepted event

- **GIVEN** an order book and an event that is allowed
- **WHEN** the event is applied
- **THEN** a new book is produced
- **AND** the book that was passed in still reads exactly as it did

#### Scenario: A refused event

- **GIVEN** an order book and an event that is not allowed
- **WHEN** the event is applied
- **THEN** the answer says it was refused and names one reason from the known
  set
- **AND** nothing is raised as an error, and the book passed in is unchanged

### Requirement: The order book is plain, recordable data

The order book SHALL be read-only and consist only of text, numbers, true or
false, nothing, lists and plain groupings of those, so it can be written to the
log alongside the events that produced it.

#### Scenario: Writing the book down and reading it back

- **GIVEN** any order book
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original
