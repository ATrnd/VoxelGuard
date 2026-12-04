# age-proof Specification

## Purpose

The player's age proved to the server without a birthdate ever being disclosed:
what is asked of the wallet, what may never be asked, how the request is
anchored on chain before the wallet sees it, who decides the outcome and on
what evidence, and what the server is allowed to keep afterwards.

## Requirements

### Requirement: The ask is a range over date of birth, and nothing else

An age check SHALL ask the wallet for exactly one statement: that the holder's
date of birth falls in a range whose late end is the minimum age's cutoff. It
SHALL NOT ask for any attribute to be disclosed, and SHALL NOT ask for any
attribute other than date of birth.

#### Scenario: What a check asks for

- **WHEN** an age check is prepared
- **THEN** the statements asked for are one range over date of birth, and
  nothing else

#### Scenario: The cutoff follows the minimum age

- **GIVEN** a configured minimum age
- **WHEN** an age check is prepared
- **THEN** the range's late end is the latest date of birth that still meets
  that age, so a holder exactly that age passes and one a day younger does not

#### Scenario: No attribute is asked to be disclosed

- **WHEN** an age check is prepared
- **THEN** no statement in it asks for an attribute's value

### Requirement: A request that would disclose an attribute is refused unanchored

A request whose statements include a disclosure of any attribute SHALL be
refused before anything is anchored and before the wallet is approached.
Nothing SHALL be written to the chain for a refused request.

#### Scenario: A disclosure slips into the statements

- **GIVEN** statements that include a disclosure of an attribute
- **WHEN** the age check is prepared
- **THEN** it is refused, saying a disclosure was asked for
- **AND** nothing has been submitted to the chain

#### Scenario: A statement about an attribute other than date of birth

- **GIVEN** statements naming an attribute other than date of birth
- **WHEN** the age check is prepared
- **THEN** it is refused, and nothing has been submitted to the chain

### Requirement: The request is anchored before the wallet sees it

The server SHALL write a request anchor to the chain before the request is
handed to anybody, and the request SHALL carry that anchor's transaction. The
anchored bytes SHALL carry a type, a version and a hash of the request, and
SHALL carry no attribute value, no account address and no session reference.

#### Scenario: The order of events

- **WHEN** an age check begins
- **THEN** the request anchor is submitted before the request is handed out
- **AND** the request handed out names that anchor's transaction

#### Scenario: What the anchored bytes carry

- **WHEN** a request anchor is built
- **THEN** its bytes carry a type, a version and a hash of the request
- **AND** they carry no attribute value, no account address and no session
  reference

#### Scenario: The anchor cannot be submitted

- **GIVEN** a chain that refuses the anchor transaction
- **WHEN** an age check begins
- **THEN** it reports that the check could not be begun, and no request is
  handed out

### Requirement: The request is handed out only once its anchor is final

A request SHALL be handed out only after the chain has finalized its anchor
transaction, because a holder's wallet refuses a request whose anchor is not
final. Waiting SHALL have a deadline, and a deadline reached SHALL report that
the check could not be begun rather than hand out a request that will be
refused.

#### Scenario: The anchor finalizes

- **GIVEN** an anchor transaction that the chain finalizes
- **WHEN** an age check begins
- **THEN** the request is handed out after finalization, naming that
  transaction

#### Scenario: The anchor has not finalized yet

- **GIVEN** an anchor transaction the chain has accepted but not finalized
- **WHEN** the deadline has not yet passed
- **THEN** no request has been handed out

#### Scenario: The deadline passes

- **GIVEN** an anchor transaction that does not finalize within the deadline
- **WHEN** the deadline passes
- **THEN** the check reports it could not be begun, and no request is handed
  out

### Requirement: The server decides the outcome

The outcome of an age check SHALL be decided by the server from the proof
itself, against the request the server issued. A caller SHALL NOT be able to
supply an outcome, and anything a caller sends that resembles one SHALL be
ignored.

#### Scenario: A caller supplies an outcome

- **GIVEN** a proof submitted together with a claimed outcome of passed
- **WHEN** the proof does not hold
- **THEN** the outcome is failed

#### Scenario: The outcome rests on the server's own request

- **GIVEN** a proof answering a request the server did not issue
- **WHEN** it is submitted
- **THEN** it is refused, because there is no issued request to judge it
  against

