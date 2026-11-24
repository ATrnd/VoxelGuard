# Spec Delta

## MODIFIED Requirements

### Requirement: Waiting can be simulated without really waiting

The stand-ins SHALL accept an optional way to delay their answers, so that
behaviour depending on an answer not having arrived yet can be tested without a
test taking real time. Two ways of holding answers SHALL be available: one that
lets everything through from the moment it is released, and one that lets
through only what is waiting at that moment and then holds again, so a sequence
of answers can be watched one at a time.

#### Scenario: An answer that has not arrived yet

- **GIVEN** a stand-in whose answers are held back
- **WHEN** a verification is asked for
- **THEN** it is in progress and has not answered
- **AND** releasing it produces the answer immediately, with no real waiting

#### Scenario: Released once, open from then on

- **GIVEN** a stand-in holding its answers in the way that opens for good
- **WHEN** it is released and a further answer is then asked for
- **THEN** that answer arrives immediately, without being released again

#### Scenario: One answer at a time

- **GIVEN** a stand-in holding its answers in the way that holds again
- **WHEN** it is released, and a further answer is then asked for
- **THEN** the answer waiting at the time of the release arrived
- **AND** the further one is held back until it is released in its turn

#### Scenario: Releasing with nothing waiting

- **GIVEN** a stand-in holding its answers in the way that holds again, with
  nothing waiting
- **WHEN** it is released
- **THEN** nothing happens, and the next answer asked for is still held back
