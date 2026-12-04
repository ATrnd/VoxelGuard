# trust-log Specification

## Purpose

The record of what the server witnessed: each verification with the checks
behind it, each payment, each delivery, written as the work is done rather than
relayed by anyone, in a chain where every entry carries its own provenance and
the hash of the entry before it — so that editing or removing any entry breaks
every link after it and a reader holding nothing but the record can say where
the break is. It keeps no agent's role, no machine address and no delivery
reference.

## Requirements

### Requirement: The server records what it witnessed, as it witnesses it

Each verification the server performs, each payment it makes or resolves, and
each delivery it keeps, serves or refuses SHALL be recorded as an entry at the
time that work is done. An entry SHALL be written by the party that did the
work and SHALL NOT be relayed by another party, because a record of work
reported by somebody else is a claim about it rather than an observation of it.

#### Scenario: A verification is answered

- **WHEN** the server answers a verification
- **THEN** an entry is recorded carrying the claimed token, the outcome, and
  the individual checks behind it

#### Scenario: A payment ends

- **WHEN** a payment reaches an outcome
- **THEN** an entry is recorded carrying the order, the outcome, and the
  transaction when there is one

#### Scenario: A delivery is served

- **WHEN** the server serves a bought report
- **THEN** an entry is recorded carrying the order and which form was served

### Requirement: Every entry records its source, and the source is hashed

Every entry SHALL record whether it was observed by the server or reported by
another party, and that source SHALL be covered by the entry's hash. The source
SHALL be assigned by the server and SHALL NOT be taken from whoever offered the
payload, so that provenance can be neither chosen by a caller nor edited
without breaking the chain.

#### Scenario: The server's own work

- **WHEN** the server records work it did itself
- **THEN** the entry's source says it was observed by the server

#### Scenario: The source cannot be edited quietly

- **GIVEN** a recorded entry
- **WHEN** its source is changed and nothing else is
- **THEN** verifying the log reports that entry's contents as not matching its
  hash

### Requirement: Each entry carries the hash of the entry before it

Every entry SHALL carry its position in the chain, the hash of the entry
immediately before it, its source, its payload, and its own hash computed over
those. The first entry SHALL carry a fixed starting value as its previous hash,
so the first entry is as bound to its position as every later one.

#### Scenario: The first entry

- **GIVEN** an empty log
- **WHEN** the first entry is recorded
- **THEN** its previous hash is the fixed starting value, and its own hash is
  computed over its position, that value, its source and its payload

#### Scenario: A later entry

- **WHEN** an entry is appended to a log that already holds entries
- **THEN** its previous hash is the hash of the last entry, and its position is
  one after that entry's

#### Scenario: The same payload twice

- **WHEN** two entries carrying identical payloads are appended at different
  positions
- **THEN** their hashes differ, because position and previous hash are hashed
  with the payload

### Requirement: The checks behind a verdict are recorded

A recorded verification that reached a verdict SHALL carry each check's name
and whether it passed. One that reached no verdict SHALL carry the reason
instead and SHALL carry no checks, so that an outage can never be read as
evidence about an agent.

#### Scenario: A verdict was reached

- **GIVEN** a verification that passed or failed
- **WHEN** its entry is read
- **THEN** it carries every check with its name and whether it passed

#### Scenario: The check could not be run

- **GIVEN** a verification that could not be run
- **WHEN** its entry is read
- **THEN** it carries the reason it could not be run, and carries no checks

### Requirement: The record states no agent's role

No entry SHALL state an agent's role. A verification SHALL be recorded as
passed, failed, or could-not-be-run, and its checks SHALL be recorded as the
evidence, because a role is a conclusion drawn from that evidence and a record
holding both invites the two to disagree.

#### Scenario: A failed verification

- **GIVEN** a verification that failed
- **WHEN** its entry is read
- **THEN** it does not state that the agent is a villain or a stranger

#### Scenario: A passed verification

- **GIVEN** a verification that passed
- **WHEN** its entry is read
- **THEN** it does not state that the agent is legit

### Requirement: An edited entry is found, and the first one is named

Verifying the log SHALL report the earliest entry whose own hash does not match
a rehash of its contents, and SHALL say that the entry's contents do not match
its hash. A later break SHALL NOT be reported in place of an earlier one.

#### Scenario: One entry was changed

- **GIVEN** a log of several entries where the third entry's payload was edited
- **WHEN** the log is verified
- **THEN** it reports a break at the third entry, because its contents no
  longer match its hash

