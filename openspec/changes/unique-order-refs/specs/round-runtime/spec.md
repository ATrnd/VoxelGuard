# Spec Delta

## ADDED Requirements

### Requirement: An order's reference is unique across sessions

A reference identifying an order SHALL be unique across sessions, not only
within one. Two references SHALL NOT collide whether they were minted by the
same generator, by two generators built at different moments, or by the same
code after a restart — because a ledger that already holds a reference refuses
it, and a player cannot act on a collision with an order they never made.

#### Scenario: Two orders in one session

- **WHEN** two references are minted by the same generator
- **THEN** they differ

#### Scenario: Two sessions

- **GIVEN** a generator built, used, and thrown away
- **WHEN** another is built and used
- **THEN** the reference it mints differs from the first's

#### Scenario: Two in the same second

- **WHEN** two references are minted within the same second
- **THEN** they still differ, because time alone does not distinguish them

#### Scenario: A reference the ledger has never seen

- **GIVEN** a ledger holding every reference every earlier session minted
- **WHEN** a new session mints its first reference
- **THEN** the ledger does not already hold it, and the first paid attempt is
  not refused as already attempted

### Requirement: A reference is minted for each attempt

A reference SHALL be minted each time a payment is attempted, before anything
is submitted. An attempt that is refused SHALL NOT have its reference reused by
the next attempt, so that a refusal costs nothing but the attempt itself.

#### Scenario: An attempt that was refused

- **GIVEN** a payment attempt that was refused
- **WHEN** another is made
- **THEN** it carries a different reference

### Requirement: The runtime is given its reference generator

The runtime SHALL be given the means of minting a reference rather than
choosing it. It SHALL NOT read a clock or a source of randomness itself, so
that what it does with a reference can be exercised without either.

#### Scenario: What production is given

- **WHEN** the runtime is built for a player
- **THEN** it is given the generator that mints references unique across
  sessions

#### Scenario: What a test may be given

- **WHEN** the runtime is built by a test
- **THEN** it may be given a generator that counts, and the references are then
  predictable

#### Scenario: The runtime does not choose

- **WHEN** the runtime mints a reference
- **THEN** it mints it through whatever it was given, and nothing in it reaches
  for a clock or for randomness

### Requirement: A reference is fit to be stored and served

A minted reference SHALL be made only of letters, digits, underscores and
hyphens, and SHALL be no longer than sixty-four characters — the shape the
server already requires before a reference may reach a file name or a header.
A reference SHALL NOT be minted that the server would refuse.

#### Scenario: Every reference the generator mints

- **WHEN** a reference is minted
- **THEN** it matches the shape the server requires of anything it stores
- **AND** it is short enough to store

#### Scenario: Nothing reads its parts

- **WHEN** a reference is used by the game, the harness or the server
- **THEN** it is treated as opaque, and nothing infers anything from its shape
