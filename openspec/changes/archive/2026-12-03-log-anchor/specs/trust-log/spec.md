# Spec Delta

## ADDED Requirements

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
