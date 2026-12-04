# Spec Delta

## ADDED Requirements

### Requirement: The browser carries a proof and adds no second opinion

The browser SHALL obtain a proof from the wallet and submit it, and SHALL form
no view of its own about it. It SHALL NOT decide an outcome, SHALL NOT decide
whether a feature is unlocked, and SHALL NOT decide whether a proof is worth
submitting. The outcome a player is shown SHALL be the one the server answered.

#### Scenario: The outcome shown is the server's

- **GIVEN** a proof the server judged as failed
- **WHEN** the browser shows the outcome
- **THEN** it shows failed, whatever it might have concluded itself

#### Scenario: The browser does not pre-judge a proof

- **GIVEN** a proof the browser could tell was malformed
- **WHEN** it is obtained from the wallet
- **THEN** it is submitted anyway, and the server decides

#### Scenario: A locked feature's state comes from the server

- **WHEN** the browser shows whether an age-restricted feature is locked
- **THEN** the answer is the server's, not one the browser worked out from an
  outcome it remembers

### Requirement: An outcome the browser cannot read is not an outcome

An answer from the server that is not shaped like an outcome SHALL be reported
as not having been read, and SHALL NOT be shown as a failed check or as an
unlocked feature. Every field SHALL be re-read rather than trusted, as a
verification's verdict and the record's entries already are.

#### Scenario: An answer that is not an outcome

- **GIVEN** a reply that is not shaped like an outcome
- **WHEN** the browser reads it
- **THEN** it reports that the outcome could not be read

#### Scenario: An unreadable answer unlocks nothing

- **GIVEN** a reply the browser could not read
- **WHEN** an age-restricted feature is shown
- **THEN** it is locked

#### Scenario: A missing field is not a default

- **GIVEN** a reply claiming a pass with no anchor transaction in it
- **THEN** it is reported as unreadable rather than as a pass

### Requirement: The server being unreachable is not a failed check

A server that cannot be reached SHALL be reported as unreachable, distinctly
from a check the server judged as failed. The two mean different things to a
player: one is worth trying again, and the other is not.

#### Scenario: No server listening

- **GIVEN** no server listening
- **WHEN** an age check is begun
- **THEN** the browser reports the server could not be reached

#### Scenario: Unreachable is not failed

- **WHEN** an unreachable server and a failed check are both reported
- **THEN** the two are distinguishable, and neither says the player is too young

### Requirement: The browser never claims a session it was not given

The browser SHALL use only the session reference the server minted and SHALL
NOT construct, guess or alter one. It SHALL hold a session reference no longer
than the check it belongs to.

#### Scenario: Beginning a check

- **WHEN** an age check is begun
- **THEN** the session the browser carries is the one the server answered with

#### Scenario: Nothing invented

- **WHEN** the browser's code is examined
- **THEN** nothing in it builds a session reference
