# Spec Delta

## MODIFIED Requirements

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