#### Scenario: Two entries were changed

- **GIVEN** a log where the third and fifth entries were both edited
- **WHEN** the log is verified
- **THEN** it reports the break at the third, not the fifth

### Requirement: A removed or reordered entry is found

Verifying the log SHALL report the earliest position whose entry is not the one
the chain expects there, and SHALL distinguish a first entry that is not
anchored, a position the chain does not run through, and a link pointing at the
wrong entry.

#### Scenario: An entry was removed

- **GIVEN** a log of five entries where the third was deleted
- **WHEN** the log is verified
- **THEN** it reports a break where the third should be, naming it as a
  position the chain does not run through

#### Scenario: Two entries were swapped

- **GIVEN** a log where the third and fourth entries were exchanged
- **WHEN** the log is verified
- **THEN** it reports a break at the earlier of the two, naming the same
  problem a removal names
- **AND** it does not claim to tell a swap from a removal, because at the first
  break the two are the same evidence: an entry whose own hash is sound,
  sitting in a place that is not its own

#### Scenario: The first entry was removed

- **GIVEN** a log whose first entry was deleted
- **WHEN** the log is verified
- **THEN** it reports a break at the first position, because the entry there is
  not anchored to the fixed starting value

#### Scenario: A link was re-pointed and the entry rehashed

- **GIVEN** a log where an entry's previous hash was changed to an earlier
  entry's and its own hash recomputed to match
- **WHEN** the log is verified
- **THEN** it reports a break at that entry, naming its link as pointing
  elsewhere

### Requirement: An intact chain is reported as intact

Verifying a log whose entries are unedited, complete and in order SHALL report
it intact together with how many entries it holds. An empty log SHALL be
reported intact, because a record of nothing is a consistent record.

#### Scenario: Nothing has been tampered with

- **GIVEN** a log written by the server and not since edited
- **WHEN** the log is verified
- **THEN** it is reported intact, with the number of entries it holds

#### Scenario: An empty log

- **GIVEN** nothing has been recorded
- **WHEN** the log is verified
- **THEN** it is reported intact and holding no entries

#### Scenario: Reformatting does not break it

- **GIVEN** an intact log whose entries were rewritten with their fields in a
  different order
- **WHEN** the log is verified
- **THEN** it is still reported intact, because an entry is hashed by its
  contents and not by the bytes it was stored as

### Requirement: The log records nothing but the server's own plain data

An entry's payload SHALL be a verification, a payment or a delivery, and
nothing else. A payload containing a URL, or a value shaped like a machine
account address, SHALL be refused and SHALL NOT be recorded, and the refusal
SHALL name what kind of thing was found and never the value itself. A payment's
transaction SHALL be recorded, because it is a public pointer to something that
happened rather than a machine identity.

#### Scenario: A payload carrying a URL

- **WHEN** a payload containing a URL is offered to the log
- **THEN** it is refused, the log is unchanged, and the refusal names that a
  URL was found without repeating it

#### Scenario: A payload carrying an account address

- **WHEN** a payload containing a value shaped like a machine account address
  is offered to the log
- **THEN** it is refused and the log is unchanged

#### Scenario: A payment's transaction is not mistaken for an address

- **WHEN** a payment entry carrying a transaction is recorded
- **THEN** it is accepted, and the transaction is in the entry

### Requirement: A delivery is recorded without its reference

A recorded delivery SHALL identify the order and which form was served, and
SHALL NOT carry the delivery's own reference. The reference is required to
become unguessable before the server faces anyone but one local player, and an
append-only record cannot give back a value that later becomes a secret.

#### Scenario: A served delivery

- **GIVEN** a report served for an order
- **WHEN** its entry is read
- **THEN** it names the order and which form was served, and carries no
  delivery reference

### Requirement: The chain is appended to, never rewritten or reset

Recording SHALL only append. An entry once written SHALL NOT be changed or
removed by the server, and starting a new round SHALL NOT begin a new chain or
clear the existing one.

#### Scenario: A new round continues the chain

- **GIVEN** a log holding entries from earlier work
- **WHEN** a new round's first verification is recorded
- **THEN** its entry continues the existing chain, carrying the hash of the
  last entry already there

#### Scenario: Nothing shortens the log

- **GIVEN** a log holding entries
- **WHEN** rounds are played, restarted and finished
- **THEN** the log never holds fewer entries than it did before

### Requirement: Two records written at once do not fork the chain

