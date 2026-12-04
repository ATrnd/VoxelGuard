# age-gate Specification

## Purpose

What it means for a feature to be age-restricted: that it is locked until an
age proof passes for the session asking, that only the server can open it, and
the ways an unlock can never be come by — including a browser simply claiming
one.

## Requirements

### Requirement: An age-restricted feature is locked until a proof passes

Every feature marked age-restricted SHALL report locked until an age proof has
passed for the session asking. Locked SHALL be the state a session starts in,
with nothing needed to put it there.

#### Scenario: A session that has proved nothing

- **GIVEN** a session that has not completed an age check
- **WHEN** an age-restricted feature's state is asked for
- **THEN** it is locked

#### Scenario: A session that has passed

- **GIVEN** a session whose age proof passed
- **WHEN** an age-restricted feature's state is asked for
- **THEN** it is unlocked

#### Scenario: A feature that is not age-restricted

- **GIVEN** a session that has not completed an age check
- **WHEN** a feature that is not age-restricted is asked for
- **THEN** the gate has no opinion about it, and it is not reported locked

### Requirement: The gate says what is locked, not what the feature does

The gate SHALL answer only whether an age-restricted feature is locked or
unlocked for a session. It SHALL NOT define, perform or stand in for what the
feature does.

#### Scenario: Asking the gate about a feature

- **WHEN** the gate is asked about an age-restricted feature
- **THEN** it answers locked or unlocked, and nothing about the feature's own
  behaviour

#### Scenario: An unlocked feature with nothing behind it

- **GIVEN** a session whose age proof passed, and a feature whose service is
  not built
- **WHEN** the feature's state is asked for
- **THEN** it is unlocked, and asking the gate performs no service

### Requirement: The session reference is minted by the server

The reference naming an age-check session SHALL be minted by the server and
SHALL be unique across sessions. A caller SHALL NOT be able to choose one, and
a reference the server did not mint SHALL hold no unlock.

#### Scenario: Beginning a check

- **WHEN** an age check begins
- **THEN** the server answers with a session reference it minted

#### Scenario: A caller proposes its own reference

- **GIVEN** a caller that supplies a session reference of its own choosing
- **WHEN** it begins an age check
- **THEN** the reference it supplied is ignored, and the server's own is
  answered

#### Scenario: A reference the server never minted

- **GIVEN** a session reference the server never minted
- **WHEN** an age-restricted feature's state is asked for against it
- **THEN** it is locked

#### Scenario: Two sessions begun in turn

- **WHEN** two age checks are begun one after the other
- **THEN** their references differ

### Requirement: An unlock cannot be claimed, only earned

A caller SHALL NOT be able to unlock a feature by asserting that a proof
passed. An unlock SHALL follow only from a proof the server itself judged to
have passed.

#### Scenario: A caller claims a pass

- **GIVEN** a session that has completed no age check
- **WHEN** a caller asserts that its age proof passed
- **THEN** the assertion changes nothing, and the feature is still locked

#### Scenario: A caller presents another session's pass

- **GIVEN** one session whose proof passed and another that has proved nothing
- **WHEN** the second presents the first's pass
- **THEN** the second is still locked

### Requirement: Only a pass unlocks

A failed proof, and a proof no judgement could be reached on, SHALL both leave
the session locked. A session SHALL be able to attempt a further check after
either.

#### Scenario: A failed proof

- **GIVEN** a session whose age proof failed
- **WHEN** an age-restricted feature's state is asked for
- **THEN** it is locked

#### Scenario: No judgement reached

- **GIVEN** a session whose age proof reached no judgement
- **WHEN** an age-restricted feature's state is asked for
- **THEN** it is locked, and this is not reported as a failure to meet the age

#### Scenario: Trying again after a failure

- **GIVEN** a session whose age proof failed
- **WHEN** a further age check is begun
- **THEN** a new session is minted for it, and a pass unlocks that new session
- **AND** the failed session stays failed and stays locked, because a judged
  session is judged once

### Requirement: A session is judged once

A session SHALL be judged at most once. A proof submitted for a session already
judged SHALL be refused, and the outcome already reached SHALL stand. Each
attempt therefore needs its own session, and a session's request is anchored
once.

#### Scenario: A second proof for a judged session

- **GIVEN** a session whose proof was judged as failed
- **WHEN** a further proof is submitted for the same session
- **THEN** it is refused, and the session is still failed

#### Scenario: A pass cannot be undone

- **GIVEN** a session whose proof was judged as passed
- **WHEN** a failing proof is submitted for the same session
- **THEN** it is refused, and the session is still unlocked

### Requirement: A session expires, and an expired one is unknown

A session SHALL live for a configured time and no longer. An expired session
SHALL read exactly as one the gate never heard of, SHALL hold no unlock, and
SHALL stop counting towards the limit on checks in flight. The gate holds
sessions in memory, so without an expiry a server left running would grow by
one session per check for ever.

#### Scenario: An expired session that had passed

- **GIVEN** a session whose age proof passed, after its lifetime has elapsed
- **WHEN** an age-restricted feature's state is asked for
- **THEN** it is locked

#### Scenario: An expired session is indistinguishable from an unknown one

- **GIVEN** a session that has expired
- **WHEN** it is looked up
- **THEN** the answer is the same as for a reference the gate never minted

#### Scenario: An expired session frees room

- **GIVEN** begun checks filling the limit on checks in flight, all expired
- **WHEN** a further check is begun
- **THEN** it begins, because an abandoned check must not wedge the limit for
  ever

#### Scenario: A session still inside its lifetime

- **GIVEN** a session whose age proof passed, before its lifetime has elapsed
- **WHEN** an age-restricted feature's state is asked for
- **THEN** it is unlocked

#### Scenario: The gate does not grow without bound

- **GIVEN** many checks begun and left unjudged until they expired
- **WHEN** a further check is begun
- **THEN** the gate holds only the sessions that have not expired

### Requirement: An unlock does not outlive the server

An unlock SHALL be held in the server's memory for as long as the server runs
and no longer. A restarted server SHALL report every session locked, including
one that had passed.

#### Scenario: The server restarts

- **GIVEN** a session whose age proof passed
- **WHEN** the server is restarted and the same reference is presented
- **THEN** the feature is locked

#### Scenario: An unlock is not written down

- **GIVEN** a session whose age proof passed
- **WHEN** what the server persists is examined
- **THEN** no unlock appears in it
