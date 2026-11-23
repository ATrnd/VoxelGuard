# Spec Delta

## MODIFIED Requirements

### Requirement: The game records a known set of round events

The game core SHALL define events for at least: round requested, service
chosen, agent arrived, agent picked, verification started, verification
finished, verification unavailable, payment made, payment failed, delivery
received, delivery failed, delivery retry requested, delivery collected, agent
sent away, and round finished. Each event SHALL say which kind it is.

#### Scenario: Telling one kind of event from another

- **GIVEN** any two events of different kinds
- **WHEN** each is examined
- **THEN** each says which kind it is, and the two cannot be confused

#### Scenario: An unknown kind of event

- **WHEN** anything presents an event of a kind outside the known set
- **THEN** the game core does not accept it

### Requirement: Payment and delivery events carry plain details only

The payment event SHALL carry the reference of the order it creates, the service
paid for, an amount, and the reference of its receipt, all as text. The delivery
events SHALL name the order they belong to rather than the agent, and SHALL refer
to the delivery by an opaque reference rather than describing its contents or
format.

#### Scenario: Recording a payment

- **GIVEN** a payment that went through
- **WHEN** the resulting event is examined
- **THEN** it carries the order reference, the service, the amount and the
  receipt reference as plain text, in no blockchain-specific format

#### Scenario: Recording a delivery

- **GIVEN** a delivery received for an order
- **WHEN** the resulting event is examined
- **THEN** it names the order it belongs to and refers to the delivery by a
  reference, and says nothing about what the delivery contains

#### Scenario: A delivery does not depend on an agent

- **GIVEN** a delivery event
- **WHEN** it is examined for the agent it concerns
- **THEN** it names none, because a delivery belongs to an order and the agent
  need not still be present

## ADDED Requirements

### Requirement: A delivery that failed is recorded as its own event

A delivery that failed SHALL be recorded as an event of its own kind, naming the
order and saying why the delivery failed. It SHALL NOT be recorded as a delivery
being received.

#### Scenario: Recording a failed delivery

- **GIVEN** a delivery for an order that did not arrive
- **WHEN** the resulting event is examined
- **THEN** it is a delivery-failed event naming that order and saying why

#### Scenario: A failure is not an arrival

- **GIVEN** a delivery-failed event
- **WHEN** it is compared with a delivery-received event
- **THEN** the two are different kinds of event, so a failure is never read as
  a delivery

### Requirement: Asking to try a delivery again is recorded as its own event

A request to try a delivery again SHALL be recorded as an event of its own kind,
naming the order. It SHALL carry no payment details, because a retry costs
nothing.

#### Scenario: Recording a retry request

- **GIVEN** a player asking for an order's delivery to be tried again
- **WHEN** the resulting event is examined
- **THEN** it is a delivery-retry-requested event naming that order

#### Scenario: A retry is free

- **WHEN** a delivery-retry-requested event is examined for an amount or a
  receipt
- **THEN** it carries neither, because nothing further is paid to try again

### Requirement: A payment that did not go through is recorded as its own event

A payment that did not go through SHALL be recorded as an event of its own kind,
naming the agent it was meant for and saying why it failed. It SHALL carry no
order reference and no receipt, because neither exists.

#### Scenario: Recording a failed payment

- **GIVEN** a payment for an agent that did not go through
- **WHEN** the resulting event is examined
- **THEN** it is a payment-failed event naming that agent and saying why

#### Scenario: A failed payment creates nothing

- **WHEN** a payment-failed event is examined for an order reference or a
  receipt
- **THEN** it carries neither, because no order was created and no money moved