### Requirement: A proof passes only on every check holding

A proof SHALL pass only when all of the following hold: its context matches the
request's, it verifies cryptographically against a node, every credential in it
is active, the request's anchor is registered on the chain, and the statements
proven are the statements the request asked for. Any one failing SHALL make the
outcome failed, carrying a reason.

#### Scenario: Everything holds

- **GIVEN** a proof for which all five checks hold
- **WHEN** it is judged
- **THEN** the outcome is passed

#### Scenario: The proof does not verify

- **GIVEN** a proof whose contents have been altered
- **WHEN** it is judged
- **THEN** the outcome is failed, carrying a reason

#### Scenario: A credential is no longer active

- **GIVEN** a proof whose credential the chain reports as not active
- **WHEN** it is judged
- **THEN** the outcome is failed, carrying a reason

#### Scenario: The anchor is not on the chain

- **GIVEN** a request whose anchor transaction the chain does not hold
- **WHEN** a proof answering it is judged
- **THEN** the outcome is failed, carrying a reason

#### Scenario: A different statement was proven

- **GIVEN** a proof that proves a statement other than the one asked for
- **WHEN** it is judged
- **THEN** the outcome is failed, carrying a reason

#### Scenario: The node cannot be reached

- **GIVEN** a node that cannot be reached
- **WHEN** a proof is judged
- **THEN** the outcome says no judgement could be reached, carrying a reason,
  and SHALL NOT be read as either passed or failed

### Requirement: A proof that discloses a value is refused even when it verifies

A proof whose proven statements include any attribute's value SHALL be refused
and its outcome SHALL be failed, whatever else holds about it. Not asking for a
disclosure is not the same as refusing one that arrives, and only the second is
a guarantee.

#### Scenario: A verifying proof that discloses a value

- **GIVEN** a proof that verifies, and whose proven statements include an
  attribute's value
- **WHEN** it is judged
- **THEN** the outcome is failed, saying a value was disclosed
- **AND** the disclosed value is not recorded anywhere

#### Scenario: A proof disclosing a value unlocks nothing

- **GIVEN** a proof refused for disclosing a value
- **WHEN** the session that asked is examined
- **THEN** it is still locked

### Requirement: The audit anchor follows a pass and never precedes one

After a proof passes, the server SHALL write an audit anchor to the chain
carrying a type, a version and the hash of the audit record. No audit anchor
SHALL be written for a failed proof or for one no judgement was reached on, and
writing it SHALL NOT be what decides the outcome.

#### Scenario: A pass

- **GIVEN** a proof that passed
- **WHEN** the check completes
- **THEN** an audit anchor is submitted carrying the hash of the audit record

#### Scenario: A failure

- **GIVEN** a proof that failed
- **WHEN** the check completes
- **THEN** no audit anchor is submitted

#### Scenario: The audit anchor cannot be submitted

- **GIVEN** a proof that passed and a chain that refuses the audit anchor
- **WHEN** the check completes
- **THEN** the outcome is still passed, and the failure to anchor is reported
  separately

### Requirement: What the server keeps, and what it must not

The server SHALL keep no date of birth, no attribute value and no account
address from an age check, and SHALL NOT keep the audit record itself. What it
may keep of a completed check is the outcome, the request anchor's transaction
and the hash of the audit record.

#### Scenario: What is kept after a pass

- **GIVEN** a proof that passed
- **WHEN** what the server kept is examined
- **THEN** it holds the outcome, the request anchor's transaction and the hash
  of the audit record, and nothing else about the holder

#### Scenario: Searching what was kept for personal data

- **GIVEN** a completed age check
- **WHEN** everything the server kept is searched
- **THEN** no date of birth, no attribute value and no account address appears

### Requirement: A pass is evidence about one check and nothing more

A passed proof SHALL be evidence that the holder of a credential met the
minimum age at the time of that check, for the session that asked. It SHALL NOT
be treated as identifying the player, as naming an account, or as evidence
about any other session.

#### Scenario: Another session

- **GIVEN** a session holding a pass
- **WHEN** a different session is examined
- **THEN** it is unaffected by that pass

#### Scenario: What a pass does not say

- **WHEN** a passed check is examined
- **THEN** nothing in it names the holder, an identity or an account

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