Appending SHALL take one writer at a time. Two entries recorded concurrently
SHALL NOT be given the same position or the same previous hash, because a
forked chain would report a break at an entry nobody tampered with.

#### Scenario: A payment and a verification are recorded at once

- **WHEN** two entries are recorded concurrently
- **THEN** they are given consecutive positions, the second carries the first's
  hash, and verifying the log reports it intact

#### Scenario: Many at once

- **WHEN** many entries are recorded concurrently
- **THEN** every position from the first to the last appears exactly once, and
  verifying the log reports it intact

### Requirement: The record answers its head

The record SHALL answer its head — the position and hash of its latest entry —
as a value in its own right. An empty record SHALL answer a head naming no
position and the chain's fixed starting value, so that asking an empty record
for its head is answerable rather than refused. A record whose head cannot be
read SHALL say so and SHALL NOT answer a head that is a guess.

#### Scenario: A record holding entries

- **GIVEN** a record holding five entries
- **WHEN** its head is asked for
- **THEN** it answers the fifth entry's position and that entry's own hash

#### Scenario: An empty record

- **GIVEN** nothing has been recorded
- **WHEN** the head is asked for
- **THEN** it answers no position and the fixed starting value

#### Scenario: The head after an append

- **GIVEN** a record whose head has been asked for
- **WHEN** a further entry is recorded
- **THEN** the head asked for again is the new entry's position and hash

#### Scenario: The record cannot be read

- **GIVEN** a record that cannot be read
- **WHEN** its head is asked for
- **THEN** it says so, carrying the reason, and answers no head

### Requirement: The head is the hash the record already holds

The head's hash SHALL be the hash stored on the latest entry and SHALL NOT be
recomputed when the head is answered. A record whose latest entry's stored hash
does not match its contents SHALL still answer that stored hash, because the
head is what the record claims and verifying the chain is what tests the claim.

#### Scenario: An untampered record

- **GIVEN** an intact record
- **WHEN** its head is asked for
- **THEN** the hash answered is the one stored on the latest entry

#### Scenario: An edited latest entry

- **GIVEN** a record whose latest entry's payload was edited without its hash
  being changed
- **WHEN** its head is asked for
- **THEN** the stored hash is answered unchanged, and verifying the chain
  reports the break

### Requirement: An age check the server judged is recorded

The record's vocabulary SHALL include an age check the server judged, carrying
its outcome, the request anchor's transaction and the hash of the audit record.
It SHALL be recorded as `server-observed`, because the server did the judging
and holds the answer first-hand.

#### Scenario: A passed check

- **GIVEN** an age check the server judged as passed
- **WHEN** it is recorded
- **THEN** an entry is appended naming the outcome, the request anchor's
  transaction and the hash of the audit record
- **AND** its source is `server-observed`

#### Scenario: A failed check

- **GIVEN** an age check the server judged as failed
- **WHEN** it is recorded
- **THEN** an entry is appended naming the failure and its reason

#### Scenario: A check no judgement was reached on

- **GIVEN** an age check that reached no judgement
- **WHEN** it is recorded
- **THEN** an entry is appended saying so, carrying the reason, with nowhere in
  it to put the hash of an audit record

### Requirement: An age check's entry holds no personal data

An age check's entry SHALL have nowhere to put a date of birth, an attribute
value, an account address, a credential identifier or the audit record itself.
The record is append-only and public to whoever holds it, so a field that
could carry personal data is a field that one day will.

#### Scenario: Searching the entry for personal data

- **GIVEN** an age check recorded after a real proof
- **WHEN** the entry is read as text
- **THEN** no date of birth, attribute value, account address or credential
  identifier appears in it

#### Scenario: The shape has nowhere to put one

- **WHEN** the entry's shape is examined
- **THEN** it has no field a date of birth, an attribute value or an account
  address could be placed in

#### Scenario: The record itself is not recorded

- **GIVEN** an age check that passed
- **WHEN** its entry is read
- **THEN** it holds the hash of the audit record and not the record

### Requirement: An age check's entry names no session

An age check's entry SHALL NOT name the session it was performed for. The
session reference is what an unlocked feature is asked for, and an append-only
record cannot give back a value that later turns out to unlock something.

#### Scenario: Searching the entry for the session

- **GIVEN** an age check performed for a known session
- **WHEN** its entry is read as text
- **THEN** the session's reference does not appear in it

#### Scenario: The shape has nowhere to put one

- **WHEN** the entry's shape is examined
- **THEN** it has no field a session reference could be placed in
