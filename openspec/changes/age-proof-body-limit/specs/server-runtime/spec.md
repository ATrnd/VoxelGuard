# Spec Delta

## ADDED Requirements

### Requirement: A request body is capped by what its own route could carry

Each route SHALL refuse a request body larger than that route's own largest
legitimate body, read no further than the cap, and answer that the body is too
large. A route whose largest legitimate body is a zero-knowledge proof SHALL
NOT be held to a cap chosen for a route whose largest legitimate body is an
identifier.

The refusal SHALL NOT name the cap and SHALL NOT name the size received: the
cap bounds what an unauthenticated caller may make the server buffer, and is
not a figure to publish.

#### Scenario: A proof larger than an identifier

- **GIVEN** a route that takes a zero-knowledge proof and a route that takes an
  order reference
- **WHEN** a body of several kilobytes is sent to each
- **THEN** the proof route accepts it and the reference route refuses it

#### Scenario: A body past its route's cap

- **WHEN** a body larger than its route's cap is sent
- **THEN** it is refused without being read to the end, and the answer says the
  body is too large

#### Scenario: What the refusal does not say

- **WHEN** a body is refused for being too large
- **THEN** the answer names neither the cap nor the size that was received

## MODIFIED Requirements

### Requirement: The server offers a request that finishes an age check

The server SHALL offer a request that takes a session reference and a proof,
judges the proof itself, and answers the outcome. A body missing either, or
naming a session the server did not mint, SHALL be refused without the chain
being asked anything.

This request's body SHALL be allowed to be as large as a real proof, which is
substantially larger than any identifier the server accepts elsewhere. A proof
a wallet produced SHALL NOT be refused for its size.

#### Scenario: Finishing a check

- **GIVEN** a session the server minted and a proof answering its request
- **WHEN** the request to finish the age check is made
- **THEN** it is answered with the outcome the server judged

#### Scenario: A proof the size a real one is

- **GIVEN** a session the server minted and a proof of the size a wallet
  really produces
- **WHEN** the request to finish the age check is made
- **THEN** it is read and judged, and not refused for its size

#### Scenario: A session the server never minted

- **GIVEN** a session reference the server never minted
- **WHEN** the request to finish an age check is made
- **THEN** it is refused, and nothing was asked of the chain

#### Scenario: A malformed body

- **GIVEN** a body with no proof in it
- **WHEN** the request to finish an age check is made
- **THEN** it is refused, saying what was missing, and nothing was asked of the
  chain

#### Scenario: A body too large even for a proof

- **GIVEN** a body larger than any proof could be
- **WHEN** the request to finish an age check is made
- **THEN** it is refused for its size, and nothing was asked of the chain

#### Scenario: A session finished twice

- **GIVEN** a session whose age check has already been judged
- **WHEN** a further proof is submitted for it
- **THEN** it is refused, and the outcome already reached is unchanged
