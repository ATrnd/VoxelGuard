# delivery Specification

## Purpose

Describes receiving the ordered service: how a delivery is asked for, how it is
referred to and made available for the player to view and download, and how a
delivery that does not arrive is surfaced without interrupting the round.

## Requirements

### Requirement: A delivery is asked for by order reference

A delivery SHALL be asked for with the reference of the order it belongs to,
and the answer SHALL arrive in due course without the game core knowing where
the delivery comes from.

#### Scenario: Asking for a delivery

- **GIVEN** an order that has been paid for
- **WHEN** the delivery for that order is asked for
- **THEN** the request carries the order's reference and nothing about where the
  delivery is produced

### Requirement: A delivery reports either the delivery or a failure

A delivery request SHALL report either success, carrying the delivery, or a
failure describing what went wrong. A failure that can be expected SHALL be
reported as a value and SHALL NOT be raised as an error that interrupts the
caller.

#### Scenario: A delivery that arrived

- **GIVEN** a delivery that succeeded
- **WHEN** the outcome is examined
- **THEN** it carries the delivery

#### Scenario: A delivery that did not arrive

- **GIVEN** a delivery that failed
- **WHEN** the outcome is examined
- **THEN** it says the delivery failed and why, and nothing was raised as an
  error

### Requirement: A delivery is referred to opaquely and can be viewed and downloaded

A delivery SHALL carry a reference identifying it, and what the player needs in
order to view it and to download it. The game core SHALL NOT interpret any of
these, and SHALL state nothing about what the delivery contains or what format
it takes.

#### Scenario: Reading a delivery

- **GIVEN** a delivery that arrived
- **WHEN** it is examined
- **THEN** it carries a reference identifying it, plus what the player needs to
  view it and to download it

#### Scenario: Looking for the contents

- **WHEN** a delivery is examined for what it contains or what format it is in
- **THEN** it says nothing about either, because the game core only passes the
  delivery along

### Requirement: Delivery outcomes are plain, recordable data

Every delivery outcome SHALL be read-only and consist only of text, numbers,
true or false, nothing, lists and plain groupings of those, so it can be written
to the log.

#### Scenario: Writing an outcome down and reading it back

- **GIVEN** any delivery outcome
- **WHEN** it is written down as text and read back
- **THEN** the result is identical to the original
