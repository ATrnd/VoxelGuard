# Spec Delta

## Purpose

The record of what the game did: every accepted event, in order, in a chain
where each entry carries the hash of the one before it, so that editing or
removing any entry breaks every link after it and a reader holding nothing but
the record can say where the break is. It keeps the checks behind a
verification verdict, so a recorded verdict has its evidence beside it, and it
keeps nothing else — no machine addresses, no keys, no agent's role.

## ADDED Requirements

### Requirement: Every accepted event is recorded in the order it was accepted

Each event the game accepts SHALL be appended to the log as one entry, in
acceptance order. An event that was rejected or an action that was refused
SHALL NOT be recorded, because the log is a record of what happened and a
rejected event did not happen.

#### Scenario: A round is played

- **GIVEN** an empty log
- **WHEN** a round is requested, a service chosen, and an agent arrives and is
  picked
- **THEN** the log holds one entry per accepted event, in that order

#### Scenario: An event the rules refused

- **GIVEN** a round where no agent has been verified
- **WHEN** a payment is attempted and the rules reject it
- **THEN** the log is unchanged

#### Scenario: An action the runtime refused before any event existed

- **GIVEN** no round has been requested
- **WHEN** an agent is picked and the runtime refuses the action
- **THEN** the log is unchanged

### Requirement: Each entry carries the hash of the entry before it

Every entry SHALL carry its position in the chain, the hash of the entry
immediately before it, its payload, and its own hash computed over that
position, that previous hash and that payload. The first entry SHALL carry a
fixed starting value as its previous hash, so that the first entry is as bound
to its position as every later one.

#### Scenario: The first entry

- **GIVEN** an empty log
- **WHEN** the first event is recorded
- **THEN** the entry's previous hash is the fixed starting value
- **AND** its own hash is computed over its position, that value and its
  payload

#### Scenario: A later entry

- **WHEN** an entry is appended to a log that already holds entries
- **THEN** its previous hash is the hash of the last entry, and its position is
  one after that entry's

#### Scenario: The same payload twice

- **WHEN** two entries carrying identical payloads are appended at different
  positions
- **THEN** their hashes differ, because position and previous hash are hashed
  with the payload

### Requirement: The checks behind a verdict are recorded as their own entry

When a verification reaches a verdict, the individual checks behind it SHALL be
recorded as an entry of their own, carrying the agent, the round, and each
check's name and whether it passed. When a verification could not be run, that
entry SHALL carry the reason instead and no checks. The entry SHALL follow the
event it belongs to, and no event SHALL be widened to carry checks.

#### Scenario: A verdict was reached

- **GIVEN** an agent whose verification finished
- **WHEN** the log is read
- **THEN** the entry for the verification event is followed by an entry
  carrying that agent, that round, and every check with its name and whether it
  passed

#### Scenario: The check could not be run

- **GIVEN** an agent whose verification could not be run
- **WHEN** the log is read
- **THEN** the following entry carries the reason it could not be run, and
  carries no checks

#### Scenario: The event itself is unchanged

- **WHEN** a verification event is recorded
- **THEN** its payload is the event exactly as the game accepted it, carrying
  only whether the verification passed or failed

### Requirement: The record states no agent's role

No entry SHALL state an agent's role. A verdict SHALL be recorded as passed,
failed, or could-not-be-run, and the checks SHALL be recorded as evidence,
because a role is a conclusion drawn from that evidence and a record holding
both invites the two to disagree.

#### Scenario: A failed verification

- **GIVEN** an agent whose verification failed
- **WHEN** every entry for that round is read
- **THEN** none of them states that the agent is a villain or a stranger

#### Scenario: A passed verification

- **GIVEN** an agent whose verification passed
- **WHEN** every entry for that round is read
- **THEN** none of them states that the agent is legit

### Requirement: An edited entry is found, and the first one is named

Verifying the log SHALL report the earliest entry whose own hash does not match
a rehash of its contents, and SHALL say that the entry's contents do not match
its hash. Later breaks SHALL NOT be reported in place of an earlier one.

#### Scenario: One entry's payload was changed

- **GIVEN** a log of several entries where the payload of the third was edited
- **WHEN** the log is verified
- **THEN** it reports a break at the third entry, because its contents no
  longer match its hash

#### Scenario: Two entries were changed

- **GIVEN** a log where the third and fifth entries were both edited
- **WHEN** the log is verified
- **THEN** it reports the break at the third, not the fifth

### Requirement: A removed or reordered entry is found

Verifying the log SHALL report the earliest entry whose previous hash is not
the hash of the entry before it, or whose position does not follow that
entry's, and SHALL distinguish a link that points at the wrong entry from a gap
where an entry is missing.

#### Scenario: An entry was removed

- **GIVEN** a log of five entries where the third line was deleted
- **WHEN** the log is verified
- **THEN** it reports a break where the third entry should be, naming it as a
  gap in the chain's positions

#### Scenario: Two entries were swapped

- **GIVEN** a log where the third and fourth entries were exchanged
- **WHEN** the log is verified
- **THEN** it reports a break at the earlier of the two, because its previous
  hash is not the hash of the entry now before it

#### Scenario: The first entry was removed

- **GIVEN** a log whose first line was deleted
- **WHEN** the log is verified
- **THEN** it reports a break at the entry now first, because its previous hash
  is not the fixed starting value

### Requirement: An intact chain is reported as intact

Verifying a log whose entries are unedited, complete and in order SHALL report
it intact together with how many entries it holds. An empty log SHALL be
reported intact, because a record of nothing is a consistent record.

#### Scenario: Nothing has been tampered with

- **GIVEN** a log written by a played round and not since edited
- **WHEN** the log is verified
- **THEN** it is reported intact, with the number of entries it holds

#### Scenario: An empty log

- **GIVEN** no event has been recorded
- **WHEN** the log is verified
- **THEN** it is reported intact and holding no entries

#### Scenario: Reformatting does not break it

- **GIVEN** an intact log whose entries were rewritten with their fields in a
  different order
- **WHEN** the log is verified
- **THEN** it is still reported intact, because an entry is hashed by its
  contents and not by the bytes it was stored as

### Requirement: The log records nothing but the game's own plain data

An entry's payload SHALL be an accepted event or a verification's checks, and
nothing else. A payload containing a network address, a URL, or a value shaped
like a machine account address SHALL be refused and SHALL NOT be recorded, and
the refusal SHALL name what kind of thing was found and never the value itself.

#### Scenario: A payload carrying a URL

- **WHEN** a payload containing a URL is offered to the log
- **THEN** it is refused, the log is unchanged, and the refusal names that a
  URL was found without repeating it

#### Scenario: A payload carrying an account address

- **WHEN** a payload containing a value shaped like a machine account address
  is offered to the log
- **THEN** it is refused and the log is unchanged

#### Scenario: A whole round holds none of them

- **GIVEN** a round played from request to collected delivery
- **WHEN** every entry is read
- **THEN** none of them contains a URL or an account address

### Requirement: The chain is appended to, never rewritten or reset

Recording SHALL only append. An entry once written SHALL NOT be changed or
removed by the game, and starting a new round SHALL NOT begin a new chain or
clear the existing one.

#### Scenario: A new round continues the chain

- **GIVEN** a log holding the entries of a finished round
- **WHEN** a new round is requested
- **THEN** its first entry continues the existing chain, carrying the hash of
  the last entry of the previous round

#### Scenario: Nothing the game does shortens the log

- **GIVEN** a log holding entries
- **WHEN** rounds are played, restarted and finished
- **THEN** the log never holds fewer entries than it did before
