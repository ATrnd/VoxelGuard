# Spec Delta

## ADDED Requirements

### Requirement: The server offers a request that begins an age check

The server SHALL offer a request that begins an age check and answers with a
session reference it minted and the proof request to put to the wallet. The
request body SHALL carry nothing: there is nothing a caller could say that the
server would use, and a body that proposes a session or an outcome SHALL be
ignored rather than honoured.

#### Scenario: Beginning a check

- **WHEN** the request to begin an age check is made
- **THEN** it is answered with a session reference and the proof request to
  put to the wallet

#### Scenario: A caller that proposes a session

- **GIVEN** a request body naming a session reference of the caller's choosing
- **WHEN** the age check is begun
- **THEN** the server's own reference is answered and the caller's is ignored

#### Scenario: The check cannot be begun

- **GIVEN** a chain that will not finalize the request anchor
- **WHEN** the request to begin an age check is made
- **THEN** it is answered with a plain statement that the check could not be
  begun, and no session reference is handed out

### Requirement: The server offers a request that finishes an age check

The server SHALL offer a request that takes a session reference and a proof,
judges the proof itself, and answers the outcome. A body missing either, or
naming a session the server did not mint, SHALL be refused without the chain
being asked anything.

#### Scenario: Finishing a check

- **GIVEN** a session the server minted and a proof answering its request
- **WHEN** the request to finish the age check is made
- **THEN** it is answered with the outcome the server judged

#### Scenario: A session the server never minted

- **GIVEN** a session reference the server never minted
- **WHEN** the request to finish an age check is made
- **THEN** it is refused, and nothing was asked of the chain

#### Scenario: A malformed body

- **GIVEN** a body with no proof in it
- **WHEN** the request to finish an age check is made
- **THEN** it is refused, saying what was missing, and nothing was asked of the
  chain

#### Scenario: A session finished twice

- **GIVEN** a session whose age check has already been judged
- **WHEN** a further proof is submitted for it
- **THEN** it is refused, and the outcome already reached is unchanged

### Requirement: The server answers whether a session is locked

The server SHALL answer, for a session reference, whether its age-restricted
features are locked or unlocked. A reference it never minted SHALL be answered
locked rather than refused, because a caller learning the difference would
learn which references exist.

#### Scenario: A session that has proved nothing

- **GIVEN** a session the server minted whose check has not been judged
- **WHEN** its state is asked for
- **THEN** it is answered locked

#### Scenario: A session that passed

- **GIVEN** a session whose age proof the server judged as passed
- **WHEN** its state is asked for
- **THEN** it is answered unlocked

#### Scenario: A reference the server never minted

- **GIVEN** a session reference the server never minted
- **WHEN** its state is asked for
- **THEN** it is answered locked, and the answer is no different from that for
  a minted session that has proved nothing

### Requirement: The server refuses to begin more checks than it will pay for

Beginning an age check costs the server a transaction fee, so the server SHALL
refuse to begin one while a configured number of the checks it has already
begun are still unjudged. The refusal SHALL say that too many checks are in
flight, and SHALL NOT submit anything.

#### Scenario: Too many unjudged checks

- **GIVEN** the configured number of begun checks still unjudged
- **WHEN** a further age check is begun
- **THEN** it is refused, saying too many are in flight
- **AND** nothing was submitted to the chain

#### Scenario: Room freed by a judgement

- **GIVEN** the configured number of begun checks still unjudged
- **WHEN** one of them is judged, and a further check is then begun
- **THEN** it begins

#### Scenario: A fresh server

- **GIVEN** a server that has begun no checks
- **WHEN** an age check is begun
- **THEN** it begins

### Requirement: An age check requires the settings only an operator can choose

The server SHALL require the minimum age and the identity providers whose
credentials are accepted, and SHALL refuse to start when either is absent or
out of range, naming the setting and never a value. Neither may be defaulted:
a server that silently chose an age or an issuer would enforce a policy nobody
asked for.

#### Scenario: A setting is missing

- **GIVEN** an environment with no minimum age set
- **WHEN** the server is started
- **THEN** it refuses to start, naming the setting

#### Scenario: A minimum age out of range

- **GIVEN** a minimum age that is not a plausible age
- **WHEN** the server is started
- **THEN** it refuses to start, naming the setting and the range, and never the
  value given

#### Scenario: No identity provider is accepted

- **GIVEN** an environment accepting an empty list of identity providers
- **WHEN** the server is started
- **THEN** it refuses to start, because a check that accepts no issuer can only
  ever fail

### Requirement: A limit an age check needs always falls back to a limit

Every age-check setting that expresses a limit — how long a request anchor is
waited for, how many begun checks may be unjudged at once, and how long a
session lives — SHALL be optional and SHALL fall back to a **finite** default.
A missing limit SHALL NEVER mean no limit: an absent setting is the case most
likely to occur in practice, and it is the one case where falling back to
unbounded would be worst.

#### Scenario: Every limit is absent

- **GIVEN** an environment setting none of these limits
- **WHEN** the server is started
- **THEN** it starts, and each limit holds a finite value

#### Scenario: A limit set out of range

- **GIVEN** one of these limits set outside its range
- **WHEN** the server is started
- **THEN** it refuses to start, naming the setting and the range, and never the
  value given

#### Scenario: No limit can be configured away

- **WHEN** the configured limits are read
- **THEN** none of them is infinite and none of them is zero

### Requirement: Every age-check setting is written down with a placeholder

Every setting an age check reads SHALL appear in the tracked example
environment file with a placeholder, whether it is required or defaulted, so
that the list of what the server reads can be found in one place.

#### Scenario: Every setting is written down

- **WHEN** the tracked example environment file is read
- **THEN** each age-check setting appears in it with a placeholder

### Requirement: The server records each age check it judged

The server SHALL record every age check it judged in the hash-chained log, as
an entry of its own, after the answer has gone out and never before it. A
failure to record SHALL NOT change the outcome, the unlock, or the answer the
caller receives.

#### Scenario: A judged check

- **GIVEN** an age check the server judged
- **WHEN** the answer has gone out
- **THEN** an entry for it has been appended to the record

#### Scenario: Recording fails

- **GIVEN** a record that cannot be written to
- **WHEN** an age check is judged as passed
- **THEN** the caller still receives the outcome, the session is still
  unlocked, and the failure is reported in the server's own output

#### Scenario: The answer comes first

- **WHEN** an age check is judged
- **THEN** the answer is sent before the entry is appended, so recording never
  delays it

### Requirement: An age check can be stood in for, so tests need no network

Everything an age check does against the chain — anchoring, waiting for
finalization, and judging a proof — SHALL be reachable through something a test
can stand in for, so that the whole of an age check can be exercised with no
network and nothing signed or spent.

#### Scenario: A test begins and finishes a check

- **GIVEN** stood-in anchoring and judging
- **WHEN** an age check is begun and finished
- **THEN** both complete with no network call and nothing submitted

#### Scenario: Nothing is spent in a test

- **WHEN** the server's tests are run
- **THEN** no transaction has been signed or submitted
