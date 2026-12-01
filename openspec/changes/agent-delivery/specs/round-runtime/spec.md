# Spec Delta

## ADDED Requirements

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
