# merchant-agent Specification

## Purpose

The selling agent as an independent party: a service separate from the game,
which states its own price, establishes on the chain that it has been paid
before it parts with anything, and hands over the same report every time it is
asked about one order.

## Requirements

### Requirement: The agent is a separate service, reachable only locally

The agent SHALL run as its own process, listening on the local machine's
loopback address only, and SHALL NOT listen on every network interface. Which
address it listens on SHALL NOT be a setting.

#### Scenario: Reached from the same machine

- **GIVEN** the agent running
- **WHEN** a request is made from the same machine
- **THEN** it is answered

#### Scenario: Reached from elsewhere on the network

- **WHEN** a request is made from another machine on the network
- **THEN** there is nothing listening for it

#### Scenario: Looking for a way to widen it

- **WHEN** the agent's settings are examined for a way to change the listening
  address
- **THEN** there is none

### Requirement: The agent starts in any order, and says when it is not ready

The agent SHALL start and keep running whether or not the facilitator is
reachable, and SHALL NOT require being started after it. While it cannot reach
the facilitator it SHALL keep trying, within a deadline, and SHALL report itself
not ready. It SHALL NOT exit, and SHALL NOT need restarting once the facilitator
appears.

#### Scenario: Started before the facilitator

- **GIVEN** no facilitator reachable
- **WHEN** the agent is started
- **THEN** it starts, stays running, and reports itself not ready

#### Scenario: The facilitator appears later

- **GIVEN** the agent running and not ready
- **WHEN** the facilitator becomes reachable
- **THEN** the agent becomes ready without being restarted

#### Scenario: The facilitator never appears

- **GIVEN** no facilitator reachable
- **WHEN** the agent's deadline for reaching one passes
- **THEN** the agent is still running and still reports itself not ready

#### Scenario: Asked to sell while not ready

- **GIVEN** the agent running and not ready
- **WHEN** the resource is asked for
- **THEN** it is refused with a reason naming readiness, which is distinct from
  a payment having failed

#### Scenario: Asked whether it is ready

- **WHEN** the agent is asked about its own readiness
- **THEN** the answer says whether it can reach the facilitator, and names no
  secret

### Requirement: The agent shares no code with the game

The agent SHALL depend on nothing belonging to the browser or the game server.
Anything it must agree with them about SHALL be shared through the common
vocabulary. This SHALL be enforced rather than asked for.

#### Scenario: Importing from the browser or the server

- **WHEN** the agent imports from the browser's or the server's code
- **THEN** the project's checks refuse it

#### Scenario: Agreeing about shared data

- **WHEN** the agent and the game must agree on the shape of some data
- **THEN** it is defined once in the shared vocabulary and used from there

### Requirement: The agent holds no key to the chain

The agent SHALL hold no signing key for the chain and SHALL sign and submit
nothing. Its only dealings with the chain SHALL be reading it.

#### Scenario: Looking for a key

- **WHEN** the agent's settings are examined
- **THEN** none of them is a key to the chain

#### Scenario: What it does to the chain

- **WHEN** everything the agent asks the chain is examined
- **THEN** all of it only reads; nothing is signed or submitted

### Requirement: The price is the agent's, never the caller's

The agent SHALL state what its service costs. A request SHALL NOT be able to
state, suggest or influence the price, and one that carries an amount SHALL be
rejected rather than ignored.

#### Scenario: Asking what it costs

- **WHEN** the resource is asked for without payment
- **THEN** the answer states the price, the asset and the account to pay, all
  from the agent

#### Scenario: A request naming its own price

- **WHEN** a request carries an amount, a price or an asset
- **THEN** it is rejected, and nothing it named is used

### Requirement: A request names the order, and nothing that decides anything

A request for a report SHALL name the order it is for. The order SHALL be the
only thing a caller contributes: the transaction the agent checks SHALL be the
one its own settlement produced, never one the request named. A request naming
no order SHALL be refused before any payment is taken for it, and SHALL still
be able to learn the price.

#### Scenario: Learning the price without an order

- **WHEN** the resource is asked for without payment and without an order
- **THEN** the answer states the price, the asset and the account to pay

#### Scenario: Paying for a request that names no order

- **GIVEN** a request that names no order
- **WHEN** its payment has been verified
- **THEN** it is refused before the payment is settled, and the refusal says no
  order was named

#### Scenario: A request naming somebody else's transaction

- **WHEN** a request carries a transaction
- **THEN** nothing it named is checked, and the transaction the agent checks is
  the one its own settlement produced

### Requirement: The agent establishes its own payment on the chain

Before parting with a report, the agent SHALL establish from the chain that the
payment for that order is final, went to its own wallet, and was for at least
the price. A report SHALL NOT be handed over on anyone else's word that a
payment happened.

#### Scenario: A payment that holds up

- **GIVEN** an order whose payment the chain records as final, to the agent's
  wallet, for the price
- **WHEN** the report is asked for
- **THEN** it is handed over

#### Scenario: No payment on the chain

- **WHEN** the chain records no such payment for that order
- **THEN** no report is handed over, and the answer says the payment could not
  be found

#### Scenario: A payment for too little

- **GIVEN** a payment that is final and to the right wallet but below the price
- **WHEN** the report is asked for
- **THEN** no report is handed over, and the answer says the amount was wrong

#### Scenario: A payment to somebody else

- **GIVEN** a payment that is final and for the right amount but to another
  account
- **WHEN** the report is asked for
- **THEN** no report is handed over, and the answer says the payee was wrong

#### Scenario: Told the payment is fine

- **GIVEN** a request asserting that the payment succeeded
- **WHEN** the chain does not bear that out
- **THEN** no report is handed over, whatever the request claimed

#### Scenario: The chain cannot be read

- **WHEN** the chain cannot be reached to establish the payment
- **THEN** no report is handed over, and the answer distinguishes "could not
  check" from "was not paid"

### Requirement: Where the agent is paid comes from the registry

The wallet the agent checks payments against SHALL be the one the registry holds
for the agent's own on-chain identity. It SHALL NOT be configured directly, so
that where the agent is paid and where it believes it is paid cannot disagree.

#### Scenario: Establishing its own wallet

- **WHEN** the agent needs to know where it is paid
- **THEN** it asks the registry about its own identity and uses the wallet in
  that answer

#### Scenario: Looking for it in the settings

- **WHEN** the agent's settings are examined
- **THEN** none of them states the wallet payments must arrive at

#### Scenario: The registry cannot be asked

- **WHEN** the registry cannot be reached to establish the agent's wallet
- **THEN** no report is handed over, and the answer says so rather than
  guessing a wallet

### Requirement: One report per order, byte for byte

An order SHALL have at most one report. Asking for the same order's report again
SHALL return exactly what was returned before, and SHALL NOT produce a second or
different report. This SHALL survive the agent restarting.

#### Scenario: Asking twice

- **GIVEN** an order whose report was already produced
- **WHEN** the report is asked for again
- **THEN** the same report is returned, identical in both its forms

#### Scenario: Asking again after a restart

- **GIVEN** an order whose report was produced before the agent stopped
- **WHEN** the agent starts again and the report is asked for
- **THEN** the same report is returned, not a new one

#### Scenario: A retry cannot change the figures

- **GIVEN** a report produced at one point in the chain's history
- **WHEN** it is asked for again much later
- **THEN** the figures are the ones it was produced with, not current ones

#### Scenario: What is kept is local

- **WHEN** the project's tracked files are examined
- **THEN** no produced report is among them
